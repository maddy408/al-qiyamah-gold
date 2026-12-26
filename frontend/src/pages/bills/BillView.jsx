import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { useSettings } from '../../hooks/useSettings'
import { formatINR, formatWeight, formatDate } from '../../utils/format'

const TEMPLATES = {
  A4: { label: 'A4', pageSize: 'A4', widthClass: 'max-w-[210mm]', fontClass: 'text-sm' },
  A5: { label: 'A5', pageSize: 'A5', widthClass: 'max-w-[148mm]', fontClass: 'text-xs' },
  THERMAL_80: { label: 'Thermal 80mm', pageSize: '80mm auto', widthClass: 'max-w-[80mm]', fontClass: 'text-[10px]' },
  THERMAL_58: { label: 'Thermal 58mm', pageSize: '58mm auto', widthClass: 'max-w-[58mm]', fontClass: 'text-[9px]' },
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 no-print">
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 no-print">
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

export default function BillView() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { isAdmin } = useAuth()
  const { settings } = useSettings()
  const [bill, setBill] = useState(null)
  const [template, setTemplate] = useState('A4')
  const [showEdit, setShowEdit] = useState(false)
  const [showCancel, setShowCancel] = useState(false)

  function load() {
    api.get(`/bills/${id}`).then((res) => {
      setBill(res.bill)
      setTemplate(res.bill.default_print_size || 'A4')
    })
  }
  useEffect(load, [id])

  useEffect(() => {
    const tpl = TEMPLATES[template]
    let styleTag = document.getElementById('invoice-page-size')
    if (!styleTag) {
      styleTag = document.createElement('style')
      styleTag.id = 'invoice-page-size'
      document.head.appendChild(styleTag)
    }
    styleTag.textContent = `@page { size: ${tpl.pageSize}; margin: 8mm; }`
  }, [template])

  if (!bill) return <div className="text-gray-400">Loading…</div>

  const tpl = TEMPLATES[template]
  const isThermal = template.startsWith('THERMAL')

  return (
    <div className="space-y-4">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <button className="btn-outline" onClick={() => navigate('/bills')}>← Back</button>
        <div className="flex items-center gap-2">
          <select className="input !py-1.5 !w-auto" value={template} onChange={(e) => setTemplate(e.target.value)}>
            {Object.entries(TEMPLATES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
          <button className="btn-outline" onClick={() => window.print()}>🖨 Print</button>
          {isAdmin && bill.status === 'active' && (
            <>
              <button className="btn-outline" onClick={() => setShowEdit(true)}>Edit Amount</button>
              <button className="btn-danger" onClick={() => setShowCancel(true)}>Cancel Bill</button>
            </>
          )}
        </div>
      </div>

      {bill.status === 'cancelled' && (
        <div className="no-print rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          This bill was cancelled{bill.cancelled_at ? ` on ${formatDate(bill.cancelled_at)}` : ''}. Reason: {bill.cancel_reason}
        </div>
      )}

      <div className={`mx-auto card ${tpl.widthClass} ${tpl.fontClass} print:border-0 print:shadow-none p-6`} id="invoice-print-area">
        <div className="mb-3 text-center">
          <div className={`font-bold text-brand-magenta ${isThermal ? 'text-sm' : 'text-xl'}`}>{settings.company_name_ta || 'அல்கியாமா கோல்டு பிரைவேட் லிமிடெட்'}</div>
          {!isThermal && <div className="font-semibold">{settings.company_name}</div>}
          <div className="text-[0.85em] text-gray-500">CIN: {settings.company_cin}</div>
          <div className="text-[0.85em] text-gray-500">{bill.branch_name} — {bill.branch_phone}</div>
          {bill.status === 'cancelled' && <div className="mt-1 font-bold text-red-600">CANCELLED</div>}
        </div>

        <div className="mb-3 flex justify-between border-y py-1 text-[0.9em]">
          <span>Bill No: <b>{bill.bill_no}</b></span>
          <span>Date: <b>{formatDate(bill.bill_date)}</b></span>
        </div>

        <div className={`mb-3 grid ${isThermal ? 'grid-cols-1' : 'grid-cols-2'} gap-x-4 gap-y-1`}>
          <div><span className="text-gray-500">பெயர் (Name):</span> {bill.customer_name}</div>
          <div><span className="text-gray-500">AQG No:</span> {bill.aqg_no}</div>
          <div><span className="text-gray-500">தொழில் (Occupation):</span> {bill.occupation || '—'}</div>
          <div><span className="text-gray-500">பிறந்த தேதி (DOB):</span> {bill.dob ? formatDate(bill.dob) : '—'}</div>
          <div className={isThermal ? '' : 'col-span-2'}><span className="text-gray-500">முகவரி (Address):</span> {bill.customer_address || '—'}</div>
          <div><span className="text-gray-500">அலைபேசி (Mobile):</span> {bill.customer_mobile}</div>
          <div><span className="text-gray-500">மின்னஞ்சல் (Email):</span> {bill.customer_email || '—'}</div>
          <div><span className="text-gray-500">அடையாள அத்தாட்சி:</span> {bill.id_proof_type ? `${bill.id_proof_type}: ${bill.id_proof_number}` : '—'}</div>
          <div><span className="text-gray-500">முகவரி அத்தாட்சி:</span> {bill.address_proof_type ? `${bill.address_proof_type}: ${bill.address_proof_number}` : '—'}</div>
        </div>

        {!isThermal && (bill.nominee_name || bill.nominee_phone) && (
          <div className="mb-3 border-t pt-2 text-[0.9em]">
            <div className="mb-1 font-semibold text-gray-600">நாமினி விவரம் (Nominee)</div>
            <div className="grid grid-cols-2 gap-x-4">
              <div>பெயர்: {bill.nominee_name || '—'}</div>
              <div>உறவு: {bill.nominee_relation || '—'}</div>
              <div>தொலைபேசி: {bill.nominee_phone || '—'}</div>
              <div>முகவரி: {bill.nominee_address || '—'}</div>
            </div>
          </div>
        )}

        <table className="w-full border-t text-[0.9em]">
          <thead>
            <tr className="border-b text-left">
              <th className="py-1">Item</th><th>Purity</th>{!isThermal && <th>HM</th>}
              <th>Gross</th><th>Stone</th><th>Net</th><th>Rate</th><th>Amount</th>
            </tr>
          </thead>
          <tbody>
            {bill.items.map((it) => (
              <tr key={it.id} className="border-b border-dotted">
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

        <div className="mt-2 flex justify-between font-semibold">
          <span>மொத்த எடை (Total Net Wt): {formatWeight(bill.total_net_weight)}</span>
          <span>Calculated: {formatINR(bill.calculated_total)}</span>
        </div>
        <div className="mt-1 flex justify-between text-lg font-bold">
          <span>சரியான தொகை (Final Amount)</span>
          <span>{bill.final_amount_formatted}</span>
        </div>
        <div className="text-[0.85em] italic text-gray-500">({bill.final_amount_words})</div>

        <div className="mt-4 rounded border-2 border-dashed border-brand-magenta p-3 text-[0.85em]">
          <div className="mb-1 text-center font-semibold">உறுதி ஆவணம்</div>
          <p>
            ……………………………… ஆகிய நான், அல்கியாமா கோல்டு நிறுவனத்தில், எனக்கு சொந்தமான தங்க நகையின் மொத்த எடை{' '}
            <b>{formatWeight(bill.total_net_weight)}</b>, இதை இன்றைய மார்க்கெட் மதிப்பிற்கு ரூ.{' '}
            <b>{bill.final_amount_formatted}</b> என உறுதி அளிக்கிறேன்.
          </p>
          <div className="mt-6 flex items-end justify-between">
            <div className="h-12 w-20 border text-center text-[0.7em] text-gray-400">Revenue<br />Stamp Rs.1/-</div>
            <div className="text-center">
              <div className="mb-6">{bill.customer_name}</div>
              <div className="border-t pt-1">நகை விற்பவரின் கையொப்பம்</div>
            </div>
          </div>
        </div>

        {!isThermal && (
          <div className="mt-6 break-before-page whitespace-pre-line text-[0.75em] leading-relaxed text-gray-600">
            <div className="mb-2 text-center font-semibold">நகை விற்க நிபந்தனைகள்</div>
            {settings.terms_text}
          </div>
        )}
      </div>

      {showEdit && <AmountEditModal bill={bill} onClose={() => setShowEdit(false)} onSaved={() => { setShowEdit(false); load() }} />}
      {showCancel && <CancelModal bill={bill} onClose={() => setShowCancel(false)} onSaved={() => { setShowCancel(false); load() }} />}
    </div>
  )
}
