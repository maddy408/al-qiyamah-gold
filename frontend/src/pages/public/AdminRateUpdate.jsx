import { useEffect, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { API_URL } from '../../api/client'
import { getRateAdminToken } from './AdminRateLogin'

const PURITIES = ['24K', '22K', '20K', '18K']

async function rateRequest(path, options = {}) {
  const token = getRateAdminToken()
  const res = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...options.headers },
  })
  const data = await res.json()
  if (!res.ok) throw new Error(data.error || 'Request failed')
  return data
}

export default function AdminRateUpdate() {
  const navigate = useNavigate()
  const token = getRateAdminToken()
  const [rates, setRates] = useState({})
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    if (!token) return
    rateRequest('/public/rate').then((res) => {
      const map = {}
      res.rates.forEach((r) => { map[r.purity] = r.rate_per_gram })
      setRates(map)
    }).catch((e) => setError(e.message))
  }, [token])

  if (!token) return <Navigate to="/site/admin" replace />

  async function save(purity) {
    setError('')
    setStatus('')
    try {
      await rateRequest('/public/rate', { method: 'POST', body: JSON.stringify({ purity, rate_per_gram: Number(rates[purity]) }) })
      setStatus(`${purity} rate updated.`)
    } catch (e) {
      setError(e.message)
    }
  }

  return (
    <div className="mx-auto max-w-lg px-4 py-10">
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Update Today's Gold Rate</h1>
        <button className="btn-outline" onClick={() => { sessionStorage.removeItem('aqg_rate_admin_token'); navigate('/site') }}>Done</button>
      </div>
      <div className="card space-y-4 p-6">
        {PURITIES.map((p) => (
          <div key={p} className="flex items-center gap-3">
            <label className="w-16 font-medium">{p}</label>
            <input
              type="number" step="0.01" className="input"
              value={rates[p] ?? ''}
              onChange={(e) => setRates((r) => ({ ...r, [p]: e.target.value }))}
            />
            <button className="btn-primary !py-1.5" onClick={() => save(p)}>Save</button>
          </div>
        ))}
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {status && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{status}</div>}
      </div>
    </div>
  )
}
