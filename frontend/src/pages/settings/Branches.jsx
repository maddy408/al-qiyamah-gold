import { useEffect, useState } from 'react'
import { api } from '../../api/client'

const empty = { code: '', name: '', name_ta: '', address: '', phone: '', is_main: false, default_print_size: 'A4' }

export default function Branches() {
  const [branches, setBranches] = useState([])
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [error, setError] = useState('')

  function load() {
    api.get('/branches').then((res) => setBranches(res.branches))
  }
  useEffect(load, [])

  function edit(b) {
    setEditingId(b.id)
    setForm({ ...b, is_main: Boolean(b.is_main) })
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    try {
      if (editingId) {
        await api.put(`/branches/${editingId}`, form)
      } else {
        await api.post('/branches', form)
      }
      setForm(empty)
      setEditingId(null)
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Branches</h1>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Code</th><th>Name</th><th>Phone</th><th>Print Size</th><th>Main</th><th>Active</th><th></th></tr></thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id}>
                <td>{b.code}</td><td>{b.name}</td><td>{b.phone}</td><td>{b.default_print_size}</td>
                <td>{b.is_main ? 'Yes' : ''}</td><td>{b.is_active ? 'Yes' : 'No'}</td>
                <td><button className="text-brand-magenta hover:underline" onClick={() => edit(b)}>Edit</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleSubmit} className="card max-w-xl space-y-4 p-6">
        <h2 className="font-semibold">{editingId ? 'Edit Branch' : 'Add Branch'}</h2>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Code</label>
            <input className="input" value={form.code} disabled={Boolean(editingId)} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))} required />
          </div>
          <div>
            <label className="label">Name</label>
            <input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required />
          </div>
          <div>
            <label className="label">Tamil Name</label>
            <input className="input" value={form.name_ta || ''} onChange={(e) => setForm((f) => ({ ...f, name_ta: e.target.value }))} />
          </div>
          <div>
            <label className="label">Phone</label>
            <input className="input" value={form.phone || ''} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} />
          </div>
          <div className="col-span-2">
            <label className="label">Address</label>
            <textarea className="input" rows={2} value={form.address || ''} onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))} />
          </div>
          <div>
            <label className="label">Default Print Size</label>
            <select className="input" value={form.default_print_size} onChange={(e) => setForm((f) => ({ ...f, default_print_size: e.target.value }))}>
              <option value="A4">A4</option>
              <option value="A5">A5</option>
              <option value="THERMAL_80">Thermal 80mm</option>
              <option value="THERMAL_58">Thermal 58mm</option>
            </select>
          </div>
          <div className="flex items-end gap-2">
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_main} onChange={(e) => setForm((f) => ({ ...f, is_main: e.target.checked }))} /> Main / Head Office</label>
          </div>
        </div>
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        <div className="flex gap-2">
          <button className="btn-primary">{editingId ? 'Save Changes' : 'Add Branch'}</button>
          {editingId && <button type="button" className="btn-outline" onClick={() => { setEditingId(null); setForm(empty) }}>Cancel</button>}
        </div>
      </form>
    </div>
  )
}
