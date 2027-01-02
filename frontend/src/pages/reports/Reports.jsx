import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from 'recharts'
import dayjs from 'dayjs'
import { api, ApiError } from '../../api/client'
import { exportToExcel } from '../../utils/excel'
import { getOfflineReports } from '../../offline/cache'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { formatINR, formatWeight, formatDate } from '../../utils/format'

function getPresetRange(key) {
  const now = dayjs()
  switch (key) {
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

function buildTwelveMonthSeries(rows) {
  const byMonth = new Map()
  for (const row of rows || []) {
    if (row?.month) {
      byMonth.set(row.month, row)
    }
  }

  const anchor = dayjs().startOf('month')
  const series = []
  for (let i = 11; i >= 0; i--) {
    const d = anchor.subtract(i, 'month')
    const key = d.format('YYYY-MM')
    const match = byMonth.get(key)
    series.push({
      month: key,
      shortLabel: d.format('MMM'),
      fullLabel: d.format('MMM YYYY'),
      bill_count: Number(match?.bill_count ?? 0),
      total_amount: Number(match?.total_amount ?? 0),
      net_weight: Number(match?.net_weight ?? 0),
    })
  }
  return series
}

function formatCompactINR(v) {
  const n = Number(v || 0)
  if (n === 0) return '₹0'
  if (n >= 10000000) return `₹${(n / 10000000).toFixed(n % 10000000 === 0 ? 0 : 1)}Cr`
  if (n >= 100000) return `₹${(n / 100000).toFixed(n % 100000 === 0 ? 0 : 1)}L`
  if (n >= 1000) return `₹${Math.round(n / 1000)}k`
  return `₹${Math.round(n)}`
}

function KpiIcon({ type }) {
  switch (type) {
    case 'bills':
      return (
        <svg className="h-4.5 w-4.5 text-white" viewBox="0 0 24 24" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0 0 16.5 9h-1.875a1.875 1.875 0 0 1-1.875-1.875V5.25A3.75 3.75 0 0 0 9 1.5H5.625ZM7.5 15a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 0 1.5h-7.5A.75.75 0 0 1 7.5 15Zm.75 2.25a.75.75 0 0 0 0 1.5H12a.75.75 0 0 0 0-1.5H8.25Z"
            clipRule="evenodd"
          />
          <path d="M12.971 1.816A5.23 5.23 0 0 1 14.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 0 1 3.434 1.279 9.768 9.768 0 0 0-6.963-6.963Z" />
        </svg>
      )
    case 'amount':
      return <span className="text-[18px] font-bold leading-none text-white">₹</span>
    case 'net':
      return (
        <svg className="h-4.5 w-4.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3v18" />
          <path d="M8 21h8" />
          <path d="M5 7h14" />
          <path d="M5 7l-2.5 6h5L5 7z" />
          <path d="M19 7l-2.5 6h5L19 7z" />
        </svg>
      )
    case 'stone':
      return (
        <svg className="h-4.5 w-4.5 text-white" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinejoin="round">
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

function KpiCard({ label, value, subtext, type, accent = 'pink' }) {
  const isRose = accent === 'rose'
  return (
    <div
      className={`relative flex items-center gap-3.5 overflow-hidden rounded-2xl border px-4 py-3.5 shadow-[0_4px_16px_rgba(180,20,90,0.04)] transition-shadow hover:shadow-[0_6px_20px_rgba(230,9,111,0.09)] ${
        isRose ? 'border-[#F4CBE0]' : 'border-[#F5DCE8]'
      }`}
      style={{
        background: isRose
          ? 'linear-gradient(135deg, #FFFFFF 0%, #FFF5FA 65%, #FCE7F3 100%)'
          : 'linear-gradient(135deg, #FFFFFF 0%, #FFF9FC 65%, #FDF0F6 100%)',
      }}
    >
      <div
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl shadow-[0_4px_10px_rgba(230,9,111,0.26)]"
        style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 58%, #C6045C 100%)' }}
      >
        <KpiIcon type={type} />
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[12px] font-medium text-[#6B7280]">{label}</div>
        <div className="mt-0.5 truncate text-[21px] font-bold leading-tight tracking-tight text-[#1E222D] tabular-nums">
          {value}
        </div>
        {subtext && <div className="mt-0.5 truncate text-[11px] text-[#9CA3AF]">{subtext}</div>}
      </div>
    </div>
  )
}

function SectionHeader({ title, subtitle, badge, icon }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F7E5EE] px-5 py-3.5">
      <div className="flex items-center gap-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#FDF0F6] text-[#E6096F]">
          {icon}
        </div>
        <div>
          <h2 className="text-[14.5px] font-bold leading-tight text-[#1E222D]">{title}</h2>
          {subtitle && <p className="text-[11.5px] text-[#6B7280]">{subtitle}</p>}
        </div>
      </div>
      {badge !== undefined && badge !== null && (
        <span className="inline-flex items-center rounded-full border border-[#F2D3E2] bg-[#FFF5F9] px-2.5 py-0.5 text-[11.5px] font-semibold text-[#C8045D] tabular-nums">
          {badge}
        </span>
      )}
    </div>
  )
}

function EmptyState({ message }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1.5 py-7 text-center">
      <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#FDF0F6] text-[#E6096F]">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
      </span>
      <span className="text-[13px] font-medium text-[#6B7280]">{message}</span>
    </div>
  )
}

function ChartTooltip({ active, payload, mode }) {
  if (!active || !payload?.length) return null
  const item = payload[0]?.payload
  if (!item) return null

  return (
    <div className="rounded-xl border border-[#F2D3E2] bg-white/95 px-3.5 py-2.5 text-[12px] shadow-[0_8px_24px_rgba(180,20,90,0.12)] backdrop-blur-xs">
      <div className="mb-1.5 font-bold text-[#1E222D]">{item.fullLabel}</div>
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#6B7280]">Purchase Value</span>
          <span className={`font-semibold tabular-nums ${mode === 'amount' ? 'text-[#E6096F]' : 'text-[#1E222D]'}`}>
            {formatINR(item.total_amount)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#6B7280]">Net Weight</span>
          <span className={`font-semibold tabular-nums ${mode === 'weight' ? 'text-[#E6096F]' : 'text-[#1E222D]'}`}>
            {formatWeight(item.net_weight)}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[#6B7280]">Bills</span>
          <span className="font-semibold text-[#1E222D] tabular-nums">{item.bill_count}</span>
        </div>
      </div>
    </div>
  )
}

export default function Reports() {
  const { branchId } = useBranchFilter()
  const [searchParams] = useSearchParams()
  const initialPreset = searchParams.get('period') || 'this_month'
  const initialRange = useMemo(() => {
    const qFrom = searchParams.get('from')
    const qTo = searchParams.get('to')
    if (qFrom && qTo) return { from: qFrom, to: qTo }
    return getPresetRange(initialPreset)
  }, [initialPreset, searchParams])
  const [from, setFrom] = useState(initialRange.from)
  const [to, setTo] = useState(initialRange.to)
  const [activePreset, setActivePreset] = useState(initialPreset)
  const [summary, setSummary] = useState(null)
  const [monthlyRaw, setMonthlyRaw] = useState([])
  const [branchComparison, setBranchComparison] = useState([])
  const [cancelledEdited, setCancelledEdited] = useState({ cancelled: [], edited: [] })
  const [offline, setOffline] = useState(false)
  const [syncedAt, setSyncedAt] = useState(null)
  const [loadedKey, setLoadedKey] = useState('')

  const requestKey = `${from}|${to}|${branchId ?? ''}`
  const loading = loadedKey !== requestKey

  useEffect(() => {
    let cancelled = false
    const qs = `from=${from}&to=${to}${branchId ? `&branch_id=${branchId}` : ''}`
    const requests = [
      api.get(`/reports/summary?${qs}`),
      api.get(`/reports/monthly?months=12${branchId ? `&branch_id=${branchId}` : ''}`),
      api.get(`/reports/cancelled-edited?${qs}`),
      api.get(`/reports/branch-comparison?from=${from}&to=${to}`),
    ]

    Promise.all(requests)
      .then(([sumRes, monthRes, ceRes, branchRes]) => {
        if (cancelled) return
        setOffline(false)
        setSummary(sumRes)
        setMonthlyRaw(monthRes?.rows || [])
        setCancelledEdited(ceRes || { cancelled: [], edited: [] })
        setBranchComparison(branchRes?.rows || [])
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          const cached = await getOfflineReports({ branchId, from, to })
          if (cancelled) return
          setOffline(true)
          setSyncedAt(cached.synced_at)
          setSummary(cached.summary)
          setMonthlyRaw(cached.monthly)
          setCancelledEdited(cached.cancelledEdited)
          setBranchComparison(cached.branchComparison)
        }
      })
      .finally(() => {
        if (!cancelled) setLoadedKey(requestKey)
      })

    return () => {
      cancelled = true
    }
  }, [from, to, branchId, requestKey])

  function applyPreset(key) {
    const range = getPresetRange(key)
    setFrom(range.from)
    setTo(range.to)
    setActivePreset(key)
  }

  async function exportCsv() {
    try {
      const qs = new URLSearchParams({ from, to, per_page: '10000' })
      if (branchId) qs.set('branch_id', branchId)
      const res = await api.get(`/bills?${qs.toString()}`)
      const rows = (res.bills || []).map((b) => ({
        'Bill No': b.bill_no,
        Date: b.bill_date,
        Branch: b.branch_name || '',
        Customer: b.customer_name || '',
        Mobile: b.customer_mobile || '',
        'Gross Wt (g)': b.total_gross_weight,
        'Stone Wt (g)': b.total_stone_weight,
        'Net Wt (g)': b.total_net_weight,
        'Calculated Total': b.calculated_total,
        'Final Amount': b.final_amount,
        Status: b.status,
      }))
      exportToExcel(rows, `bills_${from}_to_${to}.xlsx`, 'Bills')
    } catch (err) {
      alert(err.message || 'Export failed')
    }
  }

  const monthlySeries = useMemo(() => buildTwelveMonthSeries(monthlyRaw), [monthlyRaw])
  const hasAmountData = monthlySeries.some((m) => m.total_amount > 0)
  const hasWeightData = monthlySeries.some((m) => m.net_weight > 0)
  const twelveMonthTotal = monthlySeries.reduce((acc, m) => acc + m.total_amount, 0)
  const twelveMonthWeight = monthlySeries.reduce((acc, m) => acc + m.net_weight, 0)

  const purityRows = useMemo(() => summary?.by_purity ?? [], [summary?.by_purity])
  const purityTotals = useMemo(
    () =>
      purityRows.reduce(
        (acc, p) => ({
          item_count: acc.item_count + Number(p.item_count || 0),
          gross_weight: acc.gross_weight + Number(p.gross_weight || 0),
          stone_weight: acc.stone_weight + Number(p.stone_weight || 0),
          net_weight: acc.net_weight + Number(p.net_weight || 0),
          amount: acc.amount + Number(p.amount || 0),
        }),
        { item_count: 0, gross_weight: 0, stone_weight: 0, net_weight: 0, amount: 0 }
      ),
    [purityRows]
  )

  const branchTotals = useMemo(
    () =>
      branchComparison.reduce(
        (acc, b) => ({
          bill_count: acc.bill_count + Number(b.bill_count || 0),
          net_weight: acc.net_weight + Number(b.net_weight || 0),
          total_amount: acc.total_amount + Number(b.total_amount || 0),
        }),
        { bill_count: 0, net_weight: 0, total_amount: 0 }
      ),
    [branchComparison]
  )

  const cancelledList = cancelledEdited?.cancelled ?? []
  const editedList = cancelledEdited?.edited ?? []

  const [custQuery, setCustQuery] = useState('')
  const [custBills, setCustBills] = useState([])
  const [custTotals, setCustTotals] = useState(null)
  const [custLoading, setCustLoading] = useState(false)

  const searchCustomerBills = async (e) => {
    if (e) e.preventDefault()
    setCustLoading(true)
    try {
      const qs = new URLSearchParams()
      if (custQuery.trim()) qs.set('q', custQuery.trim())
      if (from) qs.set('from', from)
      if (to) qs.set('to', to)
      if (branchId) qs.set('branch_id', branchId)
      const res = await api.get(`/reports/customer-bills?${qs.toString()}`)
      setCustBills(res.bills || [])
      setCustTotals(res.totals || null)
    } catch {
      setCustBills([])
    } finally {
      setCustLoading(false)
    }
  }

  return (
    <div className="w-full space-y-4">
      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached report data{syncedAt ? ` (last synced ${dayjs(syncedAt).format('DD MMM, HH:mm')})` : ''}.
        </div>
      )}
      {/* Header & Filters Toolbar */}
      <div className="card flex flex-col gap-3 px-5 py-3.5 xl:flex-row xl:items-center xl:justify-between">
        <div className="flex items-center gap-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-[0_4px_12px_rgba(230,9,111,0.28)]"
            style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 60%, #C6045C 100%)' }}
          >
            <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75ZM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 0 1-1.875-1.875V8.625ZM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 0 1 3 19.875v-6.75Z" />
            </svg>
          </div>
          <div>
            <h1 className="text-[19px] font-bold leading-tight text-[#1E222D]">Reports &amp; Analytics</h1>
            <p className="text-[12px] text-[#6B7280]">
              Purchase summary, 12-month trends, purity breakdown &amp; audit logs
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Quick Presets */}
          <div className="flex w-full items-stretch rounded-xl border border-[#F2D3E2] bg-[#FFF5F9] p-0.5 sm:inline-flex sm:w-auto sm:items-center">
            {[
              { key: 'this_month', label: 'This Month' },
              { key: 'last_month', label: 'Last Month' },
              { key: 'last_3m', label: '3 Months' },
              { key: 'this_year', label: 'This Year' },
            ].map((p) => {
              const active = activePreset === p.key
              return (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => applyPreset(p.key)}
                  className={`flex-1 rounded-lg px-1.5 py-1.5 text-[12px] font-medium transition-all cursor-pointer sm:flex-none sm:px-2.5 sm:py-1 ${
                    active ? 'bg-white text-[#C8045D] shadow-xs' : 'text-[#4B5563] hover:text-[#E6096F]'
                  }`}
                >
                  {p.label}
                </button>
              )
            })}
          </div>

          {/* Date Inputs */}
          <div className="grid w-full grid-cols-[auto_1fr] items-center gap-1.5 rounded-xl border border-[#E8D2DC] bg-white px-2.5 py-1 sm:flex sm:w-auto">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#9CA3AF]">From</span>
            <input
              type="date"
              aria-label="From date"
              className="min-w-0 bg-transparent py-1 text-[13px] font-medium text-[#1E222D] focus:outline-none sm:py-0"
              value={from}
              max={to}
              onChange={(e) => {
                setFrom(e.target.value)
                setActivePreset(null)
              }}
            />
            <span className="hidden px-1 text-xs text-[#D1D5DB] sm:inline">→</span>
            <span className="text-[11px] font-semibold uppercase tracking-wide text-[#9CA3AF]">To</span>
            <input
              type="date"
              aria-label="To date"
              className="min-w-0 bg-transparent py-1 text-[13px] font-medium text-[#1E222D] focus:outline-none sm:py-0"
              value={to}
              min={from}
              onChange={(e) => {
                setTo(e.target.value)
                setActivePreset(null)
              }}
            />
          </div>

          {/* Excel Export */}
          <button
            type="button"
            onClick={exportCsv}
            className="btn-primary !rounded-xl !px-4 !py-2 !text-[13px]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          label="Bills"
          value={summary?.totals?.bill_count ?? 0}
          subtext={loading ? 'Updating…' : 'Active purchase bills'}
          type="bills"
          accent="pink"
        />
        <KpiCard
          label="Amount Paid"
          value={formatINR(summary?.totals?.total_amount)}
          subtext="Total final payout"
          type="amount"
          accent="rose"
        />
        <KpiCard
          label="Net Weight"
          value={formatWeight(summary?.totals?.net_weight)}
          subtext={`Gross: ${formatWeight(summary?.totals?.gross_weight)}`}
          type="net"
          accent="pink"
        />
        <KpiCard
          label="Stone Weight"
          value={formatWeight(summary?.totals?.stone_weight)}
          subtext="Total deducted weight"
          type="stone"
          accent="rose"
        />
      </div>

      {/* 12-Month Charts Row */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Bar Chart: Monthly Purchase Value */}
        <div className="card min-w-0 overflow-hidden xl:col-span-7">
          <SectionHeader
            title="Month-wise Purchase Value (12 Months)"
            subtitle="All 12 months shown including zero-purchase months"
            badge={`12M Total: ${formatINR(twelveMonthTotal)}`}
            icon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M3 13h3v7H3v-7Zm5-4h3v11H8V9Zm5-4h3v15h-3V5Zm5 6h3v9h-3v-9Z" />
              </svg>
            }
          />
          <div className="px-4 pt-4 pb-3">
            <div className="h-[255px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlySeries} margin={{ top: 8, right: 12, left: 0, bottom: 0 }} barCategoryGap="24%">
                  <defs>
                    <linearGradient id="reportsPinkBar" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FF2E8B" />
                      <stop offset="100%" stopColor="#D60665" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F6E4ED" />
                  <XAxis
                    dataKey="shortLabel"
                    interval={0}
                    tick={{ fill: '#4B5563', fontSize: 11, fontWeight: 500 }}
                    axisLine={{ stroke: '#F2D3E2' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={54}
                    domain={[0, hasAmountData ? 'auto' : 10000]}
                    tickFormatter={formatCompactINR}
                    tick={{ fill: '#4B5563', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: '#FFF0F6' }}
                    content={<ChartTooltip mode="amount" />}
                  />
                  <Bar
                    dataKey="total_amount"
                    fill="url(#reportsPinkBar)"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={30}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Line Chart: Monthly Net Weight Trend */}
        <div className="card min-w-0 overflow-hidden xl:col-span-5">
          <SectionHeader
            title="Net Weight Trend (12 Months)"
            subtitle="Monthly gold weight purchased (grams)"
            badge={`12M Net: ${formatWeight(twelveMonthWeight)}`}
            icon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="22 7 13.5 15.5 8.5 10.5 2 17" />
                <polyline points="16 7 22 7 22 13" />
              </svg>
            }
          />
          <div className="px-4 pt-4 pb-3">
            <div className="h-[255px] w-full min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlySeries} margin={{ top: 8, right: 14, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#F6E4ED" />
                  <XAxis
                    dataKey="shortLabel"
                    interval={0}
                    tick={{ fill: '#4B5563', fontSize: 11, fontWeight: 500 }}
                    axisLine={{ stroke: '#F2D3E2' }}
                    tickLine={false}
                  />
                  <YAxis
                    width={48}
                    domain={[0, hasWeightData ? 'auto' : 10]}
                    tickFormatter={(v) => `${Number(v).toFixed(0)}g`}
                    tick={{ fill: '#4B5563', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip content={<ChartTooltip mode="weight" />} />
                  <Line
                    type="monotone"
                    dataKey="net_weight"
                    stroke="#E6096F"
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: '#FFFFFF', stroke: '#E6096F', strokeWidth: 2 }}
                    activeDot={{ r: 5.5, fill: '#E6096F', stroke: '#FFFFFF', strokeWidth: 2 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>

      {/* By Purity & Branch Comparison */}
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* By Purity Table */}
        <div className="card overflow-hidden xl:col-span-6">
          <SectionHeader
            title="By Purity"
            subtitle="Item count, weights and payout by gold purity"
            badge={`${purityRows.length} ${purityRows.length === 1 ? 'purity' : 'purities'}`}
            icon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2.25 4.5 5.625v5.625c0 5.01 3.2 9.67 7.5 11.25 4.3-1.58 7.5-6.24 7.5-11.25V5.625L12 2.25Z" />
              </svg>
            }
          />
          <div className="overflow-x-auto p-4">
            {purityRows.length === 0 ? (
              <EmptyState message="No purity records in this date range" />
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Purity</th>
                    <th className="!text-right">Items</th>
                    <th className="!text-right">Gross Wt</th>
                    <th className="!text-right">Stone Wt</th>
                    <th className="!text-right">Net Wt</th>
                    <th className="!text-right">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {purityRows.map((p) => (
                    <tr key={p.purity} className="hover:bg-[#FFF8FB]">
                      <td>
                        <span className="inline-flex items-center rounded-md bg-[#FDF0F6] px-2 py-0.5 text-[12px] font-semibold text-[#C8045D]">
                          {p.purity}
                        </span>
                      </td>
                      <td className="text-right tabular-nums text-[#374151]">{p.item_count}</td>
                      <td className="text-right tabular-nums text-[#374151]">{formatWeight(p.gross_weight)}</td>
                      <td className="text-right tabular-nums text-[#6B7280]">{formatWeight(p.stone_weight)}</td>
                      <td className="text-right font-medium tabular-nums text-[#1E222D]">{formatWeight(p.net_weight)}</td>
                      <td className="text-right font-semibold tabular-nums text-[#1E222D]">{formatINR(p.amount)}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-[#F2D3E2] bg-[#FFF8FB] font-bold text-[#1E222D]">
                    <td className="px-4 py-2.5 text-[13px]">Total</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{purityTotals.item_count}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatWeight(purityTotals.gross_weight)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatWeight(purityTotals.stone_weight)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{formatWeight(purityTotals.net_weight)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-[#C8045D]">{formatINR(purityTotals.amount)}</td>
                  </tr>
                </tfoot>
              </table>
            )}
          </div>
        </div>

        {/* Branch Comparison Table */}
        <div className="card overflow-hidden xl:col-span-6">
            <SectionHeader
              title="Branch Comparison"
              subtitle="Performance across all four branches"
              badge={`${branchComparison.length} branches`}
              icon={
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path d="M5.223 2.25c-.497 0-.974.198-1.325.55l-1.3 1.298A3.75 3.75 0 0 0 7.5 9.75c.627.47 1.406.75 2.25.75.844 0 1.624-.28 2.25-.75.626.47 1.406.75 2.25.75.844 0 1.623-.28 2.25-.75a3.75 3.75 0 0 0 4.902-5.652l-1.3-1.299a1.875 1.875 0 0 0-1.325-.549H5.223Z" />
                  <path fillRule="evenodd" d="M3 20.25v-8.755c1.42.674 3.08.673 4.5 0A5.234 5.234 0 0 0 9.75 12c.804 0 1.568-.182 2.25-.506a5.234 5.234 0 0 0 2.25.506c.804 0 1.567-.182 2.25-.506 1.42.674 3.08.675 4.5.001v8.755h.75a.75.75 0 0 1 0 1.5H2.25a.75.75 0 0 1 0-1.5H3Z" clipRule="evenodd" />
                </svg>
              }
            />
            <div className="overflow-x-auto p-4">
              {branchComparison.length === 0 ? (
                <EmptyState message="No branch comparison data available" />
              ) : (
                <table className="table-base">
                  <thead>
                    <tr>
                      <th>Branch</th>
                      <th className="!text-right">Bills</th>
                      <th className="!text-right">Net Weight</th>
                      <th className="!text-right">Amount</th>
                      <th className="!text-right">Share</th>
                    </tr>
                  </thead>
                  <tbody>
                    {branchComparison.map((b) => {
                      const amt = Number(b.total_amount || 0)
                      const sharePct =
                        branchTotals.total_amount > 0
                          ? Math.round((amt / branchTotals.total_amount) * 100)
                          : 0
                      return (
                        <tr key={b.branch_id} className="hover:bg-[#FFF8FB]">
                          <td className="font-medium text-[#1E222D]">{b.branch_name}</td>
                          <td className="text-right tabular-nums text-[#374151]">{b.bill_count}</td>
                          <td className="text-right tabular-nums text-[#374151]">{formatWeight(b.net_weight)}</td>
                          <td className="text-right font-semibold tabular-nums text-[#1E222D]">{formatINR(amt)}</td>
                          <td className="text-right">
                            <div className="inline-flex items-center justify-end gap-2">
                              <div className="h-1.5 w-14 overflow-hidden rounded-full bg-[#F7E5EE]">
                                <div
                                  className="h-full rounded-full bg-[#E6096F]"
                                  style={{ width: `${sharePct}%` }}
                                />
                              </div>
                              <span className="w-9 text-right text-[12px] font-medium tabular-nums text-[#6B7280]">
                                {sharePct}%
                              </span>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-[#F2D3E2] bg-[#FFF8FB] font-bold text-[#1E222D]">
                      <td className="px-4 py-2.5 text-[13px]">All Branches</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{branchTotals.bill_count}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{formatWeight(branchTotals.net_weight)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums text-[#C8045D]">{formatINR(branchTotals.total_amount)}</td>
                      <td className="px-4 py-2.5 text-right text-[12px] tabular-nums text-[#6B7280]">
                        {branchTotals.total_amount > 0 ? '100%' : '0%'}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              )}
            </div>
          </div>
      </div>

      {/* Cancelled Bills & Edited Final Amounts */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="card overflow-hidden">
          <SectionHeader
            title="Cancelled Bills"
            subtitle="Bills voided within the selected period"
            badge={`${cancelledList.length} ${cancelledList.length === 1 ? 'bill' : 'bills'}`}
            icon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="15" y1="9" x2="9" y2="15" />
                <line x1="9" y1="9" x2="15" y2="15" />
              </svg>
            }
          />
          <div className="overflow-x-auto p-4">
            {cancelledList.length === 0 ? (
              <EmptyState message="No cancelled bills in this date range" />
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Bill No</th>
                    <th>Date</th>
                    <th className="!text-right">Amount</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {cancelledList.map((c) => (
                    <tr key={c.id} className="hover:bg-[#FFF8FB]">
                      <td className="font-mono text-xs font-semibold text-brand-magenta">{c.bill_no}</td>
                      <td className="whitespace-nowrap text-[#374151]">{formatDate(c.bill_date)}</td>
                      <td className="text-right font-medium tabular-nums text-[#1E222D]">{formatINR(c.final_amount)}</td>
                      <td className="text-[#4B5563]">{c.cancel_reason || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="card overflow-hidden">
          <SectionHeader
            title="Edited Final Amounts"
            subtitle="Bills where final payout was manually adjusted"
            badge={`${editedList.length} ${editedList.length === 1 ? 'bill' : 'bills'}`}
            icon={
              <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
              </svg>
            }
          />
          <div className="overflow-x-auto p-4">
            {editedList.length === 0 ? (
              <EmptyState message="No edited final amounts in this date range" />
            ) : (
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Bill No</th>
                    <th className="!text-right">Calculated</th>
                    <th className="!text-right">Final</th>
                    <th>By</th>
                  </tr>
                </thead>
                <tbody>
                  {editedList.map((e) => (
                    <tr key={e.id} className="hover:bg-[#FFF8FB]">
                      <td className="font-mono text-xs font-semibold text-brand-magenta">{e.bill_no}</td>
                      <td className="text-right tabular-nums text-[#6B7280]">{formatINR(e.calculated_total)}</td>
                      <td className="text-right font-semibold tabular-nums text-[#1E222D]">{formatINR(e.final_amount)}</td>
                      <td className="text-[#374151]">{e.edited_by || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      <div className="card overflow-hidden">
        <SectionHeader
          title="Customer-wise Bills"
          subtitle="Search bills by customer name, 10-digit mobile, or AQG number"
          badge={custTotals ? `${custTotals.count} bills · ${formatINR(custTotals.total_amount)}` : undefined}
        />
        <div className="space-y-4 p-4">
          <form onSubmit={searchCustomerBills} className="flex flex-wrap items-center gap-2">
            <input
              className="input max-w-sm"
              placeholder="Enter customer name, mobile, or AQG no…"
              value={custQuery}
              onChange={(e) => setCustQuery(e.target.value)}
            />
            <button type="submit" className="btn-primary" disabled={custLoading}>
              {custLoading ? 'Searching…' : 'Search Customer Bills'}
            </button>
          </form>

          {custBills.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="table-base">
                <thead>
                  <tr>
                    <th>Bill No</th>
                    <th>Date</th>
                    <th>Customer</th>
                    <th>Mobile</th>
                    <th className="!text-right">Net Wt (g)</th>
                    <th className="!text-right">Amount</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {custBills.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FFF8FB]">
                      <td className="font-mono text-xs font-semibold text-brand-magenta">{b.bill_no}</td>
                      <td className="whitespace-nowrap">{formatDate(b.bill_date)}</td>
                      <td>{b.customer_name} <span className="font-mono text-xs text-gray-400">({b.aqg_no})</span></td>
                      <td>{b.customer_mobile}</td>
                      <td className="text-right tabular-nums">{Number(b.total_net_weight || 0).toFixed(3)}</td>
                      <td className="text-right font-semibold tabular-nums">{formatINR(b.final_amount)}</td>
                      <td><a href={`/bills/${b.id}`} className="text-brand-magenta hover:underline">View</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState message={custTotals ? 'No bills found for this customer in the selected range' : 'Enter a customer name or mobile and click Search Customer Bills'} />
          )}
        </div>
      </div>
    </div>
  )
}
