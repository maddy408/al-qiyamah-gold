import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { getDb } from '../../offline/db'
import { formatINR, formatDate } from '../../utils/format'

export default function CustomerDetail() {
  const { id } = useParams()
  const [customer, setCustomer] = useState(null)
  const [bills, setBills] = useState([])
  const [offline, setOffline] = useState(false)
  const [notFound, setNotFound] = useState(false)

  useEffect(() => {
    let active = true
    async function loadOffline() {
      const db = await getDb()
      const cachedCust = await db.get('customers', Number(id))
      if (!active) return
      if (!cachedCust) {
        setNotFound(true)
        return
      }
      setOffline(true)
      setCustomer(cachedCust)
      const [cachedBills, outbox] = await Promise.all([db.getAll('bills'), db.getAll('outbox')])
      const custBills = cachedBills.filter((b) => Number(b.customer_id) === Number(id))
      const pendingBills = outbox
        .filter((o) => (!o.kind || o.kind === 'bill') && Number(o.customer_id) === Number(id))
        .map((o) => ({
          id: `pending-${o.uuid}`,
          bill_no: 'PENDING SYNC',
          bill_date: o.bill_date,
          final_amount: o.final_amount,
          status: 'pending',
        }))
      if (active) setBills([...pendingBills, ...custBills])
    }

    if (Number(id) < 0) {
      loadOffline()
      return () => {
        active = false
      }
    }

    api
      .get(`/customers/${id}`)
      .then(async (res) => {
        if (!active) return
        setCustomer(res.customer)
        setOffline(false)
        try {
          const db = await getDb()
          await db.put('customers', res.customer)
        } catch {
          /* ignore cache write failure */
        }
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          await loadOffline()
        }
      })

    api
      .get(`/customers/${id}/history`)
      .then((res) => {
        if (active) setBills(res.bills)
      })
      .catch(() => {})

    return () => {
      active = false
    }
  }, [id])

  if (notFound) return <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Customer not found in offline cache.</div>
  if (!customer) return <div className="text-gray-400">Loading…</div>

  const row = (label, value) => (
    <div>
      <div className="text-xs text-gray-400">{label}</div>
      <div className="text-sm text-gray-800">{value || '—'}</div>
    </div>
  )

  return (
    <div className="space-y-6">
      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached customer profile and purchase history.
        </div>
      )}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold">{customer.name}</h1>
          <div className="font-mono text-xs text-gray-400">{customer.aqg_no}</div>
        </div>
        <div className="flex gap-2">
          <Link to={`/customers/${id}/edit`} className="btn-outline">Edit</Link>
          <Link to={`/bills/new?customer_id=${id}`} className="btn-primary">+ New Bill</Link>
        </div>
      </div>

      <div className="card grid grid-cols-2 gap-4 p-6 sm:grid-cols-3">
        {row('Mobile', customer.mobile)}
        {row('Occupation', customer.occupation)}
        {row('Date of Birth', customer.dob && formatDate(customer.dob))}
        {row('Email', customer.email)}
        {row('ID Proof', customer.id_proof_type && `${customer.id_proof_type}: ${customer.id_proof_number}`)}
        {row('Address Proof', customer.address_proof_type && `${customer.address_proof_type}: ${customer.address_proof_number}`)}
        <div className="col-span-2 sm:col-span-3">{row('Address', customer.address)}</div>
      </div>

      <div className="card overflow-x-auto">
        <div className="border-b px-4 py-3 text-sm font-semibold text-brand-magenta">Purchase History</div>
        <table className="table-base">
          <thead><tr><th>Bill No</th><th>Date</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {bills.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-gray-400">No bills yet</td></tr>
            ) : bills.map((b) => (
              <tr key={b.id}>
                <td className="font-mono text-xs font-semibold text-brand-magenta">{b.bill_no}</td>
                <td>{formatDate(b.bill_date)}</td>
                <td>{formatINR(b.final_amount)}</td>
                <td>
                  <span className={`rounded px-2 py-0.5 text-xs ${b.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>
                    {b.status}
                  </span>
                </td>
                <td><Link to={`/bills/${b.id}`} className="text-brand-magenta hover:underline">View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
