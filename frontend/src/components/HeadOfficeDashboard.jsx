import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import dayjs from 'dayjs'
import { api, ApiError } from '../api/client'
import { getOfflineHeadOfficeDashboard } from '../offline/cache'
import { useBranchFilter } from '../context/BranchFilterContext'
import { formatINR, formatWeight } from '../utils/format'

const PERIOD_OPTIONS = [
  { key: 'today', label: 'Today' },
  { key: 'this_month', label: 'This Month' },
  { key: 'last_month', label: 'Last Month' },
  { key: 'last_3m', label: 'Last 3 Months' },
  { key: 'this_year', label: 'This Year' },
]

function getPeriodDates(key) {
  const now = dayjs()
  switch (key) {
    case 'today':
      return { from: now.format('YYYY-MM-DD'), to: now.format('YYYY-MM-DD') }
    case 'last_month': {
      const prev = now.subtract(1, 'month')
      return {
        from: prev.startOf('month').format('YYYY-MM-DD'),
        to: prev.endOf('month').format('YYYY-MM-DD'),
      }
    }
    case 'last_3m':
      return {
        from: now.subtract(2, 'month').startOf('month').format('YYYY-MM-DD'),
        to: now.format('YYYY-MM-DD'),
      }
    case 'this_year':
      return {
        from: now.startOf('year').format('YYYY-MM-DD'),
        to: now.format('YYYY-MM-DD'),
      }
    case 'this_month':
    default:
      return {
        from: now.startOf('month').format('YYYY-MM-DD'),
        to: now.format('YYYY-MM-DD'),
      }
  }
}

const BRANCH_COLORS = ['#E6096F', '#8B5CF6', '#F59E0B', '#38BDF8', '#10B981']
const PURITY_COLORS = {
  '24K': '#E6096F',
  '22K': '#C8045D',
  '20K': '#8B5CF6',
  '18K': '#F59E0B',
}

function formatCompactAxis(v) {
  const n = Number(v || 0)
  if (n === 0) return '0'
  if (n >= 10000000) return `${(n / 10000000).toFixed(n % 10000000 === 0 ? 0 : 1)}Cr`
  if (n >= 100000) return `${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`
  if (n >= 1000) return `${Math.round(n / 1000)}k`
  return `${Math.round(n)}`
}

function KpiIcon({ type }) {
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
    case 'customers':
      return (
        <svg className="h-5 w-5 text-white" viewBox="0 0 24 24" fill="currentColor">
          <path d="M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0ZM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003Z" />
        </svg>
      )
    default:
      return null
  }
}

function KpiSummaryCard({ label, value, subtext, type, to }) {
  return (
    <Link
      to={to}
      className="group relative flex min-h-[112px] cursor-pointer items-center overflow-hidden rounded-2xl border border-[#F5D3E6] px-4 py-3.5 shadow-[0_4px_16px_rgba(180,20,90,0.05)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E6096F]/45 hover:shadow-[0_10px_24px_rgba(230,9,111,0.12)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6096F]"
      style={{
        background: 'linear-gradient(180deg, #FFFFFF 0%, #FDF5FA 56%, #FCE0F1 100%)',
      }}
    >
      {/* Decorative bottom wave */}
      <svg
        className="pointer-events-none absolute right-0 bottom-0 left-0 h-10 w-full"
        viewBox="0 0 300 44"
        preserveAspectRatio="none"
        fill="none"
      >
        <path
          d="M0 26C65 4 130 38 205 18C245 8 275 12 300 24V44H0V26Z"
          fill="#F8C0DF"
          fillOpacity="0.45"
        />
      </svg>

      <div className="relative z-10 flex w-full items-center gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full shadow-[0_4px_10px_rgba(230,9,111,0.28)] transition-transform duration-200 group-hover:scale-105"
          style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 55%, #C6045C 100%)' }}
        >
          <KpiIcon type={type} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[12.5px] font-medium text-[#374151]">{label}</div>
          <div className="mt-0.5 truncate text-[21px] font-bold leading-tight tracking-tight text-[#D40562] tabular-nums xl:text-[23px]">
            {value}
          </div>
          <div className="mt-0.5 truncate text-[11.5px] text-[#6B7280]">{subtext}</div>
        </div>
      </div>
    </Link>
  )
}

function PinkCardHeader({ icon, title, rightContent }) {
  return (
    <div
      className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-white"
      style={{ background: 'linear-gradient(90deg, #C8045D 0%, #E6096F 55%, #F72B8A 100%)' }}
    >
      <div className="flex items-center gap-2">
        <span className="flex h-5 w-5 items-center justify-center text-white/95">{icon}</span>
        <h2 className="text-[14px] font-semibold tracking-wide">{title}</h2>
      </div>
      {rightContent}
    </div>
  )
}

export default function HeadOfficeDashboard() {
  const { branches, branchId, setBranchId } = useBranchFilter()
  const navigate = useNavigate()
  const [periodKey, setPeriodKey] = useState('this_month')
  const [months, setMonths] = useState(6)
  const [data, setData] = useState(null)
  const [offline, setOffline] = useState(false)
  const [syncedAt, setSyncedAt] = useState(null)
  const [loading, setLoading] = useState(true)

  const selectedBranch = useMemo(
    () => branches.find((b) => Number(b.id) === Number(branchId)) || null,
    [branches, branchId]
  )

  const periodLabel = useMemo(
    () => PERIOD_OPTIONS.find((p) => p.key === periodKey)?.label || 'This Month',
    [periodKey]
  )

  useEffect(() => {
    let active = true
    setLoading(true)
    const { from, to } = getPeriodDates(periodKey)
    const qs = new URLSearchParams({ from, to, months: String(months) })
    if (branchId) qs.set('branch_id', String(branchId))

    api
      .get(`/reports/head-office-dashboard?${qs.toString()}`)
      .then((res) => {
        if (active) {
          setOffline(false)
          setData(res)
        }
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          const cached = await getOfflineHeadOfficeDashboard({ branchId, from, to, months })
          if (active) {
            setOffline(true)
            setSyncedAt(cached.synced_at)
            setData(cached)
          }
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [branchId, periodKey, months])

  const branchList = useMemo(() => {
    if (data?.branch_performance?.length) return data.branch_performance
    return branches.map((b) => ({
      branch_id: b.id,
      branch_code: b.code,
      branch_name: b.name,
      is_main: b.is_main,
      bill_count: 0,
      total_amount: 0,
      gross_weight: 0,
      stone_weight: 0,
      net_weight: 0,
      customer_count: 0,
    }))
  }, [data, branches])

  const visibleChartBranches = useMemo(() => {
    if (branchId) {
      return branchList.filter((b) => Number(b.branch_id) === Number(branchId))
    }
    return branchList
  }, [branchList, branchId])

  const chartSeries = useMemo(() => {
    const anchor = dayjs().startOf('month')
    const byMonth = new Map()
    for (const row of data?.monthly_by_branch || []) {
      if (!byMonth.has(row.month)) byMonth.set(row.month, {})
      byMonth.get(row.month)[`b_${row.branch_id}`] = Number(row.total_amount || 0)
    }

    const result = []
    for (let i = months - 1; i >= 0; i--) {
      const d = anchor.subtract(i, 'month')
      const key = d.format('YYYY-MM')
      const row = {
        month: key,
        label: months > 12 ? d.format('MMM YY') : d.format('MMM'),
      }
      for (const b of visibleChartBranches) {
        row[`b_${b.branch_id}`] = byMonth.get(key)?.[`b_${b.branch_id}`] ?? 0
      }
      result.push(row)
    }
    return result
  }, [data, months, visibleChartBranches])

  const puritySummary = useMemo(() => {
    const rows = data?.by_purity || []
    const totalWeight = rows.reduce((acc, r) => acc + Number(r.net_weight || 0), 0)
    return {
      totalWeight,
      items: rows.map((r) => {
        const wt = Number(r.net_weight || 0)
        const pct = totalWeight > 0 ? (wt / totalWeight) * 100 : 0
        return {
          purity: r.purity,
          net_weight: wt,
          amount: Number(r.amount || 0),
          pct,
          color: PURITY_COLORS[r.purity] || '#E6096F',
        }
      }),
    }
  }, [data])

  const periodTotals = data?.period_totals || {}
  const todayTotals = data?.today_totals || {}
  const insights = data?.insights || {}
  const recentBills = data?.recent_bills || []

  const branchScopeLabel = selectedBranch ? selectedBranch.name : 'All Branches'
  const { from: periodFrom, to: periodTo } = useMemo(() => getPeriodDates(periodKey), [periodKey])
  const billsHref = `/bills?from=${periodFrom}&to=${periodTo}`
  const reportsHref = `/reports?period=${periodKey}&from=${periodFrom}&to=${periodTo}`

  return (
    <div className="space-y-4">
      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached dashboard data{syncedAt ? ` (last synced ${dayjs(syncedAt).format('DD MMM, HH:mm')})` : ''}.
        </div>
      )}

      {/* Page Title & Period Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-[0_4px_12px_rgba(230,9,111,0.3)]"
            style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 60%, #C6045C 100%)' }}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M5 13h3v7H5v-7Zm5.5-5h3v12h-3V8ZM16 4h3v16h-3V4Z" />
            </svg>
          </div>
          <div>
            <h1 className="text-[20px] font-bold leading-tight text-[#1E222D]">
              Head Office Overview Dashboard
            </h1>
            <p className="text-[12.5px] text-[#6B7280]">
              {selectedBranch
                ? `Business performance for ${selectedBranch.name} branch`
                : 'Complete business performance across all branches'}
            </p>
          </div>
        </div>

        {/* Period Dropdown */}
        <div className="relative inline-flex items-center rounded-xl border border-[#F2D3E2] bg-white shadow-[0_2px_8px_rgba(200,10,90,0.06)]">
          <span className="pointer-events-none pl-3 text-[#C80860]">
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
              <path d="M12.75 12.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM7.5 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM8.25 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM9.75 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM10.5 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM12 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM12.75 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM14.25 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM15 17.25a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM16.5 15.75a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM15 12.75a.75.75 0 1 1-1.5 0 .75.75 0 0 1 1.5 0ZM16.5 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Z" />
              <path fillRule="evenodd" d="M6.75 2.25A.75.75 0 0 1 7.5 3v1.5h9V3A.75.75 0 0 1 18 3v1.5h.75a3 3 0 0 1 3 3v11.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3H6V3a.75.75 0 0 1 .75-.75Zm13.5 9a1.5 1.5 0 0 0-1.5-1.5H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5v-7.5Z" clipRule="evenodd" />
            </svg>
          </span>
          <select
            aria-label="Select dashboard period"
            value={periodKey}
            onChange={(e) => setPeriodKey(e.target.value)}
            className="appearance-none bg-transparent py-2 pl-2 pr-8 text-[13px] font-medium text-[#1E222D] focus:outline-none cursor-pointer"
          >
            {PERIOD_OPTIONS.map((opt) => (
              <option key={opt.key} value={opt.key}>
                {opt.label}
              </option>
            ))}
          </select>
          <span className="pointer-events-none absolute right-2.5 text-[#4B5563]">
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
            </svg>
          </span>
        </div>
      </div>

      {loading && !data ? (
        <div className="py-14 text-center text-sm text-gray-400">Loading Head Office Overview…</div>
      ) : (
        <>
          {/* Row 1: 5 KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-5">
            <KpiSummaryCard
              label="Total Bills"
              value={Number(periodTotals.bill_count || 0).toLocaleString('en-IN')}
              subtext={branchScopeLabel}
              type="bills"
              to={billsHref}
            />
            <KpiSummaryCard
              label="Total Amount"
              value={formatINR(periodTotals.total_amount)}
              subtext="Purchase Value"
              type="amount"
              to={reportsHref}
            />
            <KpiSummaryCard
              label="Net Weight"
              value={formatWeight(periodTotals.net_weight)}
              subtext="Total Gold"
              type="net"
              to={reportsHref}
            />
            <KpiSummaryCard
              label="Stone Weight"
              value={formatWeight(periodTotals.stone_weight)}
              subtext="Total Stone"
              type="stone"
              to={reportsHref}
            />
            <KpiSummaryCard
              label="Total Customers"
              value={Number(periodTotals.customer_count || 0).toLocaleString('en-IN')}
              subtext={selectedBranch ? selectedBranch.name : 'Across Branches'}
              type="customers"
              to="/customers"
            />
          </div>

          {/* Row 2: Branch-wise Performance + Monthly Branch Performance */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Branch-wise Performance Table */}
            <div className="card overflow-hidden xl:col-span-7">
              <PinkCardHeader
                title="Branch-wise Performance"
                icon={
                  <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M5.223 2.25c-.497 0-.974.198-1.325.55l-1.3 1.298A3.75 3.75 0 0 0 7.5 9.75c.627.47 1.406.75 2.25.75.844 0 1.624-.28 2.25-.75.626.47 1.406.75 2.25.75.844 0 1.623-.28 2.25-.75a3.75 3.75 0 0 0 4.902-5.652l-1.3-1.299a1.875 1.875 0 0 0-1.325-.549H5.223Z" />
                    <path fillRule="evenodd" d="M3 20.25v-8.755c1.42.674 3.08.673 4.5 0A5.234 5.234 0 0 0 9.75 12c.804 0 1.568-.182 2.25-.506a5.234 5.234 0 0 0 2.25.506c.804 0 1.567-.182 2.25-.506 1.42.674 3.08.675 4.5.001v8.755h.75a.75.75 0 0 1 0 1.5H2.25a.75.75 0 0 1 0-1.5H3Z" clipRule="evenodd" />
                  </svg>
                }
                rightContent={
                  selectedBranch ? (
                    <button
                      type="button"
                      onClick={() => setBranchId(null)}
                      className="rounded-full bg-white/20 px-2.5 py-0.5 text-[11.5px] font-medium text-white hover:bg-white/30 cursor-pointer"
                    >
                      Show All
                    </button>
                  ) : null
                }
              />

              <div className="overflow-x-auto p-3">
                <table className="min-w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[#F5DCE8] bg-[#FFF7FB] text-left text-[12px] font-semibold text-[#C8045D]">
                      <th className="px-3 py-2.5 rounded-l-lg">Branch</th>
                      <th className="px-2.5 py-2.5 text-center">Bills</th>
                      <th className="px-2.5 py-2.5 text-right">Amount</th>
                      <th className="px-2.5 py-2.5 text-right">Gross Weight</th>
                      <th className="px-2.5 py-2.5 text-right">Stone Weight</th>
                      <th className="px-2.5 py-2.5 text-right">Net Weight</th>
                      <th className="px-3 py-2.5 text-center rounded-r-lg">Customers</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F9EDF2]">
                    {branchList.map((b) => {
                      const isSelected = Number(branchId) === Number(b.branch_id)
                      return (
                        <tr
                          key={b.branch_id}
                          onClick={() => setBranchId(isSelected ? null : Number(b.branch_id))}
                          className={`cursor-pointer transition-colors ${
                            isSelected ? 'bg-[#FFF0F7]' : 'hover:bg-[#FFF9FC]'
                          }`}
                        >
                          <td className="px-3 py-3 font-semibold text-[#1E222D]">
                            <span className="inline-flex items-center gap-1.5">
                              <span>{b.branch_name}</span>
                              <span className="text-[#E6096F]">&rsaquo;</span>
                            </span>
                          </td>
                          <td className="px-2.5 py-3 text-center tabular-nums text-[#374151]">
                            {Number(b.bill_count || 0)}
                          </td>
                          <td className="px-2.5 py-3 text-right font-medium tabular-nums text-[#1E222D]">
                            {formatINR(b.total_amount)}
                          </td>
                          <td className="px-2.5 py-3 text-right tabular-nums text-[#374151]">
                            {formatWeight(b.gross_weight)}
                          </td>
                          <td className="px-2.5 py-3 text-right tabular-nums text-[#374151]">
                            {formatWeight(b.stone_weight)}
                          </td>
                          <td className="px-2.5 py-3 text-right font-medium tabular-nums text-[#1E222D]">
                            {formatWeight(b.net_weight)}
                          </td>
                          <td className="px-3 py-3 text-center tabular-nums text-[#374151]">
                            {Number(b.customer_count || 0)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Monthly Branch Performance Chart */}
            <div className="card flex flex-col overflow-hidden xl:col-span-5">
              <PinkCardHeader
                title="Monthly Branch Performance"
                icon={
                  <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M3 13h3v7H3v-7Zm5-4h3v11H8V9Zm5-4h3v15h-3V5Zm5 6h3v9h-3v-9Z" />
                  </svg>
                }
                rightContent={
                  <div className="inline-flex items-center rounded-full bg-white p-0.5 shadow-xs">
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
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold transition-all cursor-pointer ${
                            active ? 'text-white' : 'text-[#374151] hover:text-[#E6096F]'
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
                }
              />

              <div className="flex flex-1 flex-col px-4 pt-3 pb-3">
                {/* Branch Legend */}
                <div className="mb-2 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-[11.5px] font-medium text-[#374151]">
                  {visibleChartBranches.map((b, idx) => (
                    <span key={b.branch_id} className="inline-flex items-center gap-1.5">
                      <span
                        className="h-2.5 w-2.5 rounded-xs"
                        style={{ backgroundColor: BRANCH_COLORS[idx % BRANCH_COLORS.length] }}
                      />
                      <span>{b.branch_name}</span>
                    </span>
                  ))}
                </div>

                <div className="min-h-[195px] flex-1">
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={chartSeries} barGap={3} barCategoryGap="22%">
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F5E4EC" />
                      <XAxis
                        dataKey="label"
                        fontSize={11.5}
                        tickLine={false}
                        axisLine={{ stroke: '#E5CBD7' }}
                        tick={{ fill: '#374151' }}
                      />
                      <YAxis
                        fontSize={11}
                        tickLine={false}
                        axisLine={false}
                        tick={{ fill: '#6B7280' }}
                        tickFormatter={formatCompactAxis}
                        width={42}
                      />
                      <Tooltip
                        formatter={(val, name) => [formatINR(val), name]}
                        contentStyle={{
                          borderRadius: '12px',
                          borderColor: '#F5D3E6',
                          fontSize: '12px',
                        }}
                      />
                      {visibleChartBranches.map((b, idx) => (
                        <Bar
                          key={b.branch_id}
                          dataKey={`b_${b.branch_id}`}
                          name={b.branch_name}
                          fill={BRANCH_COLORS[idx % BRANCH_COLORS.length]}
                          radius={[4, 4, 0, 0]}
                          maxBarSize={18}
                          isAnimationActive={false}
                        />
                      ))}
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>
          </div>

          {/* Row 3: 4 Summary / Insight / Purity Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {/* Today's Summary */}
            <div className="card overflow-hidden">
              <PinkCardHeader
                title="Today's Summary"
                icon={
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M6.75 2.25A.75.75 0 0 1 7.5 3v1.5h9V3A.75.75 0 0 1 18 3v1.5h.75a3 3 0 0 1 3 3v11.25a3 3 0 0 1-3 3H5.25a3 3 0 0 1-3-3V7.5a3 3 0 0 1 3-3H6V3a.75.75 0 0 1 .75-.75Zm13.5 9a1.5 1.5 0 0 0-1.5-1.5H5.25a1.5 1.5 0 0 0-1.5 1.5v7.5a1.5 1.5 0 0 0 1.5 1.5h13.5a1.5 1.5 0 0 0 1.5-1.5v-7.5Z" clipRule="evenodd" />
                  </svg>
                }
              />
              <div className="divide-y divide-[#F9EDF2] px-4 py-1.5 text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[#E6096F]">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M5 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5Z" />
                      </svg>
                    </span>
                    Today&apos;s Bills
                  </span>
                  <span className="font-bold tabular-nums text-[#D40562]">
                    {Number(todayTotals.bill_count || 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[12px] font-bold text-[#E6096F]">
                      ₹
                    </span>
                    Today&apos;s Amount
                  </span>
                  <span className="font-bold tabular-nums text-[#D40562]">
                    {formatINR(todayTotals.total_amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[#E6096F]">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M6 8h12l2 11H4L6 8Z" />
                        <path d="M9 8a3 3 0 0 1 6 0" />
                      </svg>
                    </span>
                    Today&apos;s Weight
                  </span>
                  <span className="font-bold tabular-nums text-[#1E222D]">
                    {formatWeight(todayTotals.net_weight)}
                  </span>
                </div>
              </div>
            </div>

            {/* Period Summary (This Month Summary) */}
            <div className="card overflow-hidden">
              <PinkCardHeader
                title={`${periodLabel} Summary`}
                icon={
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M5 13h3v7H5v-7Zm5.5-5h3v12h-3V8ZM16 4h3v16h-3V4Z" />
                  </svg>
                }
              />
              <div className="divide-y divide-[#F9EDF2] px-4 py-1.5 text-[13px]">
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[#E6096F]">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
                        <path d="M5 4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2H5Z" />
                      </svg>
                    </span>
                    Total Bills
                  </span>
                  <span className="font-bold tabular-nums text-[#D40562]">
                    {Number(periodTotals.bill_count || 0)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[12px] font-bold text-[#E6096F]">
                      ₹
                    </span>
                    Total Amount
                  </span>
                  <span className="font-bold tabular-nums text-[#D40562]">
                    {formatINR(periodTotals.total_amount)}
                  </span>
                </div>
                <div className="flex items-center justify-between py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FDEAF3] text-[#E6096F]">
                      <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                        <path d="M6 8h12l2 11H4L6 8Z" />
                        <path d="M9 8a3 3 0 0 1 6 0" />
                      </svg>
                    </span>
                    Total Weight
                  </span>
                  <span className="font-bold tabular-nums text-[#1E222D]">
                    {formatWeight(periodTotals.net_weight)}
                  </span>
                </div>
              </div>
            </div>

            {/* Business Insights */}
            <div className="card overflow-hidden">
              <PinkCardHeader
                title="Business Insights"
                icon={
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M5.166 2.621v.858c-1.035.148-2.059.33-3.071.543a.75.75 0 0 0-.584.859 6.753 6.753 0 0 0 6.138 5.6 6.73 6.73 0 0 0 2.743 1.346A6.707 6.707 0 0 1 9.279 15H8.54c-1.036 0-1.875.84-1.875 1.875V19.5h-.75a2.25 2.25 0 0 0-2.25 2.25c0 .414.336.75.75.75h15a.75.75 0 0 0 .75-.75 2.25 2.25 0 0 0-2.25-2.25h-.75v-2.625c0-1.036-.84-1.875-1.875-1.875h-.739a6.706 6.706 0 0 1-1.112-3.173 6.73 6.73 0 0 0 2.743-1.347 6.753 6.753 0 0 0 6.139-5.6.75.75 0 0 0-.585-.858 47.077 47.077 0 0 0-3.07-.543V2.62a.75.75 0 0 0-.658-.744 49.22 49.22 0 0 0-6.093-.377c-2.063 0-4.096.128-6.093.377a.75.75 0 0 0-.657.744Z" clipRule="evenodd" />
                  </svg>
                }
              />
              <div className="divide-y divide-[#F9EDF2] px-4 py-1.5 text-[13px]">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FFF5DF] text-[#D49B1A]">
                      ★
                    </span>
                    Top Branch
                  </span>
                  <span className="rounded-full border border-[#F5D3E6] bg-[#FFF5FA] px-3 py-0.5 text-[12px] font-semibold text-[#C8045D]">
                    {insights.top_branch || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FFF5DF] text-[#D49B1A]">
                      ⚡
                    </span>
                    Most Active Branch
                  </span>
                  <span className="rounded-full border border-[#F5D3E6] bg-[#FFF5FA] px-3 py-0.5 text-[12px] font-semibold text-[#C8045D]">
                    {insights.most_active_branch || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <span className="flex items-center gap-2 text-[#4B5563]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#FFF5DF] text-[#D49B1A]">
                      🏆
                    </span>
                    Best Purity
                  </span>
                  <span className="rounded-full border border-[#F5D3E6] bg-[#FFF5FA] px-3 py-0.5 text-[12px] font-semibold text-[#C8045D]">
                    {insights.best_purity || '—'}
                  </span>
                </div>
              </div>
            </div>

            {/* Purity-wise Purchase Summary */}
            <div className="card flex flex-col overflow-hidden">
              <PinkCardHeader
                title="Purity-wise Purchase Summary"
                icon={
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path d="M6 3h12l4 6-10 12L2 9l4-6z" />
                  </svg>
                }
              />
              <div className="flex flex-1 items-center justify-between gap-2 px-3 py-3">
                {puritySummary.items.length > 0 ? (
                  <>
                    <div className="relative h-[126px] w-[126px] shrink-0">
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={puritySummary.items}
                            dataKey="net_weight"
                            nameKey="purity"
                            innerRadius={36}
                            outerRadius={54}
                            paddingAngle={2}
                            stroke="none"
                            isAnimationActive={false}
                          >
                            {puritySummary.items.map((entry) => (
                              <Cell key={entry.purity} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(val, name) => [formatWeight(val), name]}
                            contentStyle={{
                              borderRadius: '10px',
                              borderColor: '#F5D3E6',
                              fontSize: '12px',
                            }}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                        <span className="text-[11px] font-bold leading-tight text-[#1E222D]">
                          {Number(puritySummary.totalWeight).toFixed(2)} g
                        </span>
                        <span className="text-[10px] text-[#6B7280]">Total</span>
                      </div>
                    </div>

                    <div className="flex-1 space-y-2 pr-1 text-[12.5px]">
                      {puritySummary.items.map((p) => (
                        <div key={p.purity} className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#374151]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.purity}
                          </span>
                          <span className="font-semibold tabular-nums text-[#1E222D]">
                            {p.pct.toFixed(1)}%
                          </span>
                        </div>
                      ))}
                    </div>
                  </>
                ) : (
                  <div className="w-full py-6 text-center text-[12.5px] text-[#6B7280]">
                    No purity data for this period
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Row 4: Recent Bills + Quick Actions */}
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
            {/* Recent Bills */}
            <div className="card overflow-hidden xl:col-span-8">
              <PinkCardHeader
                title={`Recent Bills (${branchScopeLabel})`}
                icon={
                  <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M12 2.25c-5.385 0-9.75 4.365-9.75 9.75s4.365 9.75 9.75 9.75 9.75-4.365 9.75-9.75S17.385 2.25 12 2.25ZM12.75 6a.75.75 0 0 0-1.5 0v6c0 .414.336.75.75.75h4.5a.75.75 0 0 0 0-1.5h-3.75V6Z" clipRule="evenodd" />
                  </svg>
                }
                rightContent={
                  <Link
                    to="/bills"
                    className="inline-flex items-center gap-1 rounded-full bg-white/20 px-3 py-0.5 text-[12px] font-medium text-white transition-colors hover:bg-white/30"
                  >
                    <span>View All</span>
                    <span>&rarr;</span>
                  </Link>
                }
              />

              <div className="overflow-x-auto p-3">
                <table className="min-w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[#F5DCE8] bg-[#FFF7FB] text-left text-[12px] font-semibold text-[#C8045D]">
                      <th className="px-3 py-2 rounded-l-lg">Bill No</th>
                      <th className="px-3 py-2">Branch</th>
                      <th className="px-3 py-2">Customer</th>
                      <th className="px-3 py-2">Date &amp; Time</th>
                      <th className="px-3 py-2 text-right">Weight</th>
                      <th className="px-3 py-2 text-right rounded-r-lg">Amount</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F9EDF2]">
                    {recentBills.map((bill) => (
                      <tr
                        key={bill.id}
                        onClick={() => navigate(`/bills/${bill.id}`)}
                        className="cursor-pointer transition-colors hover:bg-[#FFF9FC]"
                      >
                        <td className="px-3 py-2.5 font-semibold text-[#1E222D]">{bill.bill_no}</td>
                        <td className="px-3 py-2.5 text-[#374151]">{bill.branch_name}</td>
                        <td className="px-3 py-2.5 text-[#1E222D]">{bill.customer_name}</td>
                        <td className="px-3 py-2.5 text-[#4B5563]">
                          {dayjs(bill.created_at || bill.bill_date).format('DD MMM YYYY, hh:mm A')}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-[#374151]">
                          {formatWeight(bill.total_net_weight)}
                        </td>
                        <td className="px-3 py-2.5 text-right font-semibold tabular-nums text-[#1E222D]">
                          {formatINR(bill.final_amount)}
                        </td>
                      </tr>
                    ))}
                    {recentBills.length === 0 && (
                      <tr>
                        <td colSpan={6} className="py-6 text-center text-[13px] text-[#6B7280]">
                          No recent bills found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Quick Actions */}
            <div className="card flex flex-col justify-between p-4 xl:col-span-4">
              <div className="mb-3 flex items-center gap-2">
                <span className="text-[#E6096F]">
                  <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                    <path fillRule="evenodd" d="M14.615 1.595a.75.75 0 0 1 .359.852L12.982 9.75h7.268a.75.75 0 0 1 .548 1.262l-10.5 11.25a.75.75 0 0 1-1.272-.71l1.992-7.302H3.75a.75.75 0 0 1-.548-1.262l10.5-11.25a.75.75 0 0 1 .913-.143Z" clipRule="evenodd" />
                  </svg>
                </span>
                <h2 className="text-[15px] font-bold text-[#1E222D]">Quick Actions</h2>
              </div>

              <div className="grid flex-1 grid-cols-2 gap-2.5 sm:grid-cols-4">
                <Link
                  to="/reports"
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5DCE8] bg-gradient-to-b from-[#FFF9FC] to-[#FCEEF6] p-3 text-center transition-all hover:border-[#E6096F]/50 hover:shadow-sm"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#D40562] shadow-xs">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M11.25 2.25A9.75 9.75 0 1 0 21 12h-9.75V2.25Z" />
                      <path d="M12.75 2.25V10.5H21a9.75 9.75 0 0 0-8.25-8.25Z" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold text-[#1E222D]">View Reports</span>
                </Link>

                <Link
                  to="/settings/branches"
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5DCE8] bg-gradient-to-b from-[#FFF9FC] to-[#FCEEF6] p-3 text-center transition-all hover:border-[#E6096F]/50 hover:shadow-sm"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#D40562] shadow-xs">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M5.223 2.25c-.497 0-.974.198-1.325.55l-1.3 1.298A3.75 3.75 0 0 0 7.5 9.75c.627.47 1.406.75 2.25.75.844 0 1.624-.28 2.25-.75.626.47 1.406.75 2.25.75.844 0 1.623-.28 2.25-.75a3.75 3.75 0 0 0 4.902-5.652l-1.3-1.299a1.875 1.875 0 0 0-1.325-.549H5.223Z" />
                      <path fillRule="evenodd" d="M3 20.25v-8.755c1.42.674 3.08.673 4.5 0A5.234 5.234 0 0 0 9.75 12c.804 0 1.568-.182 2.25-.506a5.234 5.234 0 0 0 2.25.506c.804 0 1.567-.182 2.25-.506 1.42.674 3.08.675 4.5.001v8.755h.75a.75.75 0 0 1 0 1.5H2.25a.75.75 0 0 1 0-1.5H3Z" clipRule="evenodd" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold text-[#1E222D]">Branch Details</span>
                </Link>

                <Link
                  to="/customers"
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5DCE8] bg-gradient-to-b from-[#FFF9FC] to-[#FCEEF6] p-3 text-center transition-all hover:border-[#E6096F]/50 hover:shadow-sm"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#D40562] shadow-xs">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path d="M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0ZM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003Z" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold text-[#1E222D]">Customers</span>
                </Link>

                <Link
                  to="/settings"
                  className="flex flex-col items-center justify-center gap-2 rounded-2xl border border-[#F5DCE8] bg-gradient-to-b from-[#FFF9FC] to-[#FCEEF6] p-3 text-center transition-all hover:border-[#E6096F]/50 hover:shadow-sm"
                >
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#D40562] shadow-xs">
                    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                      <path fillRule="evenodd" d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 0 0-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 0 0-2.282.819l-.922 1.597a1.875 1.875 0 0 0 .432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 0 0 0 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 0 0-.432 2.385l.922 1.597a1.875 1.875 0 0 0 2.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.114.335-.125.45-.082l1.02.382a1.875 1.875 0 0 0 2.28-.819l.923-1.597a1.875 1.875 0 0 0-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 0 0 0-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 0 0-2.282-.818l-1.02.382c-.114.043-.282.031-.449-.083a7.49 7.49 0 0 0-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 0 0-1.85-1.567h-1.843ZM12 15.75a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" clipRule="evenodd" />
                    </svg>
                  </span>
                  <span className="text-[12px] font-semibold text-[#1E222D]">Settings</span>
                </Link>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  )
}
