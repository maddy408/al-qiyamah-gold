import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import dayjs from 'dayjs'
import { api, ApiError } from '../api/client'
import { getOfflineBranchDashboard } from '../offline/cache'
import { useAuth } from '../context/AuthContext'
import { useBranchFilter } from '../context/BranchFilterContext'
import HeadOfficeDashboard from '../components/HeadOfficeDashboard'
import { formatINR, formatWeight } from '../utils/format'

function StatCardIcon({ type }) {
  switch (type) {
    case 'bills':
      return (
        <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0 0 16.5 9h-1.875a1.875 1.875 0 0 1-1.875-1.875V5.25A3.75 3.75 0 0 0 9 1.5H5.625ZM7.5 15a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 0 1.5h-7.5A.75.75 0 0 1 7.5 15Zm.75 2.25a.75.75 0 0 0 0 1.5H12a.75.75 0 0 0 0-1.5H8.25Z" clipRule="evenodd" />
          <path d="M12.971 1.816A5.23 5.23 0 0 1 14.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 0 1 3.434 1.279 9.768 9.768 0 0 0-6.963-6.963Z" />
        </svg>
      )
    case 'amount':
      return <span className="text-[20px] font-bold leading-none text-white">₹</span>
    case 'net':
      return (
        <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v18" />
          <path d="M8 21h8" />
          <path d="M5 7h14" />
          <path d="M5 7l-2.5 6h5L5 7z" />
          <path d="M19 7l-2.5 6h5L19 7z" />
        </svg>
      )
    case 'stone':
      return (
        <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
          <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
          <path d="M2 9h20" />
          <path d="M12 21L8.5 9 10 3" />
          <path d="M12 21l3.5-12L14 3" />
        </svg>
      )
    default:
      return null
  }
}

function WatermarkIcon({ type, color }) {
  switch (type) {
    case 'bills':
      return (
        <svg className="h-12 w-12" viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 8h14l8 8v24a2 2 0 0 1-2 2H14a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2z" />
          <path d="M28 8v8h8" />
          <path d="M18 23h12M18 29h12M18 35h8" />
        </svg>
      )
    case 'amount':
      return (
        <svg className="h-12 w-12" viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth="2">
          <ellipse cx="20" cy="14" rx="10" ry="4" />
          <path d="M10 14v6c0 2.2 4.5 4 10 4s10-1.8 10-4v-6" />
          <path d="M10 20v6c0 2.2 4.5 4 10 4s10-1.8 10-4v-6" />
          <path d="M10 26v6c0 2.2 4.5 4 10 4s10-1.8 10-4v-6" />
          <ellipse cx="32" cy="24" rx="8" ry="3.2" fill="#FFFDF7" fillOpacity="0.6" />
          <path d="M24 24v5c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-5" />
          <path d="M24 29v5c0 1.8 3.6 3.2 8 3.2s8-1.4 8-3.2v-5" />
        </svg>
      )
    case 'net':
      return (
        <svg className="h-12 w-12" viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M24 10v28" />
          <path d="M15 38h18" />
          <path d="M10 16h28" />
          <path d="M10 16l-4 10h8l-4-10z" />
          <path d="M38 16l-4 10h8l-4-10z" />
        </svg>
      )
    case 'stone':
      return (
        <svg className="h-12 w-12" viewBox="0 0 48 48" fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round">
          <path d="M14 10h20l8 10-18 20L6 20l8-10z" />
          <path d="M6 20h36" />
          <path d="M24 40L17 20l3-10" />
          <path d="M24 40l7-20-3-10" />
          <path d="M17 20l7-10 7 10" />
        </svg>
      )
    default:
      return null
  }
}

function StatCard({ label, value, type, variant, to }) {
  const isPink = variant === 'pink'
  return (
    <Link
      to={to}
      className={`group relative flex h-[122px] cursor-pointer items-center overflow-hidden rounded-2xl border px-5 shadow-[0_4px_16px_rgba(180,20,90,0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_10px_24px_rgba(230,9,111,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6096F] ${
        isPink ? 'border-[#F5D3E6] hover:border-[#E6096F]/45' : 'border-[#F6E2BA] hover:border-[#D4A017]/60'
      }`}
      style={{
        background: isPink
          ? 'linear-gradient(180deg, #FFFFFF 0%, #FDF4FA 52%, #FCE0F2 100%)'
          : 'linear-gradient(180deg, #FFFFFF 0%, #FFFBF2 52%, #FFF0D6 100%)',
      }}
    >
      {/* Decorative bottom wave */}
      <svg
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-11 w-full"
        viewBox="0 0 300 44"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M0 26C65 4 130 38 205 18C245 8 275 12 300 24V44H0V26Z"
          fill={isPink ? '#F8C0DF' : '#FBE0A8'}
          fillOpacity="0.55"
        />
      </svg>

      {/* Watermark on bottom right */}
      <div className="pointer-events-none absolute right-3.5 bottom-2.5 opacity-45 transition-opacity duration-200 group-hover:opacity-65">
        <WatermarkIcon type={type} color={isPink ? '#EA7EB0' : '#E5B454'} />
      </div>

      <div className="relative z-10 flex items-center gap-3.5">
        <div
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full shadow-[0_4px_10px_rgba(230,9,111,0.28)] transition-transform duration-200 group-hover:scale-105"
          style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 55%, #C6045C 100%)' }}
        >
          <StatCardIcon type={type} />
        </div>
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium text-[#374151]">{label}</div>
          <div className="mt-0.5 text-[27px] font-bold leading-tight tracking-tight text-[#111827]">{value}</div>
        </div>
      </div>
    </Link>
  )
}

function EmptyChartView({ months }) {
  const monthLabels = Array.from({ length: months === 6 ? 6 : 6 }, (_, idx) => {
    if (months === 6) {
      return dayjs().subtract(5 - idx, 'month').format('MMM')
    }
    if (months === 12) {
      return dayjs().subtract((5 - idx) * 2, 'month').format('MMM')
    }
    return dayjs().subtract((5 - idx) * 4, 'month').format('MMM YY')
  })

  const yTicks = ['80k', '60k', '40k', '20k', '0']

  return (
    <div className="relative flex h-[222px] w-full flex-col justify-between pt-1 pb-1">
      <div className="flex flex-1">
        {/* Y Axis */}
        <div className="flex w-10 flex-col justify-between pr-2 text-right text-[11.5px] font-medium text-[#374151]">
          {yTicks.map((t) => (
            <span key={t} className="leading-none">{t}</span>
          ))}
        </div>

        {/* Plot Area */}
        <div className="relative flex-1 border-b border-l border-[#CBD5E1]">
          {/* Centered Empty State Illustration */}
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <svg className="mb-2.5 h-20 w-24" viewBox="0 0 80 64" fill="none">
              <defs>
                <linearGradient id="bar1" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF7BB4" />
                  <stop offset="100%" stopColor="#F5A6CA" />
                </linearGradient>
                <linearGradient id="bar2" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FF4F9A" />
                  <stop offset="100%" stopColor="#F77CB3" />
                </linearGradient>
                <linearGradient id="bar3" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#F21A7B" />
                  <stop offset="100%" stopColor="#FF5CA3" />
                </linearGradient>
                <linearGradient id="bar4" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#D90563" />
                  <stop offset="100%" stopColor="#F7388D" />
                </linearGradient>
              </defs>
              {/* Soft glow */}
              <ellipse cx="40" cy="56" rx="28" ry="4" fill="#FDE7F1" />
              {/* Bars */}
              <rect x="14" y="42" width="9" height="14" rx="2.5" fill="url(#bar1)" />
              <rect x="27" y="34" width="9" height="22" rx="2.5" fill="url(#bar2)" />
              <rect x="40" y="25" width="9" height="31" rx="2.5" fill="url(#bar3)" />
              <rect x="53" y="17" width="9" height="39" rx="2.5" fill="url(#bar4)" />
              {/* Trend arrow */}
              <path d="M16 32C28 28 42 20 58 7" stroke="#D90563" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M51 6.5H59V14.5" stroke="#D90563" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              {/* Gold sparkles */}
              <path d="M11 19L12.2 21.8L15 23L12.2 24.2L11 27L9.8 24.2L7 23L9.8 21.8L11 19Z" fill="#F4C753" />
              <path d="M68 18L69 20.2L71.2 21.2L69 22.2L68 24.4L67 22.2L64.8 21.2L67 20.2L68 18Z" fill="#F4C753" />
            </svg>
            <div className="text-[14px] font-semibold text-[#1F2430]">No purchase data available</div>
            <div className="mt-0.5 text-[12.5px] text-[#6B7280]">Start adding purchases to view the report</div>
          </div>
        </div>
      </div>

      {/* X Axis */}
      <div className="ml-10 flex justify-around pt-1.5">
        {monthLabels.map((m) => (
          <div key={m} className="relative flex flex-col items-center">
            <span className="absolute -top-2.5 h-1.5 w-px bg-[#94A3B8]" />
            <span className="text-[11.5px] font-medium text-[#374151]">{m}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function Dashboard() {
  const { isAdmin } = useAuth()
  if (isAdmin) {
    return <HeadOfficeDashboard />
  }
  return <BranchManagerDashboard />
}

function BranchManagerDashboard() {
  const { branchId } = useBranchFilter()
  const [summary, setSummary] = useState(null)
  const [monthly, setMonthly] = useState([])
  const [months, setMonths] = useState(6)
  const [offline, setOffline] = useState(false)
  const [syncedAt, setSyncedAt] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    setLoading(true)
    const fromStr = dayjs().startOf('month').format('YYYY-MM-DD')
    const toStr = dayjs().format('YYYY-MM-DD')
    const qs = branchId ? `&branch_id=${branchId}` : ''
    Promise.all([
      api.get(`/reports/summary?from=${fromStr}&to=${toStr}${qs}`),
      api.get(`/reports/monthly?months=${months}${qs}`),
    ])
      .then(([s, m]) => {
        setOffline(false)
        setSummary(s)
        setMonthly(
          (m.rows || []).map((r) => ({
            ...r,
            label: dayjs(r.month + '-01').format('MMM'),
            total_amount: Number(r.total_amount),
          }))
        )
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          const cached = await getOfflineBranchDashboard({ branchId, months })
          setOffline(true)
          setSyncedAt(cached.synced_at)
          setSummary(cached.summary)
          setMonthly(
            (cached.monthly || []).map((r) => ({
              ...r,
              label: dayjs(r.month + '-01').format('MMM'),
              total_amount: Number(r.total_amount),
            }))
          )
        }
      })
      .finally(() => setLoading(false))
  }, [branchId, months])

  const hasChartData = monthly.some((m) => m.total_amount > 0)
  const purityRows = summary?.by_purity ?? []
  const periodTitle =
    months === 6 ? 'Last 6 months — purchase value' : months === 12 ? 'Last 1 year — purchase value' : 'Last 2 years — purchase value'

  const monthFrom = dayjs().startOf('month').format('YYYY-MM-DD')
  const monthTo = dayjs().format('YYYY-MM-DD')
  const billsHref = `/bills?from=${monthFrom}&to=${monthTo}`
  const reportsHref = `/reports?period=this_month&from=${monthFrom}&to=${monthTo}`

  return (
    <div className="space-y-5">
      {/* Page Title & Action */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3.5">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-[0_4px_12px_rgba(230,9,111,0.3)]"
            style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 60%, #C6045C 100%)' }}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 14l4-4" />
              <path d="M3.34 17a9.5 9.5 0 1 1 17.32 0" />
              <path d="M6.5 17h11" />
              <circle cx="12" cy="14" r="1.2" fill="currentColor" />
            </svg>
          </div>
          <div>
            <h1 className="text-[22px] font-bold leading-tight text-[#1E222D]">Dashboard</h1>
            <p className="text-[13px] text-[#6B7280]">Welcome to Al Qiyamah Gold Billing System</p>
          </div>
        </div>

        <div className="relative">
          {/* Decorative top-right sparkles */}
          <svg className="pointer-events-none absolute -top-2.5 -right-2.5 h-5 w-5 text-[#E6096F]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6L4 2M11 8L15 3M13 13L18 12" />
          </svg>
          <Link
            to="/bills/new"
            className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_16px_rgba(230,9,111,0.3)] transition-all hover:brightness-105"
            style={{ background: 'linear-gradient(135deg, #FF2684 0%, #E6096F 55%, #C8045D 100%)' }}
          >
            <span>+ New Purchase Bill</span>
          </Link>
        </div>
      </div>

      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached dashboard data{syncedAt ? ` (last synced ${dayjs(syncedAt).format('DD MMM, HH:mm')})` : ''}.
        </div>
      )}

      {loading ? (
        <div className="py-12 text-center text-sm text-gray-400">Loading…</div>
      ) : (
        <>
          {/* 4 Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Bills this month" value={summary?.totals.bill_count ?? 0} type="bills" variant="pink" to={billsHref} />
            <StatCard label="Amount paid this month" value={formatINR(summary?.totals.total_amount)} type="amount" variant="gold" to={reportsHref} />
            <StatCard label="Net weight purchased" value={formatWeight(summary?.totals.net_weight)} type="net" variant="pink" to={reportsHref} />
            <StatCard label="Stone weight deducted" value={formatWeight(summary?.totals.stone_weight)} type="stone" variant="gold" to={reportsHref} />
          </div>

          {/* Purchase Chart Card */}
          <div className="card overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 pr-5">
              <div
                className="inline-flex items-center gap-2.5 rounded-br-[28px] px-5 py-2.5 text-[14px] font-semibold text-white shadow-xs"
                style={{ background: 'linear-gradient(90deg, #C8045D 0%, #E6096F 60%, #FF2E8B 100%)' }}
              >
                <svg className="h-4 w-4 text-white" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M3 13h3v7H3v-7Zm5-4h3v11H8V9Zm5-4h3v15h-3V5Zm5 6h3v9h-3v-9Z" />
                  <path d="M4 10.5L9.5 6l4.5 2.5L20 3" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" fill="none" />
                </svg>
                <span>{periodTitle}</span>
              </div>

              <div className="inline-flex items-center rounded-full border border-[#F2D3E2] bg-[#FFF5F9] p-0.5">
                {[
                  { label: '6 Months', value: 6 },
                  { label: '1 Year', value: 12 },
                  { label: '2 Years', value: 24 },
                ].map((opt) => {
                  const active = months === opt.value
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setMonths(opt.value)}
                      className={`rounded-full px-3.5 py-1 text-[12px] font-medium transition-all cursor-pointer ${
                        active ? 'text-white shadow-xs' : 'text-[#374151] hover:text-[#E6096F]'
                      }`}
                      style={
                        active
                          ? { background: 'linear-gradient(90deg, #C8045D 0%, #E6096F 100%)' }
                          : undefined
                      }
                    >
                      {opt.label}
                    </button>
                  )
                })}
              </div>
            </div>

            <div className="px-6 pt-4 pb-5">
              {hasChartData ? (
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={monthly}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F5E4EC" />
                    <XAxis dataKey="label" fontSize={12} stroke="#94A3B8" tick={{ fill: '#374151' }} />
                    <YAxis
                      fontSize={12}
                      stroke="#94A3B8"
                      tick={{ fill: '#374151' }}
                      tickFormatter={(v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : `${v}`)}
                    />
                    <Tooltip formatter={(v) => formatINR(v)} />
                    <Line type="monotone" dataKey="total_amount" stroke="#E6096F" strokeWidth={2.5} dot={{ r: 3, fill: '#E6096F' }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <EmptyChartView months={months} />
              )}
            </div>
          </div>

          {/* By Purity Table Card */}
          <div className="card p-5">
            <div className="mb-3.5 flex items-center gap-2.5">
              <div className="flex h-6 w-6 items-center justify-center rounded-md text-[#E6096F]">
                <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M12 2.25 4.5 5.625v5.625c0 5.01 3.2 9.67 7.5 11.25 4.3-1.58 7.5-6.24 7.5-11.25V5.625L12 2.25Z" />
                  <path d="M12 7.5 8.75 11.5 12 16l3.25-4.5L12 7.5Z" fill="#FFFFFF" />
                </svg>
              </div>
              <h2 className="text-[15px] font-bold text-[#1E222D]">By purity (this month)</h2>
            </div>

            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Purity</th>
                    <th>Items</th>
                    <th>Gross</th>
                    <th>Stone</th>
                    <th>Net</th>
                    <th>Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {purityRows.map((p) => (
                    <tr key={p.purity}>
                      <td className="font-medium text-[#1E222D]">{p.purity}</td>
                      <td>{p.item_count}</td>
                      <td>{formatWeight(p.gross_weight)}</td>
                      <td>{formatWeight(p.stone_weight)}</td>
                      <td>{formatWeight(p.net_weight)}</td>
                      <td className="font-medium">{formatINR(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {purityRows.length === 0 && (
                <div className="flex items-center justify-center gap-2.5 py-4 text-[13.5px] text-[#6B7280]">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#FF4D94] text-xs font-bold text-white shadow-xs">
                    i
                  </span>
                  <span>No data available</span>
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  )
}
