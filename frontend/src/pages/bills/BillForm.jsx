import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { useSettings, csvList } from '../../hooks/useSettings'
import { lookupCustomerByMobile } from '../../api/customers'
import { createBill } from '../../api/bills'
import { api, ApiError } from '../../api/client'
import { getDb } from '../../offline/db'
import { queueOfflineCustomerCreate } from '../../offline/sync'
import { formatINR, formatWeight } from '../../utils/format'
import CustomerSelect from '../../components/CustomerSelect'
import PhotoUploadCard from '../../components/PhotoUploadCard'

const PURITIES = ['24K', '22K', '20K', '18K']

const EMPTY_CUSTOMER = {
  name: '',
  mobile: '',
  occupation: '',
  dob: '',
  address: '',
  email: '',
  id_proof_type: '',
  id_proof_number: '',
  address_proof_type: '',
  address_proof_number: '',
}

function newItem() {
  return {
    description: '',
    purity: '22K',
    hallmark: false,
    gross_weight: '',
    stone_weight: '',
    rate_per_gram: '',
    amount: '',
    amountOverridden: false,
  }
}

function round(n, d) {
  const f = 10 ** d
  return Math.round((Number(n) || 0) * f) / f
}

function SectionHeader({ title, subtitle }) {
  return (
    <div className="flex items-center justify-between border-b border-[#F7E5EE] bg-[#FFF8FB] px-4 py-2">
      <div className="flex items-center gap-2">
        <span className="h-4 w-1 rounded-full bg-gradient-to-b from-[#FF2A87] to-[#C8045D]" />
        <h2 className="text-[13.5px] font-bold text-brand-magenta">{title}</h2>
      </div>
      {subtitle && <span className="text-xs text-[#6B7280]">{subtitle}</span>}
    </div>
  )
}

export default function BillForm() {
  const { id: editBillId } = useParams()
  const isEdit = Boolean(editBillId)
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, isAdmin } = useAuth()
  const { branches } = useBranchFilter()
  const { settings } = useSettings()

  const [branchId, setBranchId] = useState(user?.branch_id || '')
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10))
  const [customerId, setCustomerId] = useState(params.get('customer_id') ? Number(params.get('customer_id')) : null)
  const [customer, setCustomer] = useState(EMPTY_CUSTOMER)
  const [lookupStatus, setLookupStatus] = useState('') // '', 'checking', 'found', 'new'
  const [showAddForm, setShowAddForm] = useState(false)
  const [newCustomer, setNewCustomer] = useState(EMPTY_CUSTOMER)
  const [newCustomerPhoto, setNewCustomerPhoto] = useState(null)
  const [newNominee, setNewNominee] = useState({ name: '', relation: '', phone: '', address: '' })
  const [newCustomerError, setNewCustomerError] = useState('')
  const [savingCustomer, setSavingCustomer] = useState(false)
  const [selectRefreshKey, setSelectRefreshKey] = useState(0)

  const [nominee, setNominee] = useState({ name: '', relation: '', phone: '', address: '' })
  const [items, setItems] = useState([newItem()])
  const [photo, setPhoto] = useState(null)
  const [customerPhoto, setCustomerPhoto] = useState(null)
  const [jewelleryPhoto, setJewelleryPhoto] = useState(null)
  const [finalAmountOverride, setFinalAmountOverride] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedResult, setSavedResult] = useState(null)

  useEffect(() => {
    if (isEdit) return
    try {
      const raw = localStorage.getItem('aqg_bill_draft')
      if (!raw) return
      const d = JSON.parse(raw)
      if (d.billDate) setBillDate(d.billDate)
      if (d.customerId) setCustomerId(d.customerId)
      if (d.customer) setCustomer(d.customer)
      if (d.nominee) setNominee(d.nominee)
      if (Array.isArray(d.items) && d.items.length > 0) setItems(d.items)
      if (d.finalAmountOverride !== undefined) setFinalAmountOverride(d.finalAmountOverride)
    } catch {
      /* ignore */
    }
  }, [isEdit])

  useEffect(() => {
    if (isEdit) return
    try {
      localStorage.setItem(
        'aqg_bill_draft',
        JSON.stringify({ billDate, customerId, customer, nominee, items, finalAmountOverride })
      )
    } catch {
      /* ignore */
    }
  }, [isEdit, billDate, customerId, customer, nominee, items, finalAmountOverride])

  const handleClearForm = () => {
    localStorage.removeItem('aqg_bill_draft')
    setBillDate(new Date().toISOString().slice(0, 10))
    setCustomerId(null)
    setCustomer(EMPTY_CUSTOMER)
    setNominee({ name: '', relation: '', phone: '', address: '' })
    setItems([newItem()])
    setFinalAmountOverride('')
    setCustomerPhoto(null)
    setJewelleryPhoto(null)
    setPhoto(null)
    setError('')
  }

  useEffect(() => {
    if (!isEdit) return
    api
      .get(`/bills/${editBillId}`)
      .then((res) => {
        const b = res.bill || {}
        setBranchId(b.branch_id || '')
        setBillDate((b.bill_date || '').slice(0, 10) || new Date().toISOString().slice(0, 10))
        setCustomerId(b.customer_id || null)
        setCustomer({
          name: b.customer_name || '',
          occupation: b.customer_occupation || '',
          dob: b.customer_dob || '',
          address: b.customer_address || '',
          mobile: b.customer_mobile || '',
          email: b.customer_email || '',
          id_proof_type: b.id_proof_type || '',
          id_proof_number: b.id_proof_number || '',
          address_proof_type: b.address_proof_type || '',
          address_proof_number: b.address_proof_number || '',
        })
        setNominee({
          name: b.nominee_name || '',
          relation: b.nominee_relation || '',
          phone: b.nominee_phone || '',
          address: b.nominee_address || '',
        })
        if (Array.isArray(b.items) && b.items.length > 0) {
          setItems(
            b.items.map((it) => {
              // Keep an item amount that was typed by hand when the bill was made.
              const auto = round(round(Number(it.gross_weight) - Number(it.stone_weight), 3) * Number(it.rate_per_gram), 2)
              const typed = it.amount != null && Math.abs(Number(it.amount) - auto) > 0.004
              return {
              description: it.description || '',
              purity: it.purity || '22K',
              hallmark: Boolean(Number(it.hallmark)),
              gross_weight: String(it.gross_weight ?? ''),
              stone_weight: String(it.stone_weight ?? '0'),
              rate_per_gram: String(it.rate_per_gram ?? ''),
              amount: typed ? String(it.amount) : '',
              amountOverridden: typed,
              }
            })
          )
        }
        // The final amount follows the items unless someone typed a different amount.
        const typedFinal = b.final_amount != null && Math.abs(Number(b.final_amount) - Number(b.calculated_total)) > 0.004
        setFinalAmountOverride(typedFinal ? String(b.final_amount) : '')
      })
      .catch((err) => setError(err.message || 'Could not load bill for editing'))
  }, [isEdit, editBillId])

  function populateCustomer(c) {
    setCustomerId(c.id)
    setCustomer({
      ...EMPTY_CUSTOMER,
      ...c,
      dob: c.dob || '',
      occupation: c.occupation || '',
      address: c.address || '',
      email: c.email || '',
      id_proof_type: c.id_proof_type || '',
      id_proof_number: c.id_proof_number || '',
      address_proof_type: c.address_proof_type || '',
      address_proof_number: c.address_proof_number || '',
    })
    setLookupStatus('found')
  }

  // Preload an existing customer if navigated here with ?customer_id=
  useEffect(() => {
    if (!customerId) return
    api
      .get(`/customers/${customerId}`)
      .then((res) => {
        if (res.customer) populateCustomer(res.customer)
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          const db = await getDb()
          const cached = await db.get('customers', Number(customerId))
          if (cached) populateCustomer(cached)
        }
      })
  }, [customerId])

  // Debounced mobile -> customer lookup in the new-customer form (works offline too, via IndexedDB cache)
  useEffect(() => {
    if (!showAddForm) {
      setLookupStatus('')
      return
    }
    const mobile = newCustomer.mobile
    if (!/^[0-9]{10}$/.test(mobile)) {
      setLookupStatus('')
      return
    }
    setLookupStatus('checking')
    const t = setTimeout(async () => {
      const found = await lookupCustomerByMobile(mobile)
      if (found) {
        setLookupStatus('found')
      } else {
        setLookupStatus('new')
      }
    }, 400)
    return () => clearTimeout(t)
  }, [showAddForm, newCustomer.mobile])

  function setNewCustomerField(field, value) {
    setNewCustomer((c) => ({ ...c, [field]: value }))
  }

  async function handleSelectCustomer(selected) {
    setShowAddForm(false)
    setNewCustomerError('')
    populateCustomer(selected)
    try {
      const res = await api.get(`/customers/${selected.id}`)
      if (res.customer) populateCustomer(res.customer)
    } catch {
      // keep list-row values if offline
    }
  }

  function handleClearCustomer() {
    setCustomerId(null)
    setCustomer(EMPTY_CUSTOMER)
    setLookupStatus('')
  }

  function handleOpenAddCustomer() {
    setNewCustomer(EMPTY_CUSTOMER)
    setNewCustomerPhoto(null)
    setNewNominee({ name: '', relation: '', phone: '', address: '' })
    setNewCustomerError('')
    setLookupStatus('')
    setShowAddForm(true)
  }

  function handleCancelAddCustomer() {
    setShowAddForm(false)
    setNewCustomer(EMPTY_CUSTOMER)
    setNewCustomerPhoto(null)
    setNewNominee({ name: '', relation: '', phone: '', address: '' })
    setNewCustomerError('')
    setLookupStatus('')
  }

  async function handleSaveNewCustomer() {
    setNewCustomerError('')
    if (!newCustomer.name.trim()) return setNewCustomerError('Customer name is required')
    if (!/^[0-9]{10}$/.test(newCustomer.mobile)) return setNewCustomerError('Mobile number must be 10 digits')

    setSavingCustomer(true)
    try {
      const existing = await lookupCustomerByMobile(newCustomer.mobile)
      if (existing) {
        setNewCustomerError(`A customer with mobile ${newCustomer.mobile} already exists (${existing.aqg_no} — ${existing.name}). Please select them from the dropdown.`)
        setSavingCustomer(false)
        return
      }
      let created
      try {
        const fd = new FormData()
        Object.entries(newCustomer).forEach(([k, v]) => fd.append(k, v ?? ''))
        if (newCustomerPhoto) fd.append('photo', newCustomerPhoto)
        const res = await api.postForm('/customers', fd)
        created = { ...newCustomer, id: res.id, aqg_no: res.aqg_no }
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          const queued = await queueOfflineCustomerCreate(newCustomer)
          created = queued.customer
        } else {
          throw err
        }
      }
      setNominee(newNominee)
      setPhoto(newCustomerPhoto)
      setSelectRefreshKey((k) => k + 1)
      populateCustomer(created)
      setShowAddForm(false)
    } catch (err) {
      setNewCustomerError(err.message || 'Failed to save customer')
    } finally {
      setSavingCustomer(false)
    }
  }

  function updateItem(idx, field, value) {
    setItems((rows) => rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)))
  }
  function updateItemAmount(idx, value) {
    setItems((rows) =>
      rows.map((r, i) => (i === idx ? { ...r, amount: value, amountOverridden: true } : r))
    )
  }
  function resetItemAmount(idx) {
    setItems((rows) =>
      rows.map((r, i) => (i === idx ? { ...r, amount: '', amountOverridden: false } : r))
    )
  }
  function addItem() {
    setItems((rows) => [...rows, newItem()])
  }
  function removeItem(idx) {
    setItems((rows) => (rows.length > 1 ? rows.filter((_, i) => i !== idx) : rows))
  }

  const computedItems = useMemo(
    () =>
      items.map((r) => {
        const gross = Number(r.gross_weight) || 0
        const stone = Number(r.stone_weight) || 0
        const rate = Number(r.rate_per_gram) || 0
        const net = r.net_weight !== undefined && r.net_weight !== '' ? (Number(r.net_weight) || 0) : Math.max(0, round(gross - stone, 3))
        const trimmed = String(r.amount ?? '').trim()
        const parsed = trimmed === '' ? 0 : Number(trimmed)
        const amountInvalid = trimmed !== '' && (!Number.isFinite(parsed) || parsed < 0)
        const amount = amountInvalid ? 0 : round(parsed, 2)
        const displayAmount = r.amount ?? ''

        return {
          ...r,
          gross,
          stone,
          net,
          rate,
          autoAmount: amount,
          amount,
          displayAmount,
          amountInvalid,
          stoneExceedsGross: stone > gross,
        }
      }),
    [items]
  )

  const totals = useMemo(
    () =>
      computedItems.reduce(
        (acc, r) => ({
          gross: round(acc.gross + r.gross, 3),
          stone: round(acc.stone + r.stone, 3),
          net: round(acc.net + r.net, 3),
          calculated: round(acc.calculated + r.amount, 2),
        }),
        { gross: 0, stone: 0, net: 0, calculated: 0 }
      ),
    [computedItems]
  )

  const finalAmount = finalAmountOverride !== '' ? Number(finalAmountOverride) : totals.calculated
  const finalAmountInvalid = !Number.isFinite(finalAmount) || finalAmount < 0
  const amountDiffers = !finalAmountInvalid && Math.abs(finalAmount - totals.calculated) > 0.004

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!branchId) return setError('Select a branch')
    if (!/^[0-9]{10}$/.test(customer.mobile)) return setError('Customer mobile must be 10 digits')
    if (computedItems.some((r) => r.stoneExceedsGross)) return setError('Stone weight cannot exceed gross weight on an item row')
    if (computedItems.some((r) => r.gross <= 0 || r.rate <= 0)) return setError('Every item needs a gross weight and a rate per gram')
    if (computedItems.some((r) => r.amountInvalid)) return setError('Every item must have a valid non-negative amount')
    if (finalAmountInvalid) return setError('Final amount must be a valid non-negative number')

    setSaving(true)
    try {
      const payload = {
        branch_id: Number(branchId),
        branch_name: branches.find((b) => Number(b.id) === Number(branchId))?.name || '',
        bill_date: billDate,
        customer_id: customerId || undefined,
        customer_name: customer.name || '',
        customer_mobile: customer.mobile || '',
        customer: customerId ? undefined : customer,
        id_proof_type: customer.id_proof_type,
        id_proof_number: customer.id_proof_number,
        address_proof_type: customer.address_proof_type,
        address_proof_number: customer.address_proof_number,
        nominee_name: nominee.name,
        nominee_relation: nominee.relation,
        nominee_phone: nominee.phone,
        nominee_address: nominee.address,
        items: computedItems.map(({ description, purity, hallmark, gross_weight, stone_weight, rate_per_gram, amount }) => ({
          description, purity, hallmark, gross_weight, stone_weight: stone_weight || 0, rate_per_gram, amount,
        })),
        final_amount: round(finalAmount, 2),
      }
      if (isEdit) {
        await api.put(`/bills/${editBillId}`, {
          ...payload,
          customer_occupation: customer.occupation,
          customer_dob: customer.dob,
          customer_address: customer.address,
          customer_email: customer.email,
        })
        if (customerPhoto?.file || jewelleryPhoto?.file) {
          const pfd = new FormData()
          if (customerPhoto?.file) pfd.append('customer_photo', customerPhoto.file)
          if (jewelleryPhoto?.file) pfd.append('jewellery_photo', jewelleryPhoto.file)
          await api.postForm(`/bills/${editBillId}/photos`, pfd)
        }
        navigate(`/bills/${editBillId}`)
      } else {
        const result = await createBill(payload, { photoFile: photo, customerPhoto, jewelleryPhoto })
        setSavedResult(result)
        if (result.ok) {
          navigate(`/bills/${result.id}`)
        }
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const idTypes = csvList(settings.id_proof_types)
  const addrTypes = csvList(settings.address_proof_types)

  if (savedResult && !savedResult.ok) {
    return (
      <div className="card mx-auto max-w-lg p-8 text-center">
        <div className="mb-2 text-2xl">📥</div>
        <h2 className="text-lg font-semibold">Saved offline</h2>
        <p className="mt-2 text-sm text-gray-500">
          No internet connection right now — this bill has been queued on this device and will sync automatically
          once you're back online.
        </p>
        <button className="btn-primary mt-4" onClick={() => navigate('/bills')}>Go to Bills</button>
      </div>
    )
  }

  const selectedLabel = customerId && customer.name
    ? `${customer.name} · ${customer.mobile}${customer.aqg_no ? ` (${customer.aqg_no})` : ''}`
    : ''

  return (
    <>
      <form onSubmit={handleSubmit} className="w-full space-y-5 pb-10">
        {/* Page Header */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3.5">
            <div
              className="flex h-10 w-10 items-center justify-center rounded-full text-white shadow-[0_4px_12px_rgba(230,9,111,0.3)]"
              style={{ background: 'linear-gradient(135deg, #FF2A87 0%, #E6096F 60%, #C6045C 100%)' }}
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
                <path fillRule="evenodd" d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0 0 16.5 9h-1.875a1.875 1.875 0 0 1-1.875-1.875V5.25A3.75 3.75 0 0 0 9 1.5H5.625ZM7.5 15a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 0 1.5h-7.5A.75.75 0 0 1 7.5 15Zm.75 2.25a.75.75 0 0 0 0 1.5H12a.75.75 0 0 0 0-1.5H8.25Z" clipRule="evenodd" />
              </svg>
            </div>
            <div>
              <h1 className="text-[22px] font-bold leading-tight text-brand-magenta">New Purchase Bill</h1>
              <p className="text-[13px] text-[#6B7280]">Old gold purchase billing & customer entry</p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {!isEdit && (
              <button type="button" className="btn-outline" onClick={handleClearForm}>Clear Form</button>
            )}
            <button type="button" className="btn-outline" onClick={() => navigate(-1)}>Cancel</button>
            <button className="btn-primary px-6" disabled={saving}>{saving ? 'Saving…' : 'Save Bill'}</button>
          </div>
        </div>

        {/* Bill & Customer Details (compact top row) */}
        <section className="card">
          <SectionHeader
            title="Bill & Customer Details"
            subtitle={customerId ? `Selected: #${customerId}${customer.aqg_no ? ` (${customer.aqg_no})` : ''}` : 'Select branch, date & customer'}
          />
          <div className="space-y-3 p-3.5">
            <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-end">
              <div className="lg:col-span-2">
                <label className="label">Branch</label>
                {isAdmin ? (
                  <select className="input" value={branchId} onChange={(e) => setBranchId(e.target.value)} required>
                    <option value="">Select branch</option>
                    {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                ) : (
                  <input className="input bg-gray-50" value={branches.find((b) => b.id === branchId)?.name || ''} disabled />
                )}
              </div>
              <div className="lg:col-span-2">
                <label className="label">Date</label>
                <input type="date" className="input" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
              </div>
              <div className="lg:col-span-8 flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="flex-1">
                  <CustomerSelect
                    key={selectRefreshKey}
                    selectedId={customerId}
                    selectedLabel={selectedLabel}
                    onSelect={handleSelectCustomer}
                    onClear={handleClearCustomer}
                  />
                </div>
                <button
                  type="button"
                  onClick={handleOpenAddCustomer}
                  className="btn-primary shrink-0 px-4 py-2"
                >
                  + Add Customer
                </button>
              </div>
            </div>

            {!showAddForm && customerId && (
              <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#F5DCE8] bg-[#FFFDF9] p-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <div className="text-xs font-medium text-[#6B7280]">Name</div>
                  <div className="mt-0.5 font-semibold text-[#1E222D]">{customer.name || '—'}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#6B7280]">Mobile</div>
                  <div className="mt-0.5 font-semibold text-[#1E222D]">{customer.mobile || '—'}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#6B7280]">AQG No</div>
                  <div className="mt-0.5 font-semibold text-brand-magenta">{customer.aqg_no || '—'}</div>
                </div>
                <div>
                  <div className="text-xs font-medium text-[#6B7280]">Address</div>
                  <div className="mt-0.5 text-[#1E222D]">{customer.address || '—'}</div>
                </div>
              </div>
            )}

            {showAddForm && (
              <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                <div className="max-h-[90vh] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl space-y-5">
                  <div className="flex items-center justify-between border-b pb-3">
                    <h3 className="text-lg font-semibold text-brand-magenta">Add New Customer</h3>
                    <button type="button" onClick={() => setShowAddForm(false)} className="rounded-lg px-2 py-1 text-gray-500 hover:bg-gray-100">✕</button>
                  </div>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  <div>
                    <label className="label">Mobile (அலைபேசி எண்) *</label>
                    <input
                      className="input"
                      maxLength={10}
                      value={newCustomer.mobile}
                      onChange={(e) => setNewCustomerField('mobile', e.target.value.replace(/\D/g, ''))}
                      required
                    />
                    {lookupStatus === 'checking' && <div className="mt-1 text-xs text-gray-400">Checking…</div>}
                    {lookupStatus === 'found' && (
                      <div className="mt-1 text-xs font-medium text-amber-600">
                        A customer with this mobile already exists — select them from the dropdown above.
                      </div>
                    )}
                    {lookupStatus === 'new' && <div className="mt-1 text-xs font-medium text-brand-magenta">New customer — fill details below</div>}
                  </div>

                  <div className="lg:col-span-2">
                    <label className="label">Name (பெயர்) *</label>
                    <input className="input" value={newCustomer.name} onChange={(e) => setNewCustomerField('name', e.target.value)} required />
                  </div>

                  <div>
                    <label className="label">Occupation (தொழில்)</label>
                    <input className="input" value={newCustomer.occupation || ''} onChange={(e) => setNewCustomerField('occupation', e.target.value)} />
                  </div>

                  <div>
                    <label className="label">DOB (பிறந்த தேதி)</label>
                    <input type="date" className="input" value={newCustomer.dob || ''} onChange={(e) => setNewCustomerField('dob', e.target.value)} />
                  </div>

                  <div>
                    <label className="label">Email (மின்னஞ்சல்)</label>
                    <input type="email" className="input" value={newCustomer.email || ''} onChange={(e) => setNewCustomerField('email', e.target.value)} />
                  </div>

                  <div className="sm:col-span-2">
                    <label className="label">Address (முகவரி)</label>
                    <input className="input" value={newCustomer.address || ''} onChange={(e) => setNewCustomerField('address', e.target.value)} />
                  </div>

                  <div>
                    <label className="label">ID Proof Type</label>
                    <select className="input" value={newCustomer.id_proof_type || ''} onChange={(e) => setNewCustomerField('id_proof_type', e.target.value)}>
                      <option value="">Select</option>
                      {idTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="label">ID Proof Number</label>
                    <input className="input" value={newCustomer.id_proof_number || ''} onChange={(e) => setNewCustomerField('id_proof_number', e.target.value)} />
                  </div>

                  <div>
                    <label className="label">Address Proof Type</label>
                    <select className="input" value={newCustomer.address_proof_type || ''} onChange={(e) => setNewCustomerField('address_proof_type', e.target.value)}>
                      <option value="">Select</option>
                      {addrTypes.map((t) => <option key={t} value={t}>{t}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="label">Address Proof Number</label>
                    <input className="input" value={newCustomer.address_proof_number || ''} onChange={(e) => setNewCustomerField('address_proof_number', e.target.value)} />
                  </div>

                  <div className="sm:col-span-2 lg:col-span-4">
                    <label className="label">Photo / Scan</label>
                    <input type="file" accept="image/*,.pdf" className="input !py-1.5 text-sm" onChange={(e) => setNewCustomerPhoto(e.target.files[0])} />
                  </div>
                </div>

                {newCustomerError && (
                  <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{newCustomerError}</div>
                )}

                <div className="flex justify-end gap-2.5 border-t border-[#F7E5EE] pt-4">
                  <button type="button" className="btn-outline" onClick={handleCancelAddCustomer}>Cancel</button>
                  <button type="button" className="btn-primary" disabled={savingCustomer} onClick={handleSaveNewCustomer}>
                    {savingCustomer ? 'Saving…' : 'Save & Select Customer'}
                  </button>
                </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Nominee Details */}
        {showAddForm && (
          <section className="card overflow-hidden">
            <SectionHeader title="Nominee Details" />
            <div className="space-y-4 p-6">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="label">Name</label>
                  <input className="input" value={newNominee.name} onChange={(e) => setNewNominee((n) => ({ ...n, name: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Relationship</label>
                  <input className="input" value={newNominee.relation} onChange={(e) => setNewNominee((n) => ({ ...n, relation: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Phone</label>
                  <input className="input" value={newNominee.phone} onChange={(e) => setNewNominee((n) => ({ ...n, phone: e.target.value }))} />
                </div>
                <div>
                  <label className="label">Address</label>
                  <input className="input" value={newNominee.address} onChange={(e) => setNewNominee((n) => ({ ...n, address: e.target.value }))} />
                </div>
              </div>

              {newCustomerError && (
                <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-sm text-red-700">{newCustomerError}</div>
              )}

              <div className="flex justify-end gap-2.5 border-t border-[#F7E5EE] pt-4">
                <button type="button" className="btn-outline" onClick={handleCancelAddCustomer}>Cancel</button>
                <button type="button" className="btn-primary" disabled={savingCustomer} onClick={handleSaveNewCustomer}>
                  {savingCustomer ? 'Saving…' : 'Save & Select Customer'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Bill Photos: Compact 2-column section above Jewellery Items */}
        <section className="card overflow-hidden">
          <SectionHeader title="Bill Photos" subtitle="Optional — Customer & Jewellery photos" />
          <div className="grid grid-cols-1 gap-4 p-5 md:grid-cols-2">
            <PhotoUploadCard
              title="Customer Photo"
              subtitle="Upload customer photo"
              value={customerPhoto}
              testIdPrefix="customer-photo"
              onChange={setCustomerPhoto}
            />
            <PhotoUploadCard
              title="Jewellery Photo"
              subtitle="Upload jewellery photo"
              value={jewelleryPhoto}
              testIdPrefix="jewellery-photo"
              onChange={setJewelleryPhoto}
            />
          </div>
        </section>

        {/* Items */}
        <section className="card overflow-hidden">
          <SectionHeader title="Items (நகைகளின் விபரம்)" />
          <div className="p-4 sm:p-5">
            {/* Desktop table — fits full width without horizontal scrolling */}
            <div className="hidden xl:block" data-testid="items-desktop-table">
              <table className="w-full table-fixed border-collapse text-[13px]">
                <thead>
                  <tr className="bg-[#FDF0F6] text-left text-[12px] font-semibold text-[#374151]">
                    <th className="w-[26%] rounded-l-lg px-2 py-2">Description</th>
                    <th className="w-[62px] px-1 py-2 text-center">Hallmark</th>
                    <th className="w-[90px] px-1.5 py-2">Gross (g)</th>
                    <th className="w-[90px] px-1.5 py-2">Stone (g)</th>
                    <th className="w-[74px] px-1.5 py-2">Net (g)</th>
                    <th className="w-[100px] px-1.5 py-2">Rate/g</th>
                    <th className="w-[138px] px-1.5 py-2">Amount</th>
                    <th className="w-[30px] rounded-r-lg px-1 py-2"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F9EDF2]">
                  {computedItems.map((row, idx) => (
                    <tr key={idx} className="align-top">
                      <td className="px-2 py-2">
                        <input
                          className="input !px-2.5 !py-1.5 !text-[13px]"
                          value={row.description}
                          onChange={(e) => updateItem(idx, 'description', e.target.value)}
                          placeholder="e.g. Chain"
                        />
                      </td>
                      <td className="px-1 py-3.5 text-center">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#E6096F]"
                          checked={row.hallmark}
                          onChange={(e) => updateItem(idx, 'hallmark', e.target.checked)}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className="input !px-2 !py-1.5 !text-[13px]"
                          value={row.gross_weight}
                          onChange={(e) => updateItem(idx, 'gross_weight', e.target.value)}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          step="0.001"
                          min="0"
                          className={`input !px-2 !py-1.5 !text-[13px] ${row.stoneExceedsGross ? 'border-red-400' : ''}`}
                          value={row.stone_weight}
                          onChange={(e) => updateItem(idx, 'stone_weight', e.target.value)}
                        />
                      </td>
                      <td className="px-1.5 py-3.5 font-semibold text-[#1E222D] whitespace-nowrap">{formatWeight(row.net)}</td>
                      <td className="px-1.5 py-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          className="input !px-2 !py-1.5 !text-[13px]"
                          placeholder="Rate"
                          value={row.rate_per_gram}
                          onChange={(e) => updateItem(idx, 'rate_per_gram', e.target.value)}
                        />
                      </td>
                      <td className="px-1.5 py-2">
                        <div className="flex flex-col gap-1">
                          <div className="flex items-center gap-1">
                            <input
                              type="number"
                              step="0.01"
                              min="0"
                              placeholder="0.00"
                              className={`input !px-2 !py-1.5 !text-[13px] font-semibold text-brand-magenta ${
                                row.amountInvalid
                                  ? 'border-red-400 focus:border-red-500'
                                  : row.amountOverridden
                                  ? 'border-amber-400 bg-amber-50/40'
                                  : ''
                              }`}
                              value={row.displayAmount}
                              onChange={(e) => updateItemAmount(idx, e.target.value)}
                            />
                            {row.amountOverridden && (
                              <button
                                type="button"
                                onClick={() => resetItemAmount(idx)}
                                title={`Reset to automatic (${formatINR(row.autoAmount)})`}
                                className="shrink-0 rounded border border-[#E6096F]/30 bg-[#FFF8FB] px-1.5 py-1 text-[10px] font-semibold text-brand-magenta hover:bg-[#FDEBF3] cursor-pointer"
                              >
                                ↺
                              </button>
                            )}
                          </div>
                          {row.amountInvalid && (
                            <span className="text-[11px] text-red-600">Enter ≥ 0</span>
                          )}
                          {row.amountOverridden && !row.amountInvalid && (
                            <span className="text-[10px] text-amber-700 leading-tight">
                              Manual ({formatINR(row.autoAmount)})
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-1 py-3 text-center">
                        {items.length > 1 && (
                          <button type="button" onClick={() => removeItem(idx)} className="text-red-500 hover:text-red-700 cursor-pointer">✕</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile responsive cards — no horizontal scrolling */}
            <div className="space-y-3 xl:hidden" data-testid="items-mobile-cards">
              {computedItems.map((row, idx) => (
                <div key={idx} className="rounded-xl border border-[#F2D3E2] bg-[#FFF8FB] p-3.5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-brand-magenta">Item #{idx + 1}</span>
                    {items.length > 1 && (
                      <button type="button" onClick={() => removeItem(idx)} className="text-xs font-medium text-red-600 hover:underline cursor-pointer">
                        Remove
                      </button>
                    )}
                  </div>
                  <div>
                    <label className="label !text-xs">Description</label>
                    <input
                      className="input !py-1.5 text-sm"
                      value={row.description}
                      onChange={(e) => updateItem(idx, 'description', e.target.value)}
                      placeholder="e.g. Chain"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
                    <div>
                      <label className="label !text-xs">Purity</label>
                      <select className="input !py-1.5 text-sm" value={row.purity} onChange={(e) => updateItem(idx, 'purity', e.target.value)}>
                        {PURITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                      </select>
                    </div>
                    <div className="flex items-end pb-1.5">
                      <label className="inline-flex items-center gap-2 text-xs font-medium text-[#374151] cursor-pointer">
                        <input
                          type="checkbox"
                          className="h-4 w-4 accent-[#E6096F]"
                          checked={row.hallmark}
                          onChange={(e) => updateItem(idx, 'hallmark', e.target.checked)}
                        />
                        <span>Hallmark</span>
                      </label>
                    </div>
                    <div>
                      <label className="label !text-xs">Gross (g)</label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        className="input !py-1.5 text-sm"
                        value={row.gross_weight}
                        onChange={(e) => updateItem(idx, 'gross_weight', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="label !text-xs">Stone (g)</label>
                      <input
                        type="number"
                        step="0.001"
                        min="0"
                        className={`input !py-1.5 text-sm ${row.stoneExceedsGross ? 'border-red-400' : ''}`}
                        value={row.stone_weight}
                        onChange={(e) => updateItem(idx, 'stone_weight', e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="label !text-xs">Net (g)</label>
                      <div className="rounded-xl border border-[#F2D3E2] bg-white px-3 py-1.5 text-sm font-semibold text-[#1E222D]">
                        {formatWeight(row.net)}
                      </div>
                    </div>
                    <div>
                      <label className="label !text-xs">Rate/g</label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        className="input !py-1.5 text-sm"
                        placeholder="Rate"
                        value={row.rate_per_gram}
                        onChange={(e) => updateItem(idx, 'rate_per_gram', e.target.value)}
                      />
                    </div>
                  </div>
                  <div>
                    <label className="label !text-xs">Amount</label>
                    <div className="flex items-center gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="0.00"
                        className={`input !py-1.5 text-sm font-semibold text-brand-magenta ${
                          row.amountInvalid
                            ? 'border-red-400 focus:border-red-500'
                            : row.amountOverridden
                            ? 'border-amber-400 bg-amber-50/40'
                            : ''
                        }`}
                        value={row.displayAmount}
                        onChange={(e) => updateItemAmount(idx, e.target.value)}
                      />
                      {row.amountOverridden && (
                        <button
                          type="button"
                          onClick={() => resetItemAmount(idx)}
                          className="shrink-0 rounded-lg border border-[#E6096F]/30 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand-magenta hover:bg-[#FDEBF3] cursor-pointer"
                        >
                          ↺ Auto
                        </button>
                      )}
                    </div>
                    {row.amountInvalid && (
                      <span className="mt-1 block text-xs text-red-600">Enter a valid amount ≥ 0</span>
                    )}
                    {row.amountOverridden && !row.amountInvalid && (
                      <span className="mt-1 block text-xs text-amber-700">
                        Manual (Auto: {formatINR(row.autoAmount)})
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <button type="button" onClick={addItem} className="btn-outline mt-4 !py-1.5 text-sm">+ Add Item</button>

            <div className="mt-5 grid grid-cols-2 gap-4 rounded-xl border border-[#F5DCE8] bg-[#FFF8FB] p-4 sm:grid-cols-4">
              <div>
                <div className="text-xs font-medium text-[#6B7280]">Gross Weight</div>
                <div className="mt-0.5 text-base font-bold text-[#1E222D]">{formatWeight(totals.gross)}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#6B7280]">Stone Weight</div>
                <div className="mt-0.5 text-base font-bold text-[#1E222D]">{formatWeight(totals.stone)}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#6B7280]">Net Weight</div>
                <div className="mt-0.5 text-base font-bold text-[#1E222D]">{formatWeight(totals.net)}</div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#6B7280]">Calculated Total</div>
                <div className="mt-0.5 text-base font-bold text-brand-magenta">{formatINR(totals.calculated)}</div>
              </div>
            </div>

            <div className="mt-5 max-w-sm">
              <label className="label">Final Amount Paid</label>
              <input
                type="number"
                step="0.01"
                min="0"
                className={`input text-lg font-bold text-[#1E222D] ${finalAmountInvalid ? 'border-red-400' : ''}`}
                value={finalAmountOverride !== '' ? finalAmountOverride : totals.calculated}
                onChange={(e) => setFinalAmountOverride(e.target.value)}
              />
              {finalAmountInvalid && (
                <div className="mt-1 text-xs text-red-600">Enter a valid non-negative amount.</div>
              )}
              {amountDiffers && (
                <div className="mt-1 text-xs text-amber-600">
                  Differs from calculated total ({formatINR(totals.calculated)}) — this will be recorded and visible to Admin.
                </div>
              )}
            </div>
          </div>
        </section>
        {error && <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

        <div className="flex justify-end gap-3">
          <button type="button" className="btn-outline px-5" onClick={() => navigate(-1)}>Cancel</button>
          <button className="btn-primary px-7" disabled={saving}>{saving ? 'Saving…' : 'Save Bill'}</button>
        </div>
      </form>
    </>
  )
}
