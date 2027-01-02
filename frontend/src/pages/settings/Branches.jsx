import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { getDb } from '../../offline/db'

const empty = { code: '', name: '', name_ta: '', address: '', phone: '', is_main: false, default_print_size: 'A4' }

export default function Branches({ embedded = false }) {
  const [branches, setBranches] = useState([])
  const [form, setForm] = useState(empty)
  const [editingId, setEditingId] = useState(null)
  const [offline, setOffline] = useState(false)
  const [error, setError] = useState('')

  function load() {
    api
      .get('/branches')
      .then((res) => {
        setOffline(false)
        setBranches(res.branches)
      })
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          setOffline(true)
          const db = await getDb()
          setBranches(await db.getAll('branches'))
        }
      })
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

  const content = (
    <div className="space-y-6">
      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached branches. Adding or editing branches requires an internet connection.
        </div>
      )}
      <div className="overflow-x-auto">
        <table className="table-base table-cards">
          <thead>
            <tr>
              <th>Code</th>
              <th>Name</th>
              <th>Phone</th>
              <th>Print Size</th>
              <th>Main</th>
              <th>Active</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {branches.map((b) => (
              <tr key={b.id} className="hover:bg-[#FFF9FC]">
                <td data-label="Code" className="font-mono text-xs font-medium text-[#111827]">{b.code}</td>
                <td data-label="Name" className="font-medium text-[#111827]">{b.name}</td>
                <td data-label="Phone" className="text-[#4B5563]">{b.phone || '—'}</td>
                <td data-label="Print Size">{b.default_print_size}</td>
                <td data-label="Main">{b.is_main ? 'Yes' : ''}</td>
                <td data-label="Active">{b.is_active ? 'Yes' : 'No'}</td>
                <td className="card-actions text-right">
                  <button
                    type="button"
                    className="font-medium text-brand-magenta hover:underline cursor-pointer"
                    onClick={() => edit(b)}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[#F5DCE8] pt-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827]">
          {editingId ? 'Edit Branch' : 'Add Branch'}
        </h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="label">Code</label>
            <input
              className="input"
              value={form.code}
              disabled={Boolean(editingId)}
              onChange={(e) => setForm((f) => ({ ...f, code: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Name</label>
            <input
              className="input"
              value={form.name}
              onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Tamil Name</label>
            <input
              className="input"
              value={form.name_ta || ''}
              onChange={(e) => setForm((f) => ({ ...f, name_ta: e.target.value }))}
            />
          </div>
          <div>
            <label className="label">Phone</label>
            <input
              className="input"
              value={form.phone || ''}
              onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="label">Address</label>
            <input
              className="input"
              value={form.address || ''}
              onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
            />
          </div>
          <div>
            <label className="label">Default Print Size</label>
            <select
              className="input"
              value={form.default_print_size}
              onChange={(e) => setForm((f) => ({ ...f, default_print_size: e.target.value }))}
            >
              <option value="A4">A4</option>
              <option value="A5">A5</option>
              <option value="THERMAL_80">Thermal 80mm</option>
              <option value="THERMAL_58">Thermal 58mm</option>
            </select>
          </div>
          <div className="flex items-end pb-2">
            <label className="flex items-center gap-2 text-sm text-[#374151] cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_main}
                onChange={(e) => setForm((f) => ({ ...f, is_main: e.target.checked }))}
              />
              <span>Main / Head Office</span>
            </label>
          </div>
        </div>
        {error && <div className="rounded-lg bg-red-50 px-3.5 py-2 text-sm text-red-700">{error}</div>}
        <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
          {editingId && (
            <button
              type="button"
              className="btn-outline"
              onClick={() => {
                setEditingId(null)
                setForm(empty)
              }}
            >
              Cancel
            </button>
          )}
          <button className="btn-primary px-5 py-2">
            {editingId ? 'Save Changes' : 'Add Branch'}
          </button>
        </div>
      </form>
    </div>
  )

  if (embedded) {
    return content
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2D3E2] pb-3">
        <h1 className="text-xl font-semibold text-[#111827]">Branches</h1>
        <Link to="/settings" className="text-sm font-medium text-brand-magenta hover:underline">
          ← Back to Settings
        </Link>
      </div>
      <div className="rounded-2xl border border-[#F5DCE8] bg-white p-4 sm:p-6">
        {content}
      </div>
    </div>
  )
}
