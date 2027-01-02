import { compressForm } from '../utils/compressImage'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8899/api'

const TOKEN_KEY = 'aqg_token'
const USER_KEY = 'aqg_user'

export function getToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function getStoredUser() {
  const raw = localStorage.getItem(USER_KEY)
  return raw ? JSON.parse(raw) : null
}

export function setSession(token, user) {
  localStorage.setItem(TOKEN_KEY, token)
  localStorage.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(USER_KEY)
  localStorage.removeItem('aqg_session_meta')
}

export class ApiError extends Error {
  constructor(message, status, body) {
    super(message)
    this.status = status
    this.body = body
  }
}

/**
 * Core request helper. Throws ApiError on non-2xx or network failure so
 * callers (and the offline queue) can distinguish "server said no" from
 * "we're offline" (status 0 / TypeError) and react differently.
 */
async function request(path, { method = 'GET', body, isForm = false, isBlob = false } = {}) {
  if (!navigator.onLine) {
    throw new ApiError('offline', 0, null)
  }
  const headers = {}
  const token = getToken()
  if (token) headers['Authorization'] = `Bearer ${token}`
  if (!isForm && body !== undefined) headers['Content-Type'] = 'application/json'

  let res
  try {
    res = await fetch(`${API_URL}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
    })
  } catch (networkErr) {
    throw new ApiError('offline', 0, null)
  }

  if (isBlob) {
    if (!res.ok) throw new ApiError('Request failed', res.status, null)
    return res.blob()
  }

  const text = await res.text()
  const data = text ? JSON.parse(text) : {}

  if (!res.ok) {
    if (res.status === 401) {
      clearSession()
      if (path !== '/auth/login') {
        window.dispatchEvent(new CustomEvent('aqg:auth-invalid'))
      }
    }
    throw new ApiError(data.error || 'Request failed', res.status, data)
  }
  return data
}

export const api = {
  get: (path) => request(path),
  post: (path, body) => request(path, { method: 'POST', body }),
  put: (path, body) => request(path, { method: 'PUT', body }),
  delete: (path) => request(path, { method: 'DELETE' }),
  postForm: async (path, formData) => request(path, { method: 'POST', body: await compressForm(formData), isForm: true }),
  putForm: async (path, formData) => request(path, { method: 'PUT', body: await compressForm(formData), isForm: true }),
  downloadCsv: async (path, filename) => {
    const token = getToken()
    const res = await fetch(`${API_URL}${path}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
    const blob = await res.blob()
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
  },
}

export { API_URL }
