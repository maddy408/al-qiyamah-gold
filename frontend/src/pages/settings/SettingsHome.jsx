import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'

export default function SettingsHome() {
  const { isAdmin } = useAuth()
  const [form, setForm] = useState({ terms_text: '', id_proof_types: '', address_proof_types: '' })
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api.get('/settings').then((res) => setForm((f) => ({ ...f, ...res.settings })))
  }, [])

  async function saveGlobal(key) {
    setSaving(true)
    setSaved(false)
    try {
      await api.post('/settings', { key, value: form[key], scope: 'global' })
      setSaved(true)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-3xl space-y-6">
      <h1 className="text-xl font-semibold">Settings</h1>

      <div className="card p-5">
        <h2 className="mb-2 font-semibold">Account</h2>
        <Link to="/settings/change-password" className="text-brand-magenta hover:underline">Change my password</Link>
      </div>

      {isAdmin && (
        <>
          <div className="card flex flex-wrap gap-4 p-5">
            <Link to="/settings/branches" className="btn-outline">Manage Branches</Link>
            <Link to="/settings/users" className="btn-outline">Manage Users</Link>
            <Link to="/settings/audit-log" className="btn-outline">View Audit Log</Link>
          </div>

          <div className="card space-y-4 p-5">
            <h2 className="font-semibold">ID / Address Proof Types <span className="text-xs font-normal text-gray-400">(comma-separated, shown on Customer & Bill forms)</span></h2>
            <div>
              <label className="label">ID Proof Types</label>
              <input className="input" value={form.id_proof_types} onChange={(e) => setForm((f) => ({ ...f, id_proof_types: e.target.value }))} />
              <button className="btn-outline mt-2 !py-1 text-sm" onClick={() => saveGlobal('id_proof_types')}>Save</button>
            </div>
            <div>
              <label className="label">Address Proof Types</label>
              <input className="input" value={form.address_proof_types} onChange={(e) => setForm((f) => ({ ...f, address_proof_types: e.target.value }))} />
              <button className="btn-outline mt-2 !py-1 text-sm" onClick={() => saveGlobal('address_proof_types')}>Save</button>
            </div>
          </div>

          <div className="card space-y-2 p-5">
            <h2 className="font-semibold">Sale Terms (நகை விற்க நிபந்தனைகள்) <span className="text-xs font-normal text-gray-400">— printed on page 2 of every invoice</span></h2>
            <p className="text-xs text-amber-600">Please proofread this text — it was transcribed from the printed form and should be verified by the client.</p>
            <textarea className="input font-mono" rows={14} value={form.terms_text} onChange={(e) => setForm((f) => ({ ...f, terms_text: e.target.value }))} />
            <button className="btn-primary !py-1.5 text-sm" disabled={saving} onClick={() => saveGlobal('terms_text')}>{saving ? 'Saving…' : 'Save Terms'}</button>
          </div>

          {saved && <div className="text-sm text-green-600">Saved.</div>}
        </>
      )}
    </div>
  )
}
