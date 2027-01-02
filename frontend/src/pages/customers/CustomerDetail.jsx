import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import BillPhotoImg from '../../components/BillPhotoImg'
import { getDb } from '../../offline/db'
import { formatINR, formatDate } from '../../utils/format'

export default function CustomerDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [customer, setCustomer] = useState(null)
  const [bills, setBills] = useState([])
  const [photos, setPhotos] = useState([])
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoMsg, setPhotoMsg] = useState('')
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
        setPhotos(res.photos || [])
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

  const handlePhotoUpload = async (type, file) => {
    if (!file) return
    setUploadingPhoto(true)
    setPhotoMsg('')
    try {
      const fd = new FormData()
      fd.append(type === 'customer' ? 'customer_photo' : 'jewellery_photo', file)
      await api.postForm(`/customers/${id}/photos`, fd)
      const res = await api.get(`/customers/${id}`)
      setCustomer(res.customer)
      setPhotos(res.photos || [])
      setPhotoMsg('Photo uploaded successfully.')
    } catch (err) {
      setPhotoMsg(err.message || 'Failed to upload photo')
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleDelete = async () => {
    if (!window.confirm(`Delete customer "${customer.name}" (${customer.aqg_no})?`)) return
    try {
      await api.delete(`/customers/${id}`)
      navigate('/customers')
    } catch (err) {
      alert(err.message || 'Could not delete customer')
    }
  }

  const customerPhotos = photos.filter((p) => p.photo_type === 'customer')
  const jewelleryPhotos = photos.filter((p) => p.photo_type === 'jewellery')
  const lastBill = bills[0] || null

  return (
    <div className="space-y-6">
      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached customer profile and purchase history.
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-semibold">{customer.name}</h1>
          <div className="font-mono text-xs text-gray-400">{customer.aqg_no}</div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to={`/customers/${id}/edit`} className="btn-outline">Edit</Link>
          {!offline && (
            <button type="button" onClick={handleDelete} className="btn-outline text-red-600 border-red-200 hover:bg-red-50">
              Delete
            </button>
          )}
          <Link to={`/bills/new?customer_id=${id}`} className="btn-primary">+ New Bill</Link>
        </div>
      </div>

      <div className="card grid grid-cols-2 gap-4 p-4 wrap-anywhere sm:grid-cols-3 sm:p-6">
        {row('Mobile', customer.mobile)}
        {row('Occupation', customer.occupation)}
        {row('Date of Birth', customer.dob && formatDate(customer.dob))}
        {row('Email', customer.email)}
        {row('ID Proof', customer.id_proof_type && `${customer.id_proof_type}: ${customer.id_proof_number}`)}
        {row('Address Proof', customer.address_proof_type && `${customer.address_proof_type}: ${customer.address_proof_number}`)}
        <div className="col-span-2 sm:col-span-3">{row('Address', customer.address)}</div>
      </div>

      {lastBill && (
        <div className="card flex flex-wrap items-center justify-between gap-4 border-l-4 border-brand-magenta p-4">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-brand-magenta">Last Billing</div>
            <div className="mt-1 text-sm font-medium text-gray-800">
              {lastBill.bill_no} — {formatDate(lastBill.bill_date)} — <span className="font-semibold">{formatINR(lastBill.final_amount)}</span>
            </div>
          </div>
          {!String(lastBill.id).startsWith('pending-') && (
            <Link to={`/bills/${lastBill.id}`} className="btn-outline text-xs">View Last Bill</Link>
          )}
        </div>
      )}

      <div className="card p-4 space-y-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-semibold text-brand-magenta">Customer &amp; Jewellery Photos</div>
          {!offline && (
            <div className="flex flex-wrap gap-2">
              <label className="btn-outline cursor-pointer text-xs">
                {uploadingPhoto ? 'Uploading…' : '+ Add Customer Photo'}
                <input type="file" accept="image/*" className="hidden" disabled={uploadingPhoto} onChange={(e) => handlePhotoUpload('customer', e.target.files?.[0])} />
              </label>
              <label className="btn-outline cursor-pointer text-xs">
                {uploadingPhoto ? 'Uploading…' : '+ Add Jewellery Photo'}
                <input type="file" accept="image/*" className="hidden" disabled={uploadingPhoto} onChange={(e) => handlePhotoUpload('jewellery', e.target.files?.[0])} />
              </label>
            </div>
          )}
        </div>
        {photoMsg && <div className="text-xs text-brand-magenta">{photoMsg}</div>}
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          <div>
            <div className="mb-2 text-xs font-medium text-gray-500">Customer Photos ({customerPhotos.length})</div>
            {customerPhotos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {customerPhotos.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-lg border bg-gray-50">
                    <BillPhotoImg path={p.photo_path} alt="Customer" className="h-24 w-full object-cover" />
                  </div>
                ))}
              </div>
            ) : customer.customer_photo_path ? (
              <BillPhotoImg path={customer.customer_photo_path} alt="Customer" className="h-24 w-24 rounded-lg border object-cover" />
            ) : (
              <div className="text-xs text-gray-400">No customer photos yet.</div>
            )}
          </div>
          <div>
            <div className="mb-2 text-xs font-medium text-gray-500">Jewellery Photos ({jewelleryPhotos.length})</div>
            {jewelleryPhotos.length > 0 ? (
              <div className="grid grid-cols-3 gap-2">
                {jewelleryPhotos.map((p) => (
                  <div key={p.id} className="overflow-hidden rounded-lg border bg-gray-50">
                    <BillPhotoImg path={p.photo_path} alt="Jewellery" className="h-24 w-full object-cover" />
                  </div>
                ))}
              </div>
            ) : customer.jewellery_photo_path ? (
              <BillPhotoImg path={customer.jewellery_photo_path} alt="Jewellery" className="h-24 w-24 rounded-lg border object-cover" />
            ) : (
              <div className="text-xs text-gray-400">No jewellery photos yet.</div>
            )}
          </div>
          {customer.photo_path && (
            <div className="md:col-span-2">
              <div className="mb-2 text-xs font-medium text-gray-500">ID Proof / Scan</div>
              <BillPhotoImg path={customer.photo_path} alt="ID Proof" className="h-32 w-auto rounded-lg border object-contain" />
            </div>
          )}
        </div>
      </div>

      <div className="card overflow-x-auto">
        <div className="border-b px-4 py-3 text-sm font-semibold text-brand-magenta">Purchase History</div>
        <table className="table-base table-cards">
          <thead><tr><th>Bill No</th><th>Date</th><th>Amount</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {bills.length === 0 ? (
              <tr><td colSpan={5} className="py-6 text-center text-gray-400">No bills yet</td></tr>
            ) : bills.map((b) => (
              <tr key={b.id}>
                <td data-label="Bill No" className="font-mono text-xs font-semibold text-brand-magenta">{b.bill_no}</td>
                <td data-label="Date">{formatDate(b.bill_date)}</td>
                <td data-label="Amount">{formatINR(b.final_amount)}</td>
                <td data-label="Status">
                  <span className={`rounded px-2 py-0.5 text-xs ${b.status === 'cancelled' ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-700'}`}>
                    {b.status}
                  </span>
                </td>
                <td className="card-actions"><Link to={`/bills/${b.id}`} className="text-brand-magenta hover:underline">View</Link></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
