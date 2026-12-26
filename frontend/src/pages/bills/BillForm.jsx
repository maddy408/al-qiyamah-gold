import { useEffect, useMemo, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useBranchFilter } from '../../context/BranchFilterContext'
import { useSettings, csvList } from '../../hooks/useSettings'
import { lookupCustomerByMobile } from '../../api/customers'
import { createBill } from '../../api/bills'
import { api } from '../../api/client'
import { formatINR, formatWeight } from '../../utils/format'

const PURITIES = ['24K', '22K', '20K', '18K']

function newItem() {
  return { description: '', purity: '22K', hallmark: false, gross_weight: '', stone_weight: '', rate_per_gram: '' }
}

function round(n, d) {
  const f = 10 ** d
  return Math.round((Number(n) || 0) * f) / f
}

export default function BillForm() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { user, isAdmin } = useAuth()
  const { branches } = useBranchFilter()
  const { settings } = useSettings()

  const [branchId, setBranchId] = useState(user?.branch_id || '')
  const [billDate, setBillDate] = useState(new Date().toISOString().slice(0, 10))
  const [customerId, setCustomerId] = useState(params.get('customer_id') ? Number(params.get('customer_id')) : null)
  const [customer, setCustomer] = useState({
    name: '', mobile: '', occupation: '', dob: '', address: '', email: '',
    id_proof_type: '', id_proof_number: '', address_proof_type: '', address_proof_number: '',
  })
  const [lookupStatus, setLookupStatus] = useState('') // '', 'checking', 'found', 'new'
  const [nominee, setNominee] = useState({ name: '', relation: '', phone: '', address: '' })
  const [items, setItems] = useState([newItem()])
  const [photo, setPhoto] = useState(null)
  const [finalAmountOverride, setFinalAmountOverride] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [savedResult, setSavedResult] = useState(null)

  // Preload an existing customer if navigated here with ?customer_id=
  useEffect(() => {
    if (!customerId) return
    api.get(`/customers/${customerId}`).then((res) => {
      setCustomer((c) => ({ ...c, ...res.customer }))
      setLookupStatus('found')
    })
  }, [customerId])

  // Debounced mobile -> customer lookup (works offline too, via IndexedDB cache)
  useEffect(() => {
    if (customerId) return // already bound to a specific customer
    const mobile = customer.mobile
    if (!/^[0-9]{10}$/.test(mobile)) {
      setLookupStatus('')
      return
    }
    setLookupStatus('checking')
    const t = setTimeout(async () => {
      const found = await lookupCustomerByMobile(mobile)
      if (found) {
        setCustomerId(found.id)
        setCustomer((c) => ({ ...c, ...found }))
        setLookupStatus('found')
      } else {
        setLookupStatus('new')
      }
    }, 400)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customer.mobile])

  function setCustomerField(field, value) {
    setCustomer((c) => ({ ...c, [field]: value }))
    if (field === 'mobile' && customerId) setCustomerId(null) // mobile changed away from the matched customer
  }

  function updateItem(idx, field, value) {
    setItems((rows) => rows.map((r, i) => (i === idx ? { ...r, [field]: value } : r)))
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
        const net = Math.max(0, round(gross - stone, 3))
        const amount = round(net * rate, 2)
        return { ...r, gross, stone, net, rate, amount, stoneExceedsGross: stone > gross }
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
  const amountDiffers = Math.abs(finalAmount - totals.calculated) > 0.004

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!branchId) return setError('Select a branch')
    if (!/^[0-9]{10}$/.test(customer.mobile)) return setError('Customer mobile must be 10 digits')
    if (computedItems.some((r) => r.stoneExceedsGross)) return setError('Stone weight cannot exceed gross weight on an item row')
    if (computedItems.some((r) => r.gross <= 0 || r.rate <= 0)) return setError('Every item needs a gross weight and a rate per gram')

    setSaving(true)
    try {
      const payload = {
        branch_id: Number(branchId),
        bill_date: billDate,
        customer_id: customerId || undefined,
        customer: customerId ? undefined : customer,
        id_proof_type: customer.id_proof_type,
        id_proof_number: customer.id_proof_number,
        address_proof_type: customer.address_proof_type,
        address_proof_number: customer.address_proof_number,
        nominee_name: nominee.name,
        nominee_relation: nominee.relation,
        nominee_phone: nominee.phone,
        nominee_address: nominee.address,
        items: computedItems.map(({ description, purity, hallmark, gross_weight, stone_weight, rate_per_gram }) => ({
          description, purity, hallmark, gross_weight, stone_weight: stone_weight || 0, rate_per_gram,
        })),
        final_amount: finalAmount,
      }
      const result = await createBill(payload, photo)
      setSavedResult(result)
      if (result.ok) {
        navigate(`/bills/${result.id}`)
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

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-4xl space-y-6 pb-10">
      <h1 className="text-xl font-semibold">New Purchase Bill</h1>

      <div className="card grid grid-cols-1 gap-4 p-6 sm:grid-cols-3">
        <div>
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
        <div>
          <label className="label">Date</label>
          <input type="date" className="input" value={billDate} onChange={(e) => setBillDate(e.target.value)} required />
        </div>
      </div>

      <section className="card p-6">
        <h2 className="mb-4 text-sm font-semibold text-gray-600">Customer Details</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          <div>
            <label className="label">Mobile (அலைபேசி எண்) *</label>
            <input className="input" maxLength={10} value={customer.mobile} onChange={(e) => setCustomerField('mobile', e.target.value.replace(/\D/g, ''))} required />
            {lookupStatus === 'checking' && <div className="mt-1 text-xs text-gray-400">Checking…</div>}
            {lookupStatus === 'found' && <div className="mt-1 text-xs text-green-600">Existing customer loaded ({customer.aqg_no})</div>}
            {lookupStatus === 'new' && <div className="mt-1 text-xs text-brand-magenta">New customer — fill details below</div>}
          </div>
          <div className="col-span-2">
            <label className="label">Name (பெயர்) *</label>
            <input className="input" value={customer.name} onChange={(e) => setCustomerField('name', e.target.value)} required />
          </div>
          <div>
            <label className="label">Occupation (தொழில்)</label>
            <input className="input" value={customer.occupation || ''} onChange={(e) => setCustomerField('occupation', e.target.value)} />
          </div>
          <div>
            <label className="label">DOB (பிறந்த தேதி)</label>
            <input type="date" className="input" value={customer.dob || ''} onChange={(e) => setCustomerField('dob', e.target.value)} />
          </div>
          <div>
            <label className="label">Email (மின்னஞ்சல்)</label>
            <input type="email" className="input" value={customer.email || ''} onChange={(e) => setCustomerField('email', e.target.value)} />
          </div>
          <div className="col-span-2 sm:col-span-3">
            <label className="label">Address (முகவரி)</label>
            <textarea className="input" rows={2} value={customer.address || ''} onChange={(e) => setCustomerField('address', e.target.value)} />
          </div>
          <div>
            <label className="label">ID Proof Type</label>
            <select className="input" value={customer.id_proof_type || ''} onChange={(e) => setCustomerField('id_proof_type', e.target.value)}>
              <option value="">Select</option>
              {idTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">ID Proof Number</label>
            <input className="input" value={customer.id_proof_number || ''} onChange={(e) => setCustomerField('id_proof_number', e.target.value)} />
          </div>
          <div>
            <label className="label">Address Proof Type</label>
            <select className="input" value={customer.address_proof_type || ''} onChange={(e) => setCustomerField('address_proof_type', e.target.value)}>
              <option value="">Select</option>
              {addrTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Address Proof Number</label>
            <input className="input" value={customer.address_proof_number || ''} onChange={(e) => setCustomerField('address_proof_number', e.target.value)} />
          </div>
          <div>
            <label className="label">Photo / Scan</label>
            <input type="file" accept="image/*,.pdf" onChange={(e) => setPhoto(e.target.files[0])} />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-sm font-semibold text-gray-600">Nominee Details</h2>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div>
            <label className="label">Name</label>
            <input className="input" value={nominee.name} onChange={(e) => setNominee((n) => ({ ...n, name: e.target.value }))} />
          </div>
          <div>
            <label className="label">Relationship</label>
            <input className="input" value={nominee.relation} onChange={(e) => setNominee((n) => ({ ...n, relation: e.target.value }))} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={nominee.phone} onChange={(e) => setNominee((n) => ({ ...n, phone: e.target.value }))} />
          </div>
          <div>
            <label className="label">Address</label>
            <input className="input" value={nominee.address} onChange={(e) => setNominee((n) => ({ ...n, address: e.target.value }))} />
          </div>
        </div>
      </section>

      <section className="card p-6">
        <h2 className="mb-4 text-sm font-semibold text-gray-600">Items (நகைகளின் விபரம்)</h2>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>Description</th><th>Purity</th><th>Hallmark</th>
                <th>Gross (g)</th><th>Stone (g)</th><th>Net (g)</th>
                <th>Rate/g</th><th>Amount</th><th></th>
              </tr>
            </thead>
            <tbody>
              {computedItems.map((row, idx) => (
                <tr key={idx}>
                  <td><input className="input !py-1 w-36" value={row.description} onChange={(e) => updateItem(idx, 'description', e.target.value)} placeholder="e.g. Chain" /></td>
                  <td>
                    <select className="input !py-1 w-20" value={row.purity} onChange={(e) => updateItem(idx, 'purity', e.target.value)}>
                      {PURITIES.map((p) => <option key={p} value={p}>{p}</option>)}
                    </select>
                  </td>
                  <td className="text-center"><input type="checkbox" checked={row.hallmark} onChange={(e) => updateItem(idx, 'hallmark', e.target.checked)} /></td>
                  <td><input type="number" step="0.001" min="0" className="input !py-1 w-24" value={row.gross_weight} onChange={(e) => updateItem(idx, 'gross_weight', e.target.value)} /></td>
                  <td>
                    <input type="number" step="0.001" min="0" className={`input !py-1 w-24 ${row.stoneExceedsGross ? 'border-red-400' : ''}`} value={row.stone_weight} onChange={(e) => updateItem(idx, 'stone_weight', e.target.value)} />
                  </td>
                  <td className="font-medium">{formatWeight(row.net)}</td>
                  <td><input type="number" step="0.01" min="0" className="input !py-1 w-28" placeholder="type rate" value={row.rate_per_gram} onChange={(e) => updateItem(idx, 'rate_per_gram', e.target.value)} /></td>
                  <td className="font-medium">{formatINR(row.amount)}</td>
                  <td>{items.length > 1 && <button type="button" onClick={() => removeItem(idx)} className="text-red-500">✕</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <button type="button" onClick={addItem} className="btn-outline mt-3 !py-1 text-sm">+ Add Item</button>

        <div className="mt-4 grid grid-cols-2 gap-4 border-t pt-4 sm:grid-cols-4">
          <div><div className="text-xs text-gray-400">Gross Weight</div><div className="font-medium">{formatWeight(totals.gross)}</div></div>
          <div><div className="text-xs text-gray-400">Stone Weight</div><div className="font-medium">{formatWeight(totals.stone)}</div></div>
          <div><div className="text-xs text-gray-400">Net Weight</div><div className="font-medium">{formatWeight(totals.net)}</div></div>
          <div><div className="text-xs text-gray-400">Calculated Total</div><div className="font-medium">{formatINR(totals.calculated)}</div></div>
        </div>

        <div className="mt-4 max-w-xs">
          <label className="label">Final Amount Paid</label>
          <input
            type="number" step="0.01" className="input text-lg font-semibold"
            value={finalAmountOverride !== '' ? finalAmountOverride : totals.calculated}
            onChange={(e) => setFinalAmountOverride(e.target.value)}
          />
          {amountDiffers && (
            <div className="mt-1 text-xs text-amber-600">
              Differs from calculated total ({formatINR(totals.calculated)}) — this will be recorded and visible to Admin.
            </div>
          )}
        </div>
      </section>

      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
      <div className="flex gap-2">
        <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save Bill'}</button>
        <button type="button" className="btn-outline" onClick={() => navigate(-1)}>Cancel</button>
      </div>
    </form>
  )
}
