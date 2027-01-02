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

  const handleCancelBill = async (b) => {
    const reason = window.prompt(`Enter reason to cancel bill ${b.bill_no}:`, 'Cancelled by user')
    if (reason === null) return
    try {
      await api.post(`/bills/${b.id}/cancel`, { reason })
      setRows((prev) => prev.map((row) => (row.id === b.id ? { ...row, status: 'cancelled' } : row)))
    } catch (err) {
      alert(err.message || 'Could not cancel bill')
    }
  }

  const handleDeleteBill = async (b) => {
    if (!window.confirm(`Delete bill ${b.bill_no}? This cannot be undone.`)) return
    try {
      await api.delete(`/bills/${b.id}`)
      setRows((prev) => prev.filter((row) => row.id !== b.id))
      setTotal((t) => Math.max(0, t - 1))
    } catch (err) {
      alert(err.message || 'Could not delete bill')
    }
  }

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
          <table className="table-base table-cards">
            <thead><tr><th>Branch</th><th>Customer</th><th>Mobile</th><th>Amount</th><th>Status</th><th>Created (offline)</th><th></th></tr></thead>
            <tbody>
              {pending.map((p) => (
                <tr key={p.uuid}>
                  <td data-label="Branch">{p.branch_name || '—'}</td>
                  <td data-label="Customer">{p.customer_name || '—'}</td>
                  <td data-label="Mobile">{p.customer_mobile || '—'}</td>
                  <td data-label="Amount">{formatINR(p.final_amount)}</td>
                  <td data-label="Status">
                    {p.sync_status === 'failed' ? (
                      <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700" title={p.sync_error}>
                        Failed: {p.sync_error || 'Error'}
                      </span>
                    ) : (
                      <span className="rounded bg-amber-50 px-2 py-0.5 text-xs text-amber-700">Pending</span>
                    )}
                  </td>
                  <td data-label="Created (offline)">{p.offline_created_at ? formatDate(p.offline_created_at) : '—'}</td>
                  <td className="card-actions"><Link to={`/bills/pending-${p.uuid}`} className="text-brand-magenta hover:underline">View</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="card grid grid-cols-2 gap-3 p-3 sm:flex sm:flex-wrap sm:p-4">
          <input className="input col-span-2 sm:w-48" placeholder="Search name/mobile/bill no" value={q} onChange={(e) => setQ(e.target.value)} />
          <input type="date" aria-label="From date" className="input min-w-0 sm:w-40" value={from} onChange={(e) => setFrom(e.target.value)} />
          <input type="date" aria-label="To date" className="input min-w-0 sm:w-40" value={to} onChange={(e) => setTo(e.target.value)} />
          <select className="input col-span-2 sm:w-40" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">All status</option>
            <option value="active">Active</option>
            <option value="cancelled">Cancelled</option>
          </select>
        </div>

      <div className="card overflow-x-auto">
        <table className="table-base table-cards">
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
                <td data-label="Bill No" className="font-mono text-xs font-semibold text-brand-magenta">{b.bill_no}</td>
                <td data-label="Date">{formatDate(b.bill_date)}</td>
                <td data-label="Branch">{b.branch_name || '—'}</td>
                <td data-label="Customer"><span>{b.customer_name} <span className="text-gray-400">({b.customer_mobile})</span></span></td>
                <td data-label="Net Wt">{formatWeight(b.total_net_weight)}</td>
                <td data-label="Amount"><span className="font-semibold lg:font-normal">{formatINR(b.final_amount)} {b.amount_edited ? <span title="Final amount was edited" className="text-amber-500">✎</span> : null}</span></td>
                <td data-label="Status"><span className={`rounded px-2 py-0.5 text-xs ${b.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>{b.status}</span></td>
                <td className="card-actions">
                  <div className="flex items-center gap-2">
                    <Link to={`/bills/${b.id}`} title="View" className="rounded p-1 text-brand-magenta hover:bg-pink-50">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                    </Link>
                    <Link to={`/bills/${b.id}/edit`} title="Edit" className="rounded p-1 text-blue-600 hover:bg-blue-50">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                    </Link>
                    <Link to={`/bills/${b.id}?print=1`} title="Print" className="rounded p-1 text-gray-700 hover:bg-gray-100">
                      <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 6 2 18 2 18 9"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/></svg>
                    </Link>
                    {!offline && b.status !== 'cancelled' && (
                      <button type="button" title="Cancel" onClick={() => handleCancelBill(b)} className="rounded p-1 text-amber-600 hover:bg-amber-50">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/></svg>
                      </button>
                    )}
                    {!offline && (
                      <button type="button" title="Delete" onClick={() => handleDeleteBill(b)} className="rounded p-1 text-red-600 hover:bg-red-50">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!offline && <div className="text-sm text-gray-500">{total} bills</div>}
    </div>
  )
}
