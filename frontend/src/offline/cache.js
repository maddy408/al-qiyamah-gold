import dayjs from 'dayjs'
import { getDb, getMeta } from './db'

export async function getOfflineSyncedAt() {
  return getMeta('synced_at')
}

export async function getOfflineSettings() {
  return (await getMeta('settings')) || {}
}

function filterBills(bills, { branchId, from, to, activeOnly = true } = {}) {
  return bills.filter((b) => {
    if (activeOnly && b.status !== 'active') return false
    if (branchId && Number(b.branch_id) !== Number(branchId)) return false
    const d = (b.bill_date || '').slice(0, 10)
    if (from && d < from) return false
    if (to && d > to) return false
    return true
  })
}

function aggregateByPurity(bills) {
  const map = new Map()
  for (const b of bills) {
    for (const it of b.items || []) {
      const p = it.purity || '22K'
      const cur = map.get(p) || {
        purity: p,
        item_count: 0,
        gross_weight: 0,
        stone_weight: 0,
        net_weight: 0,
        amount: 0,
      }
      cur.item_count += 1
      cur.gross_weight += Number(it.gross_weight || 0)
      cur.stone_weight += Number(it.stone_weight || 0)
      cur.net_weight += Number(it.net_weight || 0)
      cur.amount += Number(it.amount || 0)
      map.set(p, cur)
    }
  }
  return Array.from(map.values())
}

function sumBills(bills) {
  return bills.reduce(
    (acc, b) => {
      acc.bill_count += 1
      acc.total_amount += Number(b.final_amount || 0)
      acc.gross_weight += Number(b.total_gross_weight || 0)
      acc.stone_weight += Number(b.total_stone_weight || 0)
      acc.net_weight += Number(b.total_net_weight || 0)
      return acc
    },
    { bill_count: 0, total_amount: 0, gross_weight: 0, stone_weight: 0, net_weight: 0 }
  )
}

export async function getOfflineBranchDashboard({ branchId, months = 6 } = {}) {
  const db = await getDb()
  const allBills = await db.getAll('bills')
  const from = dayjs().startOf('month').format('YYYY-MM-DD')
  const to = dayjs().format('YYYY-MM-DD')
  const monthBills = filterBills(allBills, { branchId, from, to })

  const monthlyMap = new Map()
  const minMonth = dayjs().subtract(months - 1, 'month').format('YYYY-MM')
  for (const b of filterBills(allBills, { branchId })) {
    const m = (b.bill_date || '').slice(0, 7)
    if (m >= minMonth) {
      monthlyMap.set(m, (monthlyMap.get(m) || 0) + Number(b.final_amount || 0))
    }
  }
  const monthlyRows = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, total_amount]) => ({ month, total_amount }))

  return {
    summary: { totals: sumBills(monthBills), by_purity: aggregateByPurity(monthBills) },
    monthly: monthlyRows,
    synced_at: await getMeta('synced_at'),
  }
}

export async function getOfflineHeadOfficeDashboard({ branchId, from, to, months = 6 } = {}) {
  const db = await getDb()
  const [allBills, allBranches, allCustomers] = await Promise.all([
    db.getAll('bills'),
    db.getAll('branches'),
    db.getAll('customers'),
  ])

  const periodBills = filterBills(allBills, { branchId, from, to })
  const todayStr = dayjs().format('YYYY-MM-DD')
  const todayBills = filterBills(allBills, { branchId, from: todayStr, to: todayStr })
  const period_totals = {
    ...sumBills(periodBills),
    customer_count: branchId
      ? allCustomers.filter((c) => Number(c.home_branch_id) === Number(branchId)).length
      : allCustomers.length,
  }
  const today_totals = sumBills(todayBills)

  const branch_performance = allBranches.map((br) => {
    const brBills = filterBills(allBills, { branchId: br.id, from, to })
    return {
      branch_id: br.id,
      branch_code: br.code,
      branch_name: br.name,
      is_main: br.is_main,
      ...sumBills(brBills),
      customer_count: allCustomers.filter((c) => Number(c.home_branch_id) === Number(br.id)).length,
    }
  })

  const minMonth = dayjs().subtract(months - 1, 'month').format('YYYY-MM')
  const mbMap = new Map()
  for (const b of filterBills(allBills, { branchId })) {
    const m = (b.bill_date || '').slice(0, 7)
    if (m < minMonth) continue
    const key = `${m}|${b.branch_id}`
    const cur = mbMap.get(key) || { month: m, branch_id: b.branch_id, total_amount: 0 }
    cur.total_amount += Number(b.final_amount || 0)
    mbMap.set(key, cur)
  }

  const recent_bills = filterBills(allBills, { branchId })
    .sort((a, b) => (b.bill_date || '').localeCompare(a.bill_date || '') || Number(b.id) - Number(a.id))
    .slice(0, 8)

  return {
    period_totals,
    today_totals,
    branch_performance,
    monthly_by_branch: Array.from(mbMap.values()),
    by_purity: aggregateByPurity(periodBills),
    recent_bills,
    insights: {},
    synced_at: await getMeta('synced_at'),
  }
}

export async function getOfflineReports({ branchId, from, to } = {}) {
  const db = await getDb()
  const [allBills, allBranches] = await Promise.all([db.getAll('bills'), db.getAll('branches')])

  const activePeriod = filterBills(allBills, { branchId, from, to, activeOnly: true })
  const allPeriod = filterBills(allBills, { branchId, from, to, activeOnly: false })

  const summary = {
    totals: sumBills(activePeriod),
    by_purity: aggregateByPurity(activePeriod),
  }

  const minMonth = dayjs().subtract(11, 'month').format('YYYY-MM')
  const monthMap = new Map()
  for (const b of filterBills(allBills, { branchId, activeOnly: true })) {
    const m = (b.bill_date || '').slice(0, 7)
    if (m < minMonth) continue
    const cur = monthMap.get(m) || { month: m, bill_count: 0, total_amount: 0, net_weight: 0 }
    cur.bill_count += 1
    cur.total_amount += Number(b.final_amount || 0)
    cur.net_weight += Number(b.total_net_weight || 0)
    monthMap.set(m, cur)
  }

  const branchComparison = allBranches.map((br) => ({
    branch_id: br.id,
    branch_name: br.name,
    ...sumBills(filterBills(allBills, { branchId: br.id, from, to, activeOnly: true })),
  }))

  const cancelled = allPeriod.filter((b) => b.status === 'cancelled')
  const edited = allPeriod.filter((b) => Boolean(b.amount_edited))

  return {
    summary,
    monthly: Array.from(monthMap.values()),
    branchComparison,
    cancelledEdited: { cancelled, edited },
    synced_at: await getMeta('synced_at'),
  }
}
