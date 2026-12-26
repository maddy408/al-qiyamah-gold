import { useEffect, useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { formatINR, formatWeight, formatDate } from '../../utils/format'

function firstOfMonth() {
  const d = new Date()
  d.setDate(1)
  return d.toISOString().slice(0, 10)
}
function today() {
  return new Date().toISOString().slice(0, 10)
}

export default function Reports() {
  const { isAdmin } = useAuth()
  const { branchId } = useBranchFilter()
  const [from, setFrom] = useState(firstOfMonth())
  const [to, setTo] = useState(today())
  const [summary, setSummary] = useState(null)
  const [monthly, setMonthly] = useState([])
  const [branchComparison, setBranchComparison] = useState([])
  const [cancelledEdited, setCancelledEdited] = useState({ cancelled: [], edited: [] })

  useEffect(() => {
    const qs = `from=${from}&to=${to}${branchId ? `&branch_id=${branchId}` : ''}`
    api.get(`/reports/summary?${qs}`).then(setSummary).catch(() => {})
    api.get(`/reports/monthly?months=12${branchId ? `&branch_id=${branchId}` : ''}`).then((r) => setMonthly(r.rows)).catch(() => {})
    api.get(`/reports/cancelled-edited?${qs}`).then(setCancelledEdited).catch(() => {})
    if (isAdmin) {
      api.get(`/reports/branch-comparison?from=${from}&to=${to}`).then((r) => setBranchComparison(r.rows)).catch(() => {})
    }
  }, [from, to, branchId, isAdmin])

  function exportCsv() {
    const qs = `from=${from}&to=${to}${branchId ? `&branch_id=${branchId}` : ''}`
    api.downloadCsv(`/reports/export.csv?${qs}`, `bills_${from}_to_${to}.csv`)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Reports</h1>
        <div className="flex items-center gap-2">
          <input type="date" className="input !py-1.5" value={from} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-gray-400">to</span>
          <input type="date" className="input !py-1.5" value={to} onChange={(e) => setTo(e.target.value)} />
          <button className="btn-outline" onClick={exportCsv}>Export CSV (Excel)</button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4"><div className="text-xs text-gray-400">Bills</div><div className="text-xl font-semibold">{summary?.totals.bill_count ?? 0}</div></div>
        <div className="card p-4"><div className="text-xs text-gray-400">Amount Paid</div><div className="text-xl font-semibold">{formatINR(summary?.totals.total_amount)}</div></div>
        <div className="card p-4"><div className="text-xs text-gray-400">Net Weight</div><div className="text-xl font-semibold">{formatWeight(summary?.totals.net_weight)}</div></div>
        <div className="card p-4"><div className="text-xs text-gray-400">Stone Weight</div><div className="text-xl font-semibold">{formatWeight(summary?.totals.stone_weight)}</div></div>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-600">By Purity</h2>
        <table className="table-base">
          <thead><tr><th>Purity</th><th>Items</th><th>Gross</th><th>Stone</th><th>Net</th><th>Amount</th></tr></thead>
          <tbody>
            {(summary?.by_purity ?? []).map((p) => (
              <tr key={p.purity}><td>{p.purity}</td><td>{p.item_count}</td><td>{formatWeight(p.gross_weight)}</td><td>{formatWeight(p.stone_weight)}</td><td>{formatWeight(p.net_weight)}</td><td>{formatINR(p.amount)}</td></tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="card p-5">
        <h2 className="mb-3 text-sm font-semibold text-gray-600">Month-wise Purchase Value (12 months)</h2>
        <ResponsiveContainer width="100%" height={260}>
          <BarChart data={monthly}>
            <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
            <XAxis dataKey="month" fontSize={12} />
            <YAxis fontSize={12} />
            <Tooltip formatter={(v) => formatINR(v)} />
            <Bar dataKey="total_amount" fill="#5B1A78" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {isAdmin && (
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-600">Branch Comparison</h2>
          <table className="table-base">
            <thead><tr><th>Branch</th><th>Bills</th><th>Net Weight</th><th>Amount</th></tr></thead>
            <tbody>
              {branchComparison.map((b) => (
                <tr key={b.branch_id}><td>{b.branch_name}</td><td>{b.bill_count}</td><td>{formatWeight(b.net_weight)}</td><td>{formatINR(b.total_amount)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-600">Cancelled Bills</h2>
          <table className="table-base">
            <thead><tr><th>Bill No</th><th>Date</th><th>Amount</th><th>Reason</th></tr></thead>
            <tbody>
              {cancelledEdited.cancelled.length === 0 ? (
                <tr><td colSpan={4} className="py-4 text-center text-gray-400">None</td></tr>
              ) : cancelledEdited.cancelled.map((c) => (
                <tr key={c.id}><td className="font-mono text-xs">{c.bill_no}</td><td>{formatDate(c.bill_date)}</td><td>{formatINR(c.final_amount)}</td><td>{c.cancel_reason}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold text-gray-600">Edited Final Amounts</h2>
          <table className="table-base">
            <thead><tr><th>Bill No</th><th>Calculated</th><th>Final</th><th>By</th></tr></thead>
            <tbody>
              {cancelledEdited.edited.length === 0 ? (
                <tr><td colSpan={4} className="py-4 text-center text-gray-400">None</td></tr>
              ) : cancelledEdited.edited.map((e) => (
                <tr key={e.id}><td className="font-mono text-xs">{e.bill_no}</td><td>{formatINR(e.calculated_total)}</td><td>{formatINR(e.final_amount)}</td><td>{e.edited_by}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
