import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { getDb } from '../../offline/db'
import { getOutbox, onSyncStatus } from '../../offline/sync'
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
    let active = true
    async function loadPending() {
      const db = await getDb()
      const [allOutbox, customers, branches] = await Promise.all([
        getOutbox(),
        db.getAll('customers'),
        db.getAll('branches'),
      ])
      const custMap = new Map(customers.map((c) => [Number(c.id), c]))
      const brMap = new Map(branches.map((b) => [Number(b.id), b]))
      const billOutbox = allOutbox
        .filter((o) => !o.kind || o.kind === 'bill')
        .map((o) => {
          const c = o.customer_id ? custMap.get(Number(o.customer_id)) : null
          const br = o.branch_id ? brMap.get(Number(o.branch_id)) : null
          return {
            ...o,
            customer_name: o.customer?.name || o.customer_name || c?.name || '—',
            customer_mobile: o.customer?.mobile || o.customer_mobile || c?.mobile || '—',
            branch_name: o.branch_name || br?.name || '—',
          }
        })
      if (active) setPending(billOutbox)
    }

    function loadBills() {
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
          if (!active) return
          setRows(res.bills)
          setTotal(res.total)
          setOffline(false)
        })
        .catch(async (err) => {
          if (err instanceof ApiError && err.status === 0 && active) {
            setOffline(true)
            const db = await getDb()
            const [cached, customers, branches] = await Promise.all([
              db.getAll('bills'),
              db.getAll('customers'),
              db.getAll('branches'),
            ])
            const custMap = new Map(customers.map((c) => [Number(c.id), c]))
            const brMap = new Map(branches.map((b) => [Number(b.id), b]))
            const term = q.trim().toLowerCase()
            const filtered = cached
              .map((b) => {
                const c = custMap.get(Number(b.customer_id))
                const br = brMap.get(Number(b.branch_id))
                return {
                  ...b,
                  branch_name: b.branch_name || br?.name || '—',
                  customer_name: b.customer_name || c?.name || '—',
                  customer_mobile: b.customer_mobile || c?.mobile || '—',
                  total_net_weight:
                    b.total_net_weight ??
                    (b.items || []).reduce(
                      (s, it) => s + Math.max(0, Number(it.gross_weight || 0) - Number(it.stone_weight || 0)),
                      0
                    ),
                }
              })
              .filter((b) => {
                if (branchId && Number(b.branch_id) !== Number(branchId)) return false
                if (status && b.status !== status) return false
                const d = (b.bill_date || '').slice(0, 10)
                if (from && d < from) return false
                if (to && d > to) return false
                if (term) {
                  const hay = `${b.bill_no || ''} ${b.customer_name || ''} ${b.customer_mobile || ''}`.toLowerCase()
                  if (!hay.includes(term)) return false
                }
                return true
              })
              .sort((a, b) => (b.bill_date || '').localeCompare(a.bill_date || '') || Number(b.id) - Number(a.id))
            setRows(filtered)
            setTotal(filtered.length)
          }
        })
        .finally(() => {
          if (active) setLoading(false)
        })

      loadPending()
    }

    loadBills()
    const off = onSyncStatus((detail) => {
      loadPending()
      if (detail?.type === 'synced' || detail?.type === 'pulled') {
        loadBills()
      }
    })
    return () => {
      active = false
      off()
    }
  }, [branchId, q, from, to, status])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-brand-magenta">Bills</h1>
        <Link to="/bills/new" className="btn-primary">+ New Purchase</Link>
      </div>

      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached bills from this device.
        </div>
      )}

      {pending.length > 0 && (
        <div className="card p-4">
          <div className="mb-2 text-sm font-semibold text-amber-700">{pending.length} bill(s) waiting to sync</div>
          <table className="table-base">
            <thead><tr><th>Branch</th><th>Customer</th><th>Mobile</th><th>Amount</th><th>Status</th><th>Created (offline)</th><th></th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.uuid}>
                  <td>{p.branch_name || '—'}</td>
                  <td>{p.customer_name || '—'}</td>
                  <td>{p.customer_mobile || '—'}</td>
                  <td>{formatINR(p.final_amount)}</td>
                  <td>
                    {p.sync_status === 'failed' ? (
                      <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700" title={p.sync_error}>
                        Failed: {p.sync_error || 'Error'}
                      </span>
                    ) : (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Pending</span>
                    )}
                  </td>
                  <td>{p.offline_created_at ? formatDate(p.offline_created_at) : '—'}</td>
                  <td><Link to={`/bills/pending-${p.uuid}`} className="text-brand-magenta hover:underline">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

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
