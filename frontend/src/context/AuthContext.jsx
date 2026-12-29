import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, ApiError, setSession, clearSession, getStoredUser, getToken } from '../api/client'
import { pullFromServer } from '../offline/sync'
import { clearOfflineData } from '../offline/db'
import {
  saveOfflineCredentials,
  verifyOfflineLogin,
  verifyActiveSessionIntegrity,
  refreshActiveSessionMetadata,
  revokeOfflineCredentials,
  clearOfflineCredentials,
} from '../offline/auth'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [isOfflineSession, setIsOfflineSession] = useState(false)
  const [ready, setReady] = useState(false)

  const validateOnlineSession = useCallback(async () => {
    const token = getToken()
    const storedUser = getStoredUser()
    if (!token || !storedUser) {
      clearSession()
      setUser(null)
      setIsOfflineSession(false)
      return
    }

    const integrity = await verifyActiveSessionIntegrity(token, storedUser)
    if (!integrity.valid) {
      clearSession()
      if (integrity.reason === 'expired' && storedUser?.username) {
        await revokeOfflineCredentials(storedUser.username).catch(() => {})
      }
      setUser(null)
      setIsOfflineSession(false)
      return
    }

    if (!navigator.onLine) {
      setUser(storedUser)
      setIsOfflineSession(integrity.isOffline)
      return
    }

    try {
      const res = await api.get('/auth/me')
      setSession(token, res.user)
      await refreshActiveSessionMetadata(token, res.user, res.session_lifetime_min)
      setUser(res.user)
      setIsOfflineSession(false)
    } catch (err) {
      if (err instanceof ApiError && err.status === 0) {
        // Server unreachable even though navigator.onLine is true — use verified cache
        setUser(storedUser)
        setIsOfflineSession(true)
      } else {
        // Token invalid/expired/revoked on server — force online re-login
        clearSession()
        await revokeOfflineCredentials(storedUser?.username).catch(() => {})
        setUser(null)
        setIsOfflineSession(false)
      }
    }
  }, [])

  useEffect(() => {
    let active = true
    validateOnlineSession().finally(() => {
      if (active) setReady(true)
    })

    const handleOnline = () => {
      if (getToken()) {
        validateOnlineSession().catch(() => {})
      }
    }

    const handleAuthInvalid = () => {
      const stored = getStoredUser()
      clearSession()
      if (stored?.username) {
        revokeOfflineCredentials(stored.username).catch(() => {})
      }
      setUser(null)
      setIsOfflineSession(false)
    }

    window.addEventListener('online', handleOnline)
    window.addEventListener('aqg:auth-invalid', handleAuthInvalid)
    return () => {
      active = false
      window.removeEventListener('online', handleOnline)
      window.removeEventListener('aqg:auth-invalid', handleAuthInvalid)
    }
  }, [validateOnlineSession])

  const login = useCallback(async (username, password) => {
    if (navigator.onLine) {
      try {
        const res = await api.post('/auth/login', { username, password })
        setSession(res.token, res.user)
        await saveOfflineCredentials({
          username,
          password,
          token: res.token,
          user: res.user,
          lifetimeMin: res.session_lifetime_min,
        })
        setUser(res.user)
        setIsOfflineSession(false)
        pullFromServer().catch(() => {})
        return res.user
      } catch (err) {
        // Only fall back to offline verification on network failure (status 0).
        // Server rejections (401/422/429) must never fall back to cached credentials.
        if (!(err instanceof ApiError && err.status === 0)) {
          throw err
        }
      }
    }

    const offlineRes = await verifyOfflineLogin(username, password)
    setSession(offlineRes.token, offlineRes.user)
    setUser(offlineRes.user)
    setIsOfflineSession(true)
    return offlineRes.user
  }, [])

  const logout = useCallback(async () => {
    let revokedOnServer = false
    if (navigator.onLine && getToken()) {
      try {
        await api.post('/auth/logout')
        revokedOnServer = true
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          revokedOnServer = true
        }
      }
    }

    clearSession()
    setUser(null)
    setIsOfflineSession(false)

    if (revokedOnServer) {
      // Online logout revoked the token on the server — wipe local offline auth & data
      await clearOfflineCredentials().catch(() => {})
      await clearOfflineData().catch(() => {})
    }
    // On offline logout, preserve offline_auth and cached data so the user can sign back in offline.
  }, [])

  return (
    <AuthContext.Provider
      value={{ user, ready, login, logout, isAdmin: user?.role === 'admin', isOfflineSession }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
