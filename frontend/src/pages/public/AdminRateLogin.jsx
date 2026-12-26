import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../../api/client'

const RATE_TOKEN_KEY = 'aqg_rate_admin_token'

export function getRateAdminToken() {
  return sessionStorage.getItem(RATE_TOKEN_KEY)
}

export default function AdminRateLogin() {
  const navigate = useNavigate()
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await api.post('/auth/login', { username, password })
      if (res.user.role !== 'admin') {
        setError('Only Admin can update the public rate.')
        return
      }
      // Scoped to this tab/session only — separate from the main billing app's login.
      sessionStorage.setItem(RATE_TOKEN_KEY, res.token)
      navigate('/site/admin/rate')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-purple px-4">
      <div className="w-full max-w-sm card p-8">
        <h1 className="mb-4 text-center text-lg font-semibold">Update Today's Gold Rate</h1>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Admin Username</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} required />
          </div>
          <div>
            <label className="label">Password</label>
            <input type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <button className="btn-primary w-full" disabled={loading}>{loading ? 'Signing in…' : 'Sign in'}</button>
        </form>
      </div>
    </div>
  )
}
