import { createContext, useContext, useEffect, useState, useCallback } from 'react'
import { api, setSession, clearSession, getStoredUser, getToken } from '../api/client'
import { pullFromServer } from '../offline/sync'
import { clearOfflineData } from '../offline/db'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(getStoredUser())
  const [ready, setReady] = useState(false)

  useEffect(() => {
    // Validate the stored token with the server when online; if offline, trust the cache
    // (this is the whole point of offline billing — the spec requires the *first* login
    // on a device to be online, after which the cached session keeps working).
    async function check() {
      const token = getToken()
      if (!token) {
        setReady(true)
        return
      }
      if (!navigator.onLine) {
        setReady(true)
        return
      }
      try {
        const res = await api.get('/auth/me')
        setUser(res.user)
      } catch {
        // token invalid/expired while online — force re-login
        clearSession()
        setUser(null)
      } finally {
        setReady(true)
      }
    }
    check()
  }, [])

  const login = useCallback(async (username, password) => {
    const res = await api.post('/auth/login', { username, password })
    setSession(res.token, res.user)
    setUser(res.user)
    pullFromServer().catch(() => {})
    return res.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } catch {
      /* ignore — we're logging out locally regardless */
    }
    clearSession()
    await clearOfflineData()
    setUser(null)
  }, [])

  return (
    <AuthContext.Provider value={{ user, ready, login, logout, isAdmin: user?.role === 'admin' }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used within AuthProvider')
  return ctx
}
