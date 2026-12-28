import { useEffect, useState } from 'react'
import { useNavigate, useParams, Navigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import logo from '../assets/images/logo.jpg'

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const { branchCode } = useParams()
  const [branch, setBranch] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    if (!branchCode) return
    api
      .get('/public/branches')
      .then((res) => setBranch((res.branches || []).find((b) => b.code === branchCode) || null))
      .catch(() => {})
  }, [branchCode])

  if (user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (!navigator.onLine) {
      setError('First login on this device requires an internet connection.')
      return
    }
    setLoading(true)
    try {
      await login(username, password)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-brand-purple px-4">
      <div className="w-full max-w-sm card p-8">
        <div className="mb-6 text-center">
          <img src={logo} alt="Al Qiyamah Gold" className="mx-auto mb-3 w-20" />
          <div className="text-2xl font-bold text-brand-magenta">அல்கியாமா கோல்டு</div>
          <div className="text-sm text-gray-500">Al Qiyamah Gold Private Limited</div>
          <div className="mt-1 text-xs italic text-brand-gold">Trust is our treasure</div>
        </div>

        {branchCode && (
          <div className="mb-5 flex items-center justify-between rounded-md bg-pink-50 px-3 py-2 text-sm">
            <span className="font-medium text-brand-magenta">
              {branch ? `${branch.name} branch` : `Branch ${branchCode}`}
            </span>
            <Link to="/branches" className="text-xs text-gray-500 hover:underline">
              Change
            </Link>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="label">Username</label>
            <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus required />
          </div>
          <div>
            <label className="label">Password</label>
            <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <button className="btn-primary w-full" disabled={loading}>
            {loading ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="mt-6 flex items-center justify-between text-xs text-gray-400">
          <Link to="/branches" className="hover:underline">← All branches</Link>
          <Link to="/site" className="hover:underline">Visit public website</Link>
        </div>
      </div>
    </div>
  )
}
