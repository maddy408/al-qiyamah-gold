import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { updateBillPhotos } from '../../api/bills'
import { getDb } from '../../offline/db'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../hooks/useSettings'
import { formatINR, formatWeight, formatDate } from '../../utils/format'
import OfficialPurchaseForm from '../../components/OfficialPurchaseForm'
import BrandLogo from '../../components/BrandLogo'
import BillPhotoImg from '../../components/BillPhotoImg'
import PhotoUploadCard from '../../components/PhotoUploadCard'

const TEMPLATES = {
  A4: { label: 'A4 (3-Page Form)', pageSize: 'A4 landscape', widthClass: 'max-w-[297mm]', fontClass: 'text-sm' },
  A5: { label: 'A5', pageSize: 'A5', widthClass: 'max-w-[148mm]', fontClass: 'text-xs' },
  THERMAL_80: { label: 'Thermal 80mm', pageSize: '80mm auto', widthClass: 'max-w-[80mm]', fontClass: 'text-[10px]' },
  THERMAL_58: { label: 'Thermal 58mm', pageSize: '58mm auto', widthClass: 'max-w-[58mm]', fontClass: 'text-[9px]' },
}

const A4_WIDTH_PX = (297 * 96) / 25.4

// On screens narrower than the A4 form, shrinks it on screen so the whole page shows.
// "Enlarge" brings back full size with sideways scrolling. Printing is not affected.
function A4Preview({ children }) {
  const box = useRef(null)
  const [width, setWidth] = useState(0)
  const [full, setFull] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return undefined
    const measure = () => setWidth(el.clientWidth)
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const small = width > 0 && width < A4_WIDTH_PX && window.innerWidth < 1024
  const fit = small && !full ? Math.min(1, width / (A4_WIDTH_PX + 1)) : 1

  return (
    <>
      {small && (
        <button type="button" className="btn-outline no-print" onClick={() => setFull((v) => !v)}>
          {full ? 'Fit to screen' : '🔍 Enlarge bill'}
        </button>
      )}
      <div
        ref={box}
        id="invoice-print-area"
        className="bill-fit overflow-x-auto pb-4 print:overflow-visible print:pb-0"
        style={{ '--bill-fit': fit }}
      >
        {children}
      </div>
    </>
  )
}

function AmountEditModal({ bill, onClose, onSaved }) {
  const [value, setValue] = useState(bill.final_amount)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function save() {
    setSaving(true)
    setError('')
    try {
      await api.put(`/bills/${bill.id}/amount`, { final_amount: Number(value) })
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 no-print">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <h3 className="mb-3 font-semibold">Edit Final Amount</h3>
        <input type="number" className="input" value={value} onChange={(e) => setValue(e.target.value)} />
        {error && <div className="mt-2 text-sm text-red-600">{error}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-outline" onClick={onClose}>Cancel</button>
          <button className="btn-primary" disabled={saving} onClick={save}>{saving ? 'Saving…' : 'Save'}</button>
        </div>
      </div>
    </div>
  )
}

function CancelModal({ bill, onClose, onSaved }) {
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  async function save() {
    if (!reason.trim()) return setError('A reason is required')
    setSaving(true)
    try {
      await api.post(`/bills/${bill.id}/cancel`, { reason })
      onSaved()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 no-print">
      <div className="w-full max-w-sm rounded-lg bg-white p-6 shadow-xl">
        <h3 className="mb-3 font-semibold text-red-600">Cancel Bill</h3>
        <textarea className="input" rows={3} placeholder="Reason for cancellation" value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <div className="mt-2 text-sm text-red-600">{error}</div>}
        <div className="mt-4 flex justify-end gap-2">
          <button className="btn-outline" onClick={onClose}>Back</button>
          <button className="btn-danger" disabled={saving} onClick={save}>{saving ? 'Cancelling…' : 'Confirm Cancel'}</button>
        </div>
      </div>
    </div>
  )
}

function PhotoEditModal({ bill, onClose, onSaved }) {
  const [customerPhoto, setCustomerPhoto] = useState(null)
  const [jewelleryPhoto, setJewelleryPhoto] = useState(null)
  const [removeCustomer, setRemoveCustomer] = useState(false)
  const [removeJewellery, setRemoveJewellery] = useState(false)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  async function save() {
    setSaving(true)
    setError('')
    try {
      await updateBillPhotos(bill.id, {
        customerPhoto,
        jewelleryPhoto,
        removeCustomerPhoto: removeCustomer && !customerPhoto,
        removeJewelleryPhoto: removeJewellery && !jewelleryPhoto,
      })
      onSaved()
    } catch (e) {
      setError(e.message || 'Failed to update photos')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 no-print">
      <div className="w-full max-w-lg rounded-2xl border border-[#F5DCE8] bg-white p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
        <h3 className="text-base font-bold text-brand-magenta">Edit Bill Photos</h3>
        <PhotoUploadCard
          title="Customer Photo"
          value={customerPhoto}
          savedPath={removeCustomer ? null : bill.customer_photo_path}
          testIdPrefix="edit-customer-photo"
          onChange={(val) => {
            setCustomerPhoto(val)
            setRemoveCustomer(!val)
          }}
        />
        <PhotoUploadCard
          title="Jewellery Photo"
          value={jewelleryPhoto}
          savedPath={removeJewellery ? null : bill.jewellery_photo_path}
          testIdPrefix="edit-jewellery-photo"
          onChange={(val) => {
            setJewelleryPhoto(val)
            setRemoveJewellery(!val)
          }}
        />
        {error && <div className="text-sm text-red-600">{error}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
          <button type="button" className="btn-primary" disabled={saving} onClick={save}>
            {saving ? 'Saving…' : 'Save Photos'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function BillView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const { settings } = useSettings()
  const [bill, setBill] = useState(null)
  const [offline, setOffline] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [template, setTemplate] = useState('A4')
  const [showEdit, setShowEdit] = useState(false)
  const [showPhotoEdit, setShowPhotoEdit] = useState(false)
  const [showCancel, setShowCancel] = useState(false)

  async function loadOffline() {
    const db = await getDb()
    const [branches, customers] = await Promise.all([db.getAll('branches'), db.getAll('customers')])
    const brMap = new Map(branches.map((b) => [Number(b.id), b]))
    const custMap = new Map(customers.map((c) => [Number(c.id), c]))

    if (String(id).startsWith('pending-')) {
      const uuid = String(id).slice('pending-'.length)
      const pending = await db.get('outbox', uuid)
      if (!pending) {
        setNotFound(true)
        return
      }
      const br = brMap.get(Number(pending.branch_id))
      const cust = pending.customer_id ? custMap.get(Number(pending.customer_id)) : pending.customer
      const totalGross = (pending.items || []).reduce((s, it) => s + Number(it.gross_weight || 0), 0)
      const totalStone = (pending.items || []).reduce((s, it) => s + Number(it.stone_weight || 0), 0)
      const totalNet = Math.max(0, totalGross - totalStone)
      setOffline(true)
      setBill({
        ...pending,
        id: pending.uuid,
        bill_no: 'PENDING SYNC',
        status: 'pending',
        branch_name: br?.name || pending.branch_name || '—',
        branch_phone: br?.phone || '',
        default_print_size: br?.default_print_size || 'A4',
        customer_name: cust?.name || pending.customer_name || '—',
        customer_mobile: cust?.mobile || pending.customer_mobile || '—',
        aqg_no: cust?.aqg_no || 'OFFLINE',
        customer_address: cust?.address || '',
        occupation: cust?.occupation || '',
        dob: cust?.dob || '',
        customer_email: cust?.email || '',
        total_gross_weight: totalGross,
        total_stone_weight: totalStone,
        total_net_weight: totalNet,
        calculated_total: pending.final_amount,
        final_amount_formatted: formatINR(pending.final_amount),
        final_amount_words: '',
        items: (pending.items || []).map((it, i) => ({
          ...it,
          id: i + 1,
          net_weight: Math.max(0, Number(it.gross_weight || 0) - Number(it.stone_weight || 0)),
        })),
      })
      setTemplate(br?.default_print_size || 'A4')
      return
    }

    const cached = await db.get('bills', Number(id))
    if (!cached) {
      setNotFound(true)
      return
    }
    const br = brMap.get(Number(cached.branch_id))
    const cust = custMap.get(Number(cached.customer_id))
    const items = (cached.items || []).map((it, i) => ({
      ...it,
      id: it.id || i + 1,
      net_weight: it.net_weight ?? Math.max(0, Number(it.gross_weight || 0) - Number(it.stone_weight || 0)),
    }))
    const totalGross = cached.total_gross_weight ?? items.reduce((s, it) => s + Number(it.gross_weight || 0), 0)
    const totalStone = cached.total_stone_weight ?? items.reduce((s, it) => s + Number(it.stone_weight || 0), 0)
    const totalNet = cached.total_net_weight ?? Math.max(0, Number(totalGross) - Number(totalStone))
    setOffline(true)
    setBill({
      ...cached,
      branch_name: cached.branch_name || br?.name || '—',
      branch_phone: cached.branch_phone || br?.phone || '',
      default_print_size: cached.default_print_size || br?.default_print_size || 'A4',
      customer_name: cached.customer_name || cust?.name || '—',
      customer_mobile: cached.customer_mobile || cust?.mobile || '—',
      aqg_no: cached.aqg_no || cust?.aqg_no || '—',
      customer_address: cached.customer_address || cust?.address || '',
      occupation: cached.occupation || cust?.occupation || '',
      dob: cached.dob || cust?.dob || '',
      customer_email: cached.customer_email || cust?.email || '',
      total_gross_weight: totalGross,
      total_stone_weight: totalStone,
      total_net_weight: totalNet,
      final_amount_formatted: cached.final_amount_formatted || formatINR(cached.final_amount),
      final_amount_words: cached.final_amount_words || '',
      items,
    })
    setTemplate(cached.default_print_size || br?.default_print_size || 'A4')
  }

  function load() {
    if (String(id).startsWith('pending-')) {
      loadOffline()
      return
    }
    api
      .get(`/bills/${id}`)
      .then(async (res) => {
        setOffline(false)
        setBill(res.bill)
        setTemplate(res.bill.default_print_size || 'A4')
        try {
          const db = await getDb()
          await db.put('bills', res.bill)
        } catch {
          /* ignore cache write failure */
        }
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          await loadOffline()
        }
      })
  }
  useEffect(load, [id])

  useEffect(() => {
    const tpl = TEMPLATES[template]
    const margin = template === 'A4' ? '0' : template.startsWith('THERMAL') ? '4mm' : '12mm'
    let styleTag = document.getElementById('invoice-page-size')
    if (!styleTag) {
      styleTag = document.createElement('style')
      styleTag.id = 'invoice-page-size'
      document.head.appendChild(styleTag)
    }
    styleTag.textContent = `@page { size: ${tpl.pageSize}; margin: ${margin}; }`
  }, [template])

  if (notFound) return <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">Bill not found in offline cache.</div>
  if (!bill) return <div className="text-gray-400">Loading…</div>

  const tpl = TEMPLATES[template]
  const isThermal = template.startsWith('THERMAL')

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button className="btn-outline" onClick={() => navigate('/bills')}>← Back</button>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          <select aria-label="Bill size" className="input !py-1.5 sm:!w-auto" value={template} onChange={(e) => setTemplate(e.target.value)}>
            {Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <button className="btn-outline" onClick={() => window.print()}>🖨 Print</button>
          {bill.status === 'active' && !offline && (
            <button className="btn-outline" onClick={() => setShowPhotoEdit(true)}>Edit Photos</button>
          )}
          {isAdmin && bill.status === 'active' && !offline && (
            <>
              <button className="btn-outline" onClick={() => setShowEdit(true)}>Edit Amount</button>
              <button className="btn-danger" onClick={() => setShowCancel(true)}>Cancel Bill</button>
            </>
          )}
        </div>
      </div>

      {offline && (
        <div className="no-print rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing {bill.status === 'pending' ? 'pending offline bill (not yet synced)' : 'cached bill'}. Editing and cancellation require an internet connection.
        </div>
      )}

      {bill.status === 'cancelled' && (
        <div className="no-print rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          This bill was cancelled{bill.cancelled_at ? ` on ${formatDate(bill.cancelled_at)}` : ''}. Reason: {bill.cancel_reason}
        </div>
      )}

      {template === 'A4' ? (
        <A4Preview>
          <OfficialPurchaseForm bill={bill} settings={settings} />
        </A4Preview>
      ) : (
      <div className={`mx-auto card ${tpl.widthClass} ${tpl.fontClass} p-6 text-brand-magenta print:border-0 print:shadow-none`} id="invoice-print-area">
        <div className="print-avoid-break mb-3 text-center">
          <BrandLogo
            className={`mx-auto mb-1.5 ${
              template === 'THERMAL_58' ? 'w-12' : isThermal ? 'w-14' : 'w-16'
            }`}
          />
          <div className={`font-bold text-brand-magenta ${isThermal ? 'text-sm' : 'text-xl'}`}>{settings.company_name_ta || 'அல்கியாமா கோல்டு பிரைவேட் லிமிடெட்'}</div>
          {!isThermal && <div className="font-semibold">{settings.company_name}</div>}
          <div className="text-[0.85em]">CIN: {settings.company_cin}</div>
          <div className="text-[0.85em]">{bill.branch_name} — {bill.branch_phone}</div>
          {bill.status === 'cancelled' && <div className="mt-1 font-bold text-red-600">CANCELLED</div>}
        </div>

        <div className="print-avoid-break mb-3 flex justify-between border-y border-brand-magenta py-1 text-[0.9em]">
          <span>Bill No: <b>{bill.bill_no}</b></span>
          <span>Date: <b>{formatDate(bill.bill_date)}</b></span>
        </div>

        <div className={`print-avoid-break mb-3 grid ${isThermal ? 'grid-cols-1' : 'grid-cols-2'} gap-x-4 gap-y-1`}>
          <div><span>பெயர் (Name):</span> {bill.customer_name}</div>
          <div><span>AQG No:</span> {bill.aqg_no}</div>
          <div><span>தொழில் (Occupation):</span> {bill.occupation || '—'}</div>
          <div><span>பிறந்த தேதி (DOB):</span> {bill.dob ? formatDate(bill.dob) : '—'}</div>
          <div className={isThermal ? '' : 'col-span-2'}><span>முகவரி (Address):</span> {bill.customer_address || '—'}</div>
          <div><span>அலைபேசி (Mobile):</span> {bill.customer_mobile}</div>
          <div><span>மின்னஞ்சல் (Email):</span> {bill.customer_email || '—'}</div>
          <div><span>அடையாள அத்தாட்சி:</span> {bill.id_proof_type ? `${bill.id_proof_type}: ${bill.id_proof_number}` : '—'}</div>
          <div><span>முகவரி அத்தாட்சி:</span> {bill.address_proof_type ? `${bill.address_proof_type}: ${bill.address_proof_number}` : '—'}</div>
        </div>

        {!isThermal && (bill.nominee_name || bill.nominee_phone) && (
          <div className="print-avoid-break mb-3 border-t border-brand-magenta pt-2 text-[0.9em]">
            <div className="print-heading mb-1 font-semibold">நாமினி விவரம் (Nominee)</div>
            <div className="grid grid-cols-2 gap-x-4">
              <div>பெயர்: {bill.nominee_name || '—'}</div>
              <div>உறவு: {bill.nominee_relation || '—'}</div>
              <div>தொலைபேசி: {bill.nominee_phone || '—'}</div>
              <div>முகவரி: {bill.nominee_address || '—'}</div>
            </div>
          </div>
        )}

        <table className="w-full border-t border-brand-magenta text-[0.9em]">
          <thead>
            <tr className="border-b border-brand-magenta text-left">
              <th className="py-1">Item</th><th>Purity</th>{!isThermal && <th>HM</th>}
              <th>Gross</th><th>Stone</th><th>Net</th><th>Rate</th><th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((it) => (
              <tr key={it.id} className="border-b border-dotted border-brand-magenta">
                <td className="py-1">{it.description}</td>
                <td>{it.purity}</td>
                {!isThermal && <td>{it.hallmark ? 'Y' : 'N'}</td>}
                <td>{formatWeight(it.gross_weight)}</td>
                <td>{formatWeight(it.stone_weight)}</td>
                <td>{formatWeight(it.net_weight)}</td>
                <td>{formatINR(it.rate_per_gram)}</td>
                <td>{formatINR(it.amount)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="print-avoid-break">
          <div className="mt-2 flex justify-between font-semibold">
            <span>மொத்த எடை (Total Net Wt): {formatWeight(bill.total_net_weight)}</span>
            <span>Calculated: {formatINR(bill.calculated_total)}</span>
          </div>
          <div className="mt-1 flex justify-between text-lg font-bold text-brand-magenta">
            <span>சரியான தொகை (Final Amount)</span>
            <span>{bill.final_amount_formatted}</span>
          </div>
          <div className="text-[0.85em] italic">({bill.final_amount_words})</div>

          <div className="mt-4 rounded border-2 border-dashed border-brand-magenta p-3 text-[0.85em]">
            <div className="print-heading mb-1 text-center font-semibold">உறுதி ஆவணம்</div>
            <p>
              ……………………………… ஆகிய நான், அல்கியாமா கோல்டு நிறுவனத்தில், எனக்கு சொந்தமான தங்க நகையின் மொத்த எடை{' '}
              <b>{formatWeight(bill.total_net_weight)}</b>, இதை இன்றைய மார்க்கெட் மதிப்பிற்கு ரூ.{' '}
              <b>{bill.final_amount_formatted}</b> என உறுதி அளிக்கிறேன்.
            </p>
            <div className="mt-6 flex items-end justify-between">
              <div className="h-12 w-20 border border-brand-magenta text-center text-[0.7em]">Revenue<br />Stamp Rs.1/-</div>
              <div className="text-center">
                <div className="mb-6">{bill.customer_name}</div>
                <div className="border-t border-brand-magenta pt-1">நகை விற்பவரின் கையொப்பம்</div>
              </div>
            </div>
          </div>
        </div>

        {!isThermal && settings.terms_text && (
          <div className="mt-5 border-t border-brand-magenta pt-3 whitespace-pre-line text-[0.75em] leading-relaxed">
            <div className="print-heading mb-2 text-center font-semibold">நகை விற்க நிபந்தனைகள்</div>
            {settings.terms_text}
          </div>
        )}
      </div>
      )}

      {showEdit && <AmountEditModal bill={bill} onClose={() => setShowEdit(false)} onSaved={() => { setShowEdit(false); load() }} />}
      {showPhotoEdit && <PhotoEditModal bill={bill} onClose={() => setShowPhotoEdit(false)} onSaved={() => { setShowPhotoEdit(false); load() }} />}
      {showCancel && <CancelModal bill={bill} onClose={() => setShowCancel(false)} onSaved={() => { setShowCancel(false); load() }} />}
    </div>
  )
}
