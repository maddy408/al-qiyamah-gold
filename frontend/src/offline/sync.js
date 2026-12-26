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
  emitStatus({ type: 'pulled', at: data.synced_at })
  return data
}

/** Queue a bill created while offline (or while the create request itself failed due to no connection). */
export async function queueOfflineBill(payload) {
  const uuid = payload.uuid || crypto.randomUUID()
  const queued = { ...payload, uuid, created_offline: true, offline_created_at: new Date().toISOString() }
  const db = await getDb()
  await db.put('outbox', queued)
  emitStatus({ type: 'queued', uuid })
  // Try an immediate opportunistic sync; if it's genuinely offline this just no-ops.
  pushOutbox().catch(() => {})
  return queued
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

/** Replay every queued offline bill. Safe to call repeatedly/concurrently (guarded by `pushing`). */
export async function pushOutbox() {
  if (pushing) return { pushed: 0, remaining: await getOutboxCount() }
  pushing = true
  try {
    const db = await getDb()
    const bills = await db.getAll('outbox')
    if (!bills.length) return { pushed: 0, remaining: 0 }

    let result
    try {
      result = await api.post('/sync/push', { bills })
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) {
        // still offline — leave the queue alone
        emitStatus({ type: 'offline' })
        return { pushed: 0, remaining: bills.length }
      }
      throw e
    }

    let pushed = 0
    for (const r of result.results) {
      if (r.ok) {
        await db.delete('outbox', r.uuid)
        pushed++
      }
    }
    const remaining = await db.count('outbox')
    emitStatus({ type: 'synced', pushed, remaining, results: result.results })
    return { pushed, remaining, results: result.results }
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
