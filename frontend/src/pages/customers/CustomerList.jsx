import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { getDb } from '../../offline/db'
import { onSyncStatus } from '../../offline/sync'

export default function CustomerList() {
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    return onSyncStatus((detail) => {
      if (detail?.type === 'synced' || detail?.type === 'pulled') {
        setRefreshTick((t) => t + 1)
      }
    })
  }, [])

  useEffect(() => {
    setLoading(true)
    const t = setTimeout(() => {
      api
        .get(`/customers?q=${encodeURIComponent(q)}&page=${page}&per_page=25`)
        .then((res) => {
          setRows(res.customers)
          setTotal(res.total)
          setOffline(false)
        })
        .catch(async (err) => {
          if (err instanceof ApiError && err.status === 0) {
            setOffline(true)
            const db = await getDb()
            const all = await db.getAll('customers')
            const term = q.trim().toLowerCase()
            const filtered = term
              ? all.filter(
                  (c) =>
                    (c.name || '').toLowerCase().includes(term) ||
                    (c.mobile || '').includes(term) ||
                    (c.aqg_no || '').toLowerCase().includes(term)
                )
              : all
            filtered.sort((a, b) => {
              const aPending = Number(a.id) < 0 ? 1 : 0
              const bPending = Number(b.id) < 0 ? 1 : 0
              if (aPending !== bPending) return bPending - aPending
              return Number(b.id) - Number(a.id)
            })
            const start = (page - 1) * 25
            setRows(filtered.slice(start, start + 25))
            setTotal(filtered.length)
          }
        })
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(t)
  }, [q, page, refreshTick])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Customers</h1>
        <Link to="/customers/new" className="btn-primary">+ Add Customer</Link>
      </div>

      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached customers. New customers or edits will sync when you reconnect.
        </div>
      )}

      <input
        className="input max-w-sm"
        placeholder="Search by name, mobile or AQG no…"
        value={q}
        onChange={(e) => { setPage(1); setQ(e.target.value) }}
      />

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>AQG No</th><th>Name</th><th>Mobile</th><th>Occupation</th><th>Home Branch</th><th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">No customers found</td></tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id}>
                  <td className="font-mono text-xs">{c.aqg_no}</td>
                  <td>{c.name}</td>
                  <td>{c.mobile}</td>
                  <td>{c.occupation || '—'}</td>
                  <td>{c.home_branch_name || '—'}</td>
                  <td><Link to={`/customers/${c.id}`} className="text-brand-magenta hover:underline">View</Link></td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-500">
        <span>{total} customers</span>
        <div className="flex gap-2">
          <button className="btn-outline !py-1" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <button className="btn-outline !py-1" disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      </div>
    </div>
  )
}
