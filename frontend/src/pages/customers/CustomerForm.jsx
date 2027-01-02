import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { lookupCustomerByMobile } from '../../api/customers'
import { getDb } from '../../offline/db'
import { queueOfflineCustomerCreate, queueOfflineCustomerUpdate } from '../../offline/sync'
import { useSettings, csvList } from '../../hooks/useSettings'

const empty = {
  name: '', occupation: '', dob: '', address: '', mobile: '', email: '',
  id_proof_type: '', id_proof_number: '', address_proof_type: '', address_proof_number: '',
}

export default function CustomerForm() {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { settings } = useSettings()
  const [form, setForm] = useState(empty)
  const [photo, setPhoto] = useState(null)
  const [customerPhoto, setCustomerPhoto] = useState(null)
  const [jewelleryPhoto, setJewelleryPhoto] = useState(null)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isEdit) {
      const loadFromCache = async () => {
        const db = await getDb()
        const c = await db.get('customers', Number(id))
        if (c) {
          const next = { ...empty }
          for (const k of Object.keys(empty)) {
            next[k] = c[k] ?? ''
          }
          setForm(next)
        }
      }
      if (Number(id) < 0) {
        loadFromCache()
        return
      }
      api
        .get(`/customers/${id}`)
        .then((res) => {
          const c = res.customer || {}
          const next = { ...empty }
          for (const k of Object.keys(empty)) {
            next[k] = c[k] ?? ''
          }
          setForm(next)
        })
        .catch(async (err) => {
          if (err instanceof ApiError && err.status === 0) {
            await loadFromCache()
          }
        })
    }
  }, [id, isEdit])

  function set(field, value) {
    setForm((f) => ({ ...f, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')

    if (!form.name.trim()) {
      setError('Customer name is required')
      return
    }
    if (!/^[0-9]{10}$/.test(form.mobile)) {
      setError('Mobile number must be 10 digits')
      return
    }

    setSaving(true)
    try {
      const existing = await lookupCustomerByMobile(form.mobile)
      if (existing && Number(existing.id) !== Number(id)) {
        setError(`A customer with mobile ${form.mobile} already exists (${existing.aqg_no} — ${existing.name})`)
        setSaving(false)
        return
      }

      if (isEdit) {
        // PHP doesn't populate $_POST/$_FILES for multipart PUT bodies, so edits
        // go as plain JSON over PUT, followed by photo upload if any new photos were chosen.
        try {
          await api.put(`/customers/${id}`, form)
          if (customerPhoto || jewelleryPhoto) {
            const pfd = new FormData()
            if (customerPhoto) pfd.append('customer_photo', customerPhoto)
            if (jewelleryPhoto) pfd.append('jewellery_photo', jewelleryPhoto)
            await api.postForm(`/customers/${id}/photos`, pfd)
          }
        } catch (err) {
          if (err instanceof ApiError && err.status === 0) {
            await queueOfflineCustomerUpdate(id, form)
          } else {
            throw err
          }
        }
        navigate(`/customers/${id}`)
      } else {
        try {
          const fd = new FormData()
          Object.entries(form).forEach(([k, v]) => fd.append(k, v ?? ''))
          if (photo) fd.append('photo', photo)
          if (customerPhoto) fd.append('customer_photo', customerPhoto)
          if (jewelleryPhoto) fd.append('jewellery_photo', jewelleryPhoto)
          const res = await api.postForm('/customers', fd)
          navigate(`/customers/${res.id}`)
        } catch (err) {
          if (err instanceof ApiError && err.status === 0) {
            const { customer: localCust } = await queueOfflineCustomerCreate(form)
            navigate(`/customers/${localCust.id}`)
          } else {
            throw err
          }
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

  return (
    <div className="max-w-2xl space-y-4">
      <h1 className="text-xl font-semibold">{isEdit ? 'Edit Customer' : 'Add Customer'}</h1>
      <form onSubmit={handleSubmit} className="card space-y-4 p-4 sm:p-6">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="label">Name (பெயர்) *</label>
            <input className="input" value={form.name} onChange={(e) => set('name', e.target.value)} required />
          </div>
          <div>
            <label className="label">Mobile (அலைபேசி எண்) *</label>
            <input className="input" value={form.mobile} onChange={(e) => set('mobile', e.target.value)} maxLength={10} required />
          </div>
          <div>
            <label className="label">Occupation (தொழில்)</label>
            <input className="input" value={form.occupation} onChange={(e) => set('occupation', e.target.value)} />
          </div>
          <div>
            <label className="label">Date of Birth (பிறந்த தேதி)</label>
            <input type="date" className="input" value={form.dob || ''} onChange={(e) => set('dob', e.target.value)} />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address (முகவரி)</label>
            <textarea className="input" rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} />
          </div>
          <div>
            <label className="label">Email (மின்னஞ்சல்)</label>
            <input type="email" className="input" value={form.email} onChange={(e) => set('email', e.target.value)} />
          </div>
          <div className="hidden sm:block" />
          <div>
            <label className="label">ID Proof Type</label>
            <select className="input" value={form.id_proof_type} onChange={(e) => set('id_proof_type', e.target.value)}>
              <option value="">Select</option>
              {idTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">ID Proof Number</label>
            <input className="input" value={form.id_proof_number} onChange={(e) => set('id_proof_number', e.target.value)} />
          </div>
          <div>
            <label className="label">Address Proof Type</label>
            <select className="input" value={form.address_proof_type} onChange={(e) => set('address_proof_type', e.target.value)}>
              <option value="">Select</option>
              {addrTypes.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label className="label">Address Proof Number</label>
            <input className="input" value={form.address_proof_number} onChange={(e) => set('address_proof_number', e.target.value)} />
          </div>
          <div>
            <label className="label">Customer Photo</label>
            <input type="file" accept="image/*" className="max-sm:w-full max-sm:text-sm" onChange={(e) => setCustomerPhoto(e.target.files[0])} />
          </div>
          <div>
            <label className="label">Jewellery Photo</label>
            <input type="file" accept="image/*" className="max-sm:w-full max-sm:text-sm" onChange={(e) => setJewelleryPhoto(e.target.files[0])} />
          </div>
          {!isEdit && (
            <div className="sm:col-span-2">
              <label className="label">ID Proof / Other Photo</label>
              <input type="file" accept="image/*" className="max-sm:w-full max-sm:text-sm" onChange={(e) => setPhoto(e.target.files[0])} />
            </div>
          )}
        </div>

        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="flex gap-2">
          <button className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
          <button type="button" className="btn-outline" onClick={() => navigate(-1)}>Cancel</button>
        </div>
      </form>
    </div>
  )
}
