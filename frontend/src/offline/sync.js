import { api, ApiError } from '../api/client'
import { getDb, setMeta } from './db'

const SYNC_EVENT = 'aqg:sync-status'

function emitStatus(detail) {
  window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail }))
}

export function onSyncStatus(handler) {
  window.addEventListener(SYNC_EVENT, (e) => handler(e.detail))
  return () => window.removeEventListener(SYNC_EVENT, handler)
}

export function isOnline() {
  return navigator.onLine
}

/** Pull the latest branch/customer/bill snapshot for offline use. Call after login and periodically while online. */
export async function pullFromServer() {
  const data = await api.get('/sync/pull')
  const db = await getDb()
  const tx = db.transaction(['customers', 'bills', 'branches'], 'readwrite')
  await Promise.all([
    ...data.customers.map((c) => tx.objectStore('customers').put(c)),
    ...data.bills.map((b) => tx.objectStore('bills').put(b)),
    ...data.branches.map((b) => tx.objectStore('branches').put(b)),
  ])
  await tx.done
  await setMeta('synced_at', data.synced_at)
  if (data.settings) {
    await setMeta('settings', data.settings)
  }
  emitStatus({ type: 'pulled', at: data.synced_at })
  return data
}

/** Queue a bill created while offline (or while the create request itself failed due to no connection). */
export async function queueOfflineBill(payload) {
  const uuid = payload.uuid || crypto.randomUUID()
  const queued = {
    ...payload,
    kind: 'bill',
    uuid,
    created_offline: true,
    offline_created_at: payload.offline_created_at || new Date().toISOString(),
    sync_status: 'pending',
    sync_error: null,
  }
  const db = await getDb()
  await db.put('outbox', queued)
  emitStatus({ type: 'queued', uuid })
  // Try an immediate opportunistic sync; if it's genuinely offline this just no-ops.
  pushOutbox().catch(() => {})
  return queued
}

/** Queue a customer created while offline, and store a temporary local record in IndexedDB. */
export async function queueOfflineCustomerCreate(customerData) {
  const tempId = -Date.now()
  const uuid = crypto.randomUUID()
  const localCustomer = {
    ...customerData,
    id: tempId,
    aqg_no: 'OFFLINE',
    offline_pending: true,
  }
  const queued = {
    uuid,
    kind: 'customer_create',
    temp_id: tempId,
    customer: customerData,
    offline_created_at: new Date().toISOString(),
    sync_status: 'pending',
    sync_error: null,
  }
  const db = await getDb()
  await db.put('customers', localCustomer)
  await db.put('outbox', queued)
  emitStatus({ type: 'queued', uuid })
  return { customer: localCustomer, outboxItem: queued }
}

/** Queue a customer edit while offline, updating the local IndexedDB cache immediately. */
export async function queueOfflineCustomerUpdate(id, customerData) {
  const numericId = Number(id)
  const db = await getDb()
  const existing = await db.get('customers', numericId)
  const updatedLocal = {
    ...(existing || {}),
    ...customerData,
    id: numericId,
    offline_pending: true,
  }
  await db.put('customers', updatedLocal)

  // If this is a still-unsynced offline-created customer, update its create payload in-place.
  const allOutbox = await db.getAll('outbox')
  const pendingCreate = allOutbox.find((o) => o.kind === 'customer_create' && o.temp_id === numericId)
  if (pendingCreate) {
    pendingCreate.customer = { ...pendingCreate.customer, ...customerData }
    pendingCreate.sync_status = 'pending'
    pendingCreate.sync_error = null
    await db.put('outbox', pendingCreate)
    emitStatus({ type: 'queued', uuid: pendingCreate.uuid })
    return { customer: updatedLocal, outboxItem: pendingCreate }
  }

  // Otherwise coalesce with any existing pending update for the same customer_id.
  const existingUpdate = allOutbox.find((o) => o.kind === 'customer_update' && o.customer_id === numericId)
  const uuid = existingUpdate ? existingUpdate.uuid : crypto.randomUUID()
  const queued = {
    uuid,
    kind: 'customer_update',
    customer_id: numericId,
    customer: customerData,
    offline_created_at: new Date().toISOString(),
    sync_status: 'pending',
    sync_error: null,
  }
  await db.put('outbox', queued)
  emitStatus({ type: 'queued', uuid })
  return { customer: updatedLocal, outboxItem: queued }
}

export async function getOutboxCount() {
  const db = await getDb()
  return db.count('outbox')
}

export async function getOutbox() {
  const db = await getDb()
  return db.getAll('outbox')
}

let pushing = false

/** Replay every queued offline operation (customers first, then bills). Safe to call repeatedly/concurrently. */
export async function pushOutbox() {
  if (pushing) return { pushed: 0, remaining: await getOutboxCount(), failed: 0 }
  pushing = true
  try {
    const db = await getDb()
    const allItems = await db.getAll('outbox')
    if (!allItems.length) return { pushed: 0, remaining: 0, failed: 0 }

    emitStatus({ type: 'syncing', total: allItems.length })

    let pushed = 0
    let failed = 0
    let lastError = null
    const tempIdMap = {}

    // 1. Sync customer creates first so bills referencing temp IDs can be resolved.
    const customerCreates = allItems.filter((i) => i.kind === 'customer_create')
    for (const item of customerCreates) {
      try {
        let res
        try {
          const fd = new FormData()
          Object.entries(item.customer || {}).forEach(([k, v]) => fd.append(k, v ?? ''))
          res = await api.postForm('/customers', fd)
        } catch (err) {
          if (err instanceof ApiError && err.status === 409 && item.customer?.mobile) {
            // Already created on a prior attempt whose response was lost — resolve idempotently.
            const lookup = await api.get(`/customers/lookup/${item.customer.mobile}`)
            if (lookup?.customer?.id) {
              res = { id: lookup.customer.id, aqg_no: lookup.customer.aqg_no }
            } else {
              throw err
            }
          } else {
            throw err
          }
        }
        const realId = Number(res.id)
        tempIdMap[item.temp_id] = realId
        await db.delete('customers', item.temp_id)
        const existingLocal = await db.get('customers', realId).catch(() => null)
        await db.put('customers', {
          ...(existingLocal || {}),
          ...item.customer,
          id: realId,
          aqg_no: res.aqg_no,
          offline_pending: false,
        })
        await db.delete('outbox', item.uuid)
        pushed++
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) {
          emitStatus({ type: 'offline' })
          return { pushed, remaining: await db.count('outbox'), failed }
        }
        failed++
        lastError = e.message || 'Failed to sync customer'
        await db.put('outbox', { ...item, sync_status: 'failed', sync_error: lastError })
      }
    }

    // 2. Sync customer updates.
    const customerUpdates = allItems.filter((i) => i.kind === 'customer_update')
    for (const item of customerUpdates) {
      const targetId = tempIdMap[item.customer_id] || item.customer_id
      try {
        await api.put(`/customers/${targetId}`, item.customer)
        const existing = await db.get('customers', targetId)
        if (existing) {
          await db.put('customers', { ...existing, ...item.customer, id: targetId, offline_pending: false })
        }
        await db.delete('outbox', item.uuid)
        pushed++
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) {
          emitStatus({ type: 'offline' })
          return { pushed, remaining: await db.count('outbox'), failed }
        }
        failed++
        lastError = e.message || 'Failed to update customer'
        await db.put('outbox', { ...item, sync_status: 'failed', sync_error: lastError })
      }
    }

    // 3. Patch any queued bills whose customer_id was a temp offline ID, then push bills.
    const billItems = allItems.filter((i) => !i.kind || i.kind === 'bill')
    if (billItems.length > 0) {
      const preparedBills = []
      for (const b of billItems) {
        if (b.customer_id && tempIdMap[b.customer_id]) {
          const updatedBill = { ...b, customer_id: tempIdMap[b.customer_id] }
          await db.put('outbox', updatedBill)
          preparedBills.push(updatedBill)
        } else if (b.customer_id && Number(b.customer_id) < 0) {
          failed++
          lastError = 'Waiting for offline customer sync to complete first'
          await db.put('outbox', { ...b, sync_status: 'failed', sync_error: lastError })
        } else {
          preparedBills.push(b)
        }
      }

      if (preparedBills.length > 0) {
        let result
        try {
          result = await api.post('/sync/push', { bills: preparedBills })
        } catch (e) {
          if (e instanceof ApiError && e.status === 0) {
            emitStatus({ type: 'offline' })
            return { pushed, remaining: await db.count('outbox'), failed }
          }
          failed += preparedBills.length
          lastError = e.message || 'Sync request failed'
          for (const b of preparedBills) {
            await db.put('outbox', { ...b, sync_status: 'failed', sync_error: lastError })
          }
          const remaining = await db.count('outbox')
          emitStatus({ type: 'failed', pushed, failed, remaining, lastError })
          return { pushed, remaining, failed, lastError }
        }

        for (const r of result.results || []) {
          if (r.ok) {
            await db.delete('outbox', r.uuid)
            pushed++
          } else {
            failed++
            lastError = r.error || 'Server error while saving this bill'
            const orig = preparedBills.find((b) => b.uuid === r.uuid)
            if (orig) {
              await db.put('outbox', { ...orig, sync_status: 'failed', sync_error: lastError })
            }
          }
        }
      }
    }

    if (pushed > 0) {
      await pullFromServer().catch(() => {})
    }

    const remaining = await db.count('outbox')
    emitStatus({
      type: failed > 0 ? 'failed' : 'synced',
      pushed,
      failed,
      remaining,
      lastError,
    })
    return { pushed, remaining, failed, lastError }
  } finally {
    pushing = false
  }
}

// Auto-retry whenever the browser comes back online.
window.addEventListener('online', () => {
  emitStatus({ type: 'online' })
  pushOutbox().catch(() => {})
})
window.addEventListener('offline', () => emitStatus({ type: 'offline' }))
