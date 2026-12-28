import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { getDb } from '../../offline/db'
import { getOutbox } from '../../offline/sync'
import { formatINR, formatDate, formatWeight } from '../../utils/format'

export default function BillList() {
  const { branchId } = useBranchFilter()
  const [searchParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [from, setFrom] = useState(() => searchParams.get('from') || '')
  const [to, setTo] = useState(() => searchParams.get('to') || '')
  const [status, setStatus] = useState('')
  const [rows, setRows] = useState([])
  const [pending, setPending] = useState([])
  const [total, setTotal] = useState(0)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const params = new URLSearchParams()
    if (branchId) params.set('branch_id', branchId)
    if (q) params.set('q', q)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    if (status) params.set('status', status)

    api
      .get(`/bills?${params}`)
      .then((res) => {
        setRows(res.bills)
        setTotal(res.total)
        setOffline(false)
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          setOffline(true)
          const db = await getDb()
          const cached = await db.getAll('bills')
          setRows(cached)
          setTotal(cached.length)
        }
      })
      .finally(() => setLoading(false))

    getOutbox().then(setPending)
  }, [branchId, q, from, to, status])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-brand-magenta">Bills</h1>
        <Link to="/bills/new" className="btn-primary">+ New Purchase</Link>
      </div>

      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Showing cached data — you're offline. Filters below only work on live data.
        </div>
      )}

      {pending.length > 0 && (
        <div className="card p-4">
          <div className="mb-2 text-sm font-semibold text-amber-700">{pending.length} bill(s) waiting to sync</div>
          <table className="table-base">
            <thead><tr><th>Customer</th><th>Mobile</th><th>Amount</th><th>Created (offline)</th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.uuid}>
                  <td>{p.customer?.name || '—'}</td>
                  <td>{p.customer?.mobile || '—'}</td>
                  <td>{formatINR(p.final_amount)}</td>
                  <td>{p.offline_created_at ? formatDate(p.offline_created_at) : '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {!offline && (
        <div className="card flex flex-wrap gap-3 p-4">
          <input className="input w-48" placeholder="Search name/mobile/bill no" value={q} onChange={(e) => setQ(e.target.value)} />
          <input type="date" className="input w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" className="input w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          <select className="input w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All status</option>
            <option value="active">Active</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>
      )}

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>Bill No</th><th>Date</th><th>Branch</th><th>Customer</th><th>Net Wt</th><th>Amount</th><th>Status</th><th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={8} className="py-6 text-center text-gray-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={8} className="py-6 text-center text-gray-400">No bills found</td></tr>
            ) : rows.map((b) => (
              <tr key={b.id}>
                <td className="font-mono text-xs font-semibold text-brand-magenta">{b.bill_no}</td>
                <td>{formatDate(b.bill_date)}</td>
                <td>{b.branch_name || '—'}</td>
                <td>{b.customer_name} <span className="text-gray-400">({b.customer_mobile})</span></td>
                <td>{formatWeight(b.total_net_weight)}</td>
                <td>{formatINR(b.final_amount)} {b.amount_edited ? <span title="Final amount was edited" className="text-amber-500">✎</span> : null}</td>
                <td><span className={`rounded px-2 py-0.5 text-xs ${b.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{b.status}</span></td>
                <td><Link to={`/bills/${b.id}`} className="text-brand-magenta hover:underline">View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!offline && <div className="text-sm text-gray-500">{total} bills</div>}
    </div>
  )
}
