import { openDB } from 'idb'

const DB_NAME = 'aqg-offline'
const DB_VERSION = 2

export function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains('customers')) {
        const s = db.createObjectStore('customers', { keyPath: 'id' })
        s.createIndex('mobile', 'mobile')
      }
      if (!db.objectStoreNames.contains('bills')) {
        db.createObjectStore('bills', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('branches')) {
        db.createObjectStore('branches', { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('outbox')) {
        // Queued bill-create payloads, keyed by their client-generated uuid.
        db.createObjectStore('outbox', { keyPath: 'uuid' })
      }
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' })
      }
      if (!db.objectStoreNames.contains('offline_auth')) {
        db.createObjectStore('offline_auth', { keyPath: 'username' })
      }
    },
  })
}

/** Wipe all cached/offline data — call on logout so the next user on this device starts clean. */
export async function clearOfflineData() {
  const db = await getDb()
  await Promise.all(
    ['customers', 'bills', 'branches', 'outbox', 'meta'].map((name) => db.clear(name))
  )
}

export async function getMeta(key) {
  const db = await getDb()
  const row = await db.get('meta', key)
  return row ? row.value : null
}

export async function setMeta(key, value) {
  const db = await getDb()
  await db.put('meta', { key, value })
}
