import { api, ApiError } from './client'
import { queueOfflineBill } from '../offline/sync'

/**
 * Create a bill. Always stamps a client-side uuid first so that, whether the
 * request succeeds immediately, fails and gets queued, or succeeds-but-the-
 * response-is-lost, the bill has one stable identity end to end.
 *
 * Returns { ok: true, ...billResult } on success, or { ok: false, queued: true, uuid }
 * if we're offline and the bill was queued for later sync.
 */
export async function createBill(payload, photoFile) {
  const uuid = payload.uuid || crypto.randomUUID()
  const full = { ...payload, uuid }

  try {
    let result
    if (photoFile) {
      const fd = new FormData()
      const { items, customer, ...scalars } = full
      Object.entries(scalars).forEach(([k, v]) => fd.append(k, v ?? ''))
      fd.append('_json', JSON.stringify({ items, customer }))
      fd.append('bill_photo', photoFile)
      result = await api.postForm('/bills', fd)
    } else {
      result = await api.post('/bills', full)
    }
    return { ok: true, ...result }
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      await queueOfflineBill(full)
      return { ok: false, queued: true, uuid }
    }
    throw err
  }
}
