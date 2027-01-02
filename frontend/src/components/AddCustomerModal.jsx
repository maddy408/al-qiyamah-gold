import { useState } from 'react'
import { api, ApiError } from '../api/client'
import { lookupCustomerByMobile } from '../api/customers'
import { queueOfflineCustomerCreate } from '../offline/sync'
import { useSettings, csvList } from '../hooks/useSettings'

const emptyForm = {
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

export default function AddCustomerModal({ open, onClose, onCreated }) {
  const { settings } = useSettings()
  const [form, setForm] = useState(emptyForm)
  const [photo, setPhoto] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  if (!open) return null

  const idTypes = csvList(settings.id_proof_types)
  const addrTypes = csvList(settings.address_proof_types)

  function setField(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    e.stopPropagation()
    setError('')

    if (!form.name.trim()) return setError('Customer name is required')
    if (!/^[0-9]{10}$/.test(form.mobile)) return setError('Mobile number must be 10 digits')

    setSaving(true)
    try {
      const existing = await lookupCustomerByMobile(form.mobile)
      if (existing) {
        setError(`A customer with mobile ${form.mobile} already exists (${existing.aqg_no} — ${existing.name})`)
        setSaving(false)
        return
      }
      let created
      try {
        const fd = new FormData()
        Object.entries(form).forEach(([k, v]) => fd.append(k, v ?? ''))
        if (photo) fd.append('photo', photo)
        const res = await api.postForm('/customers', fd)
        created = { ...form, id: res.id, aqg_no: res.aqg_no }
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          const queued = await queueOfflineCustomerCreate(form)
          created = queued.customer
        } else {
          throw err
        }
      }
      setForm(emptyForm)
      setPhoto(null)
      onCreated(created)
    } catch (err) {
      setError(err.message || 'Failed to save customer')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-3 sm:p-4 backdrop-blur-[2px]">
      <div className="w-full max-w-3xl overflow-hidden rounded-2xl border border-[#F5DCE8] bg-white shadow-[0_20px_50px_rgba(180,20,90,0.2)]">
        {/* Modal Header */}
        <div
          className="flex items-center justify-between px-6 py-4 text-white"
          style={{ background: 'linear-gradient(90deg, #C8045D 0%, #E6096F 60%, #FF2E8B 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="currentColor">
              <path d="M5.25 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM2.25 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM18.75 7.5a.75.75 0 0 0-1.5 0v2.25H15a.75.75 0 0 0 0 1.5h2.25v2.25a.75.75 0 0 0 1.5 0v-2.25H21a.75.75 0 0 0 0-1.5h-2.25V7.5Z" />
            </svg>
            <h2 className="text-base font-semibold">Add New Customer</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1 text-white/80 hover:bg-white/15 hover:text-white cursor-pointer"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        {/* Modal Body */}
        <form onSubmit={handleSubmit} className="max-h-[80dvh] space-y-4 overflow-y-auto p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="label">Name (பெயர்) *</label>
              <input className="input" value={form.name} onChange={(e) => setField('name', e.target.value)} required />
            </div>
            <div>
              <label className="label">Mobile (அலைபேசி எண்) *</label>
              <input
                className="input"
                maxLength={10}
                value={form.mobile}
                onChange={(e) => setField('mobile', e.target.value.replace(/\D/g, ''))}
                required
              />
            </div>
            <div>
              <label className="label">Occupation (தொழில்)</label>
              <input className="input" value={form.occupation} onChange={(e) => setField('occupation', e.target.value)} />
            </div>
            <div>
              <label className="label">Date of Birth (பிறந்த தேதி)</label>
              <input type="date" className="input" value={form.dob} onChange={(e) => setField('dob', e.target.value)} />
            </div>
            <div>
              <label className="label">Email (மின்னஞ்சல்)</label>
              <input type="email" className="input" value={form.email} onChange={(e) => setField('email', e.target.value)} />
            </div>
            <div>
              <label className="label">Photo</label>
              <input type="file" accept="image/*" className="input !py-1.5 text-xs" onChange={(e) => setPhoto(e.target.files[0])} />
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <label className="label">Address (முகவரி)</label>
              <textarea className="input" rows={2} value={form.address} onChange={(e) => setField('address', e.target.value)} />
            </div>
            <div>
              <label className="label">ID Proof Type</label>
              <select className="input" value={form.id_proof_type} onChange={(e) => setField('id_proof_type', e.target.value)}>
                <option value="">Select</option>
                {idTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">ID Proof Number</label>
              <input className="input" value={form.id_proof_number} onChange={(e) => setField('id_proof_number', e.target.value)} />
            </div>
            <div>
              <label className="label">Address Proof Type</label>
              <select className="input" value={form.address_proof_type} onChange={(e) => setField('address_proof_type', e.target.value)}>
                <option value="">Select</option>
                {addrTypes.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="label">Address Proof Number</label>
              <input className="input" value={form.address_proof_number} onChange={(e) => setField('address_proof_number', e.target.value)} />
            </div>
          </div>

          {error && <div className="rounded-xl bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</div>}

          <div className="flex justify-end gap-2.5 border-t border-[#F7E5EE] pt-4">
            <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save & Select Customer'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
