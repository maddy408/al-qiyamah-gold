import { getDb } from './db'

const PBKDF2_ITERATIONS = 150000
const MAX_OFFLINE_ATTEMPTS = 5
const LOCKOUT_MS = 15 * 60 * 1000
const DEFAULT_LIFETIME_MIN = 480
const SESSION_META_KEY = 'aqg_session_meta'
const HMAC_META_KEY = 'session_hmac_key'

function toBase64(bytes) {
  let binary = ''
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function fromBase64(str) {
  const binary = atob(str)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function normalizeUsername(username) {
  return String(username || '').trim().toLowerCase()
}

function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) {
    return false
  }
  let diff = 0
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i)
  }
  return diff === 0
}

async function deriveAesKey(password, saltBytes) {
  const enc = new TextEncoder()
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    enc.encode(password),
    'PBKDF2',
    false,
    ['deriveKey']
  )
  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: saltBytes,
      iterations: PBKDF2_ITERATIONS,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

async function encryptPayload(password, payload) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveAesKey(password, salt)
  const encoded = new TextEncoder().encode(JSON.stringify(payload))
  const cipherBuf = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded)
  return {
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(cipherBuf)),
  }
}

async function decryptPayload(password, record) {
  const salt = fromBase64(record.salt)
  const iv = fromBase64(record.iv)
  const ciphertext = fromBase64(record.ciphertext)
  const key = await deriveAesKey(password, salt)
  const plainBuf = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ciphertext)
  return JSON.parse(new TextDecoder().decode(plainBuf))
}

async function getOrCreateHmacKey() {
  const db = await getDb()
  const row = await db.get('meta', HMAC_META_KEY)
  if (row?.value) {
    return row.value
  }
  const key = await crypto.subtle.generateKey(
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign', 'verify']
  )
  await db.put('meta', { key: HMAC_META_KEY, value: key })
  return key
}

async function signSessionData(data) {
  const key = await getOrCreateHmacKey()
  const encoded = new TextEncoder().encode(JSON.stringify(data))
  const sig = await crypto.subtle.sign('HMAC', key, encoded)
  return toBase64(new Uint8Array(sig))
}

/**
 * Store integrity metadata (HMAC-SHA256 using a non-extractable WebCrypto key in IndexedDB)
 * so tampered localStorage user/role/branch values are rejected on startup/refresh.
 */
export async function saveActiveSessionIntegrity(token, user, expiresAt, isOffline = false) {
  const canonical = {
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      branch_id: user.branch_id ?? null,
    },
    expiresAt,
    isOffline: Boolean(isOffline),
  }
  const mac = await signSessionData(canonical)
  localStorage.setItem(
    SESSION_META_KEY,
    JSON.stringify({ mac, expiresAt, isOffline: Boolean(isOffline) })
  )
}

export function clearActiveSessionIntegrity() {
  localStorage.removeItem(SESSION_META_KEY)
}

export async function verifyActiveSessionIntegrity(token, user) {
  if (!token || !user) {
    return { valid: false, reason: 'missing' }
  }
  const raw = localStorage.getItem(SESSION_META_KEY)
  if (!raw) {
    return { valid: false, reason: 'missing_meta' }
  }
  let meta
  try {
    meta = JSON.parse(raw)
  } catch {
    return { valid: false, reason: 'corrupt' }
  }
  if (!meta?.expiresAt || Date.now() > Number(meta.expiresAt)) {
    return { valid: false, reason: 'expired' }
  }
  const canonical = {
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      branch_id: user.branch_id ?? null,
    },
    expiresAt: meta.expiresAt,
    isOffline: Boolean(meta.isOffline),
  }
  const expectedMac = await signSessionData(canonical)
  if (!constantTimeEqual(expectedMac, meta.mac || '')) {
    return { valid: false, reason: 'tampered' }
  }
  return {
    valid: true,
    expiresAt: meta.expiresAt,
    isOffline: Boolean(meta.isOffline),
  }
}

/**
 * Encrypt and store offline login credentials after a verified online login.
 * Never stores plain-text passwords; the token and verified role/branch are
 * sealed inside AES-GCM-256 ciphertext derived from PBKDF2(password, salt).
 */
export async function saveOfflineCredentials({ username, password, token, user, lifetimeMin }) {
  const key = normalizeUsername(username)
  if (!key || !password || !token || !user) return
  const now = Date.now()
  const expiresAt = now + Number(lifetimeMin || DEFAULT_LIFETIME_MIN) * 60 * 1000
  const payload = {
    token,
    user: {
      id: user.id,
      name: user.name,
      username: user.username,
      role: user.role,
      branch_id: user.branch_id ?? null,
    },
    issuedAt: now,
    expiresAt,
  }
  const encrypted = await encryptPayload(password, payload)
  const db = await getDb()
  await db.put('offline_auth', {
    username: key,
    userId: user.id,
    ...encrypted,
    expiresAt,
    revoked: false,
    failedAttempts: 0,
    lockedUntil: 0,
    updatedAt: now,
  })
  await saveActiveSessionIntegrity(token, payload.user, expiresAt, false)
}

/**
 * Refresh the expiration and verified user claims when /auth/me succeeds online.
 */
export async function refreshActiveSessionMetadata(token, user, lifetimeMin) {
  const expiresAt = Date.now() + Number(lifetimeMin || DEFAULT_LIFETIME_MIN) * 60 * 1000
  await saveActiveSessionIntegrity(token, user, expiresAt, false)
}

/**
 * Attempt offline login by verifying the password against the encrypted record.
 */
export async function verifyOfflineLogin(username, password) {
  const key = normalizeUsername(username)
  if (!key || !password) {
    throw new Error('Username and password are required')
  }
  const db = await getDb()
  const record = await db.get('offline_auth', key)
  if (!record) {
    throw new Error('First login on this device requires an internet connection.')
  }
  if (record.revoked) {
    throw new Error('Your session was revoked or signed out. Connect to the internet to sign in again.')
  }
  const now = Date.now()
  if (record.lockedUntil && now < record.lockedUntil) {
    const mins = Math.max(1, Math.ceil((record.lockedUntil - now) / 60000))
    throw new Error(`Too many failed offline attempts. Try again in ${mins} minute(s) or connect to the internet.`)
  }
  if (record.expiresAt && now > record.expiresAt) {
    throw new Error('Your offline session has expired. Please connect to the internet to sign in again.')
  }

  let payload
  try {
    payload = await decryptPayload(password, record)
  } catch {
    const attempts = (record.failedAttempts || 0) + 1
    const lockedUntil = attempts >= MAX_OFFLINE_ATTEMPTS ? now + LOCKOUT_MS : 0
    await db.put('offline_auth', {
      ...record,
      failedAttempts: attempts,
      lockedUntil,
      updatedAt: now,
    })
    if (lockedUntil) {
      throw new Error('Too many failed offline attempts. Try again in 15 minutes or connect to the internet.')
    }
    throw new Error('Invalid username or password')
  }

  if (!payload?.token || !payload?.user || !payload?.expiresAt || now > payload.expiresAt) {
    throw new Error('Your offline session has expired. Please connect to the internet to sign in again.')
  }

  await db.put('offline_auth', {
    ...record,
    failedAttempts: 0,
    lockedUntil: 0,
    updatedAt: now,
  })

  await saveActiveSessionIntegrity(payload.token, payload.user, payload.expiresAt, true)

  return {
    token: payload.token,
    user: payload.user,
    expiresAt: payload.expiresAt,
  }
}

export async function updateOfflinePassword({ username, newPassword, token, user, lifetimeMin }) {
  const key = normalizeUsername(username)
  const db = await getDb()
  const existing = await db.get('offline_auth', key)
  if (!existing || existing.revoked) return
  await saveOfflineCredentials({
    username: key,
    password: newPassword,
    token,
    user,
    lifetimeMin: lifetimeMin || Math.max(1, Math.round((existing.expiresAt - Date.now()) / 60000)),
  })
}

export async function revokeOfflineCredentials(username) {
  const db = await getDb()
  if (username) {
    const key = normalizeUsername(username)
    const existing = await db.get('offline_auth', key)
    if (existing) {
      await db.put('offline_auth', {
        ...existing,
        revoked: true,
        updatedAt: Date.now(),
      })
    }
    return
  }
  const all = await db.getAll('offline_auth')
  await Promise.all(
    all.map((rec) =>
      db.put('offline_auth', {
        ...rec,
        revoked: true,
        updatedAt: Date.now(),
      })
    )
  )
}

export async function clearOfflineCredentials() {
  const db = await getDb()
  await db.clear('offline_auth')
}

export async function hasAnyOfflineCredentials() {
  const db = await getDb()
  const all = await db.getAll('offline_auth')
  const now = Date.now()
  return all.some((r) => !r.revoked && (!r.expiresAt || now <= r.expiresAt))
}
