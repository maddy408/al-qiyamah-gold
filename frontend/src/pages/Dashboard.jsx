import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { api } from '../api/client'
import { useBranchFilter } from '../context/BranchFilterContext'
import { formatINR, formatWeight } from '../utils/format'

function StatCard({ label, value, sub }) {
  return (
    <div className="card p-5">
      <div className="text-sm text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-gray-900">{value}</div>
      {sub && <div className="mt-1 text-xs text-gray-400">{sub}</div>}
    </div>
  )
}

export default function Dashboard() {
  const { branchId } = useBranchFilter()
  const [summary, setSummary] = useState(null)
  const [monthly, setMonthly] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const from = new Date()
    from.setDate(1)
    const qs = branchId ? `&branch_id=${branchId}` : ''
    Promise.all([
      api.get(`/reports/summary?from=${from.toISOString().slice(0, 10)}&to=${new Date().toISOString().slice(0, 10)}${qs}`),
      api.get(`/reports/monthly?months=6${qs}`),
    ])
      .then(([s, m]) => {
        setSummary(s)
        setMonthly(m.rows.map((r) => ({ ...r, total_amount: Number(r.total_amount) })))
      })
      .catch(() => {})
      .finally(() => setLoading(false))
  }, [branchId])

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">Dashboard</h1>
        <Link to="/bills/new" className="btn-primary">+ New Purchase Bill</Link>
      </div>

      {loading ? (
        <div className="text-gray-400">Loading…</div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Bills this month" value={summary?.totals.bill_count ?? 0} />
            <StatCard label="Amount paid this month" value={formatINR(summary?.totals.total_amount)} />
            <StatCard label="Net weight purchased" value={formatWeight(summary?.totals.net_weight)} />
            <StatCard label="Stone weight deducted" value={formatWeight(summary?.totals.stone_weight)} />
          </div>

          <div className="card p-5">
            <h2 className="mb-4 text-sm font-semibold text-gray-600">Last 6 months — purchase value</h2>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={monthly}>
                <CartesianGrid strokeDasharray="3 3" stroke="#eee" />
                <XAxis dataKey="month" fontSize={12} />
                <YAxis fontSize={12} />
                <Tooltip formatter={(v) => formatINR(v)} />
                <Line type="monotone" dataKey="total_amount" stroke="#E6096F" strokeWidth={2} dot={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold text-gray-600">By purity (this month)</h2>
            <table className="table-base">
              <thead>
                <tr><th>Purity</th><th>Items</th><th>Gross</th><th>Stone</th><th>Net</th><th>Amount</th></tr>
              </thead>
              <tbody>
                {(summary?.by_purity ?? []).map((p) => (
                  <tr key={p.purity}>
                    <td>{p.purity}</td>
                    <td>{p.item_count}</td>
                    <td>{formatWeight(p.gross_weight)}</td>
                    <td>{formatWeight(p.stone_weight)}</td>
                    <td>{formatWeight(p.net_weight)}</td>
                    <td>{formatINR(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  )
}
