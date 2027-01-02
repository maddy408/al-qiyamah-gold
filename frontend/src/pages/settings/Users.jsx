import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'

const empty = { name: '', username: '', password: '', role: 'manager', branch_id: '' }

export default function Users({ embedded = false }) {
  const [users, setUsers] = useState([])
  const [branches, setBranches] = useState([])
  const [form, setForm] = useState(empty)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function load() {
    api.get('/users').then((res) => setUsers(res.users))
    api.get('/branches').then((res) => setBranches(res.branches))
  }
  useEffect(load, [])

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess('')
    try {
      await api.post('/users', { ...form, branch_id: form.role === 'admin' ? null : Number(form.branch_id) })
      setForm(empty)
      setSuccess('User created.')
      load()
    } catch (err) {
      setError(err.message)
    }
  }

  async function toggleActive(u) {
    await api.put(`/users/${u.id}`, { is_active: u.is_active ? 0 : 1 })
    load()
  }

  const content = (
    <div className="space-y-6">
      <div className="overflow-x-auto">
        <table className="table-base table-cards">
          <thead>
            <tr>
              <th>Name</th>
              <th>Username</th>
              <th>Role</th>
              <th>Branch</th>
              <th>Active</th>
              <th>Last Login</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#FFF9FC]">
                <td data-label="Name" className="font-medium text-[#111827]">{u.name}</td>
                <td data-label="Username" className="font-mono text-xs text-[#4B5563]">{u.username}</td>
                <td data-label="Role" className="capitalize">{u.role}</td>
                <td data-label="Branch" className="text-[#4B5563]">{u.branch_name || '—'}</td>
                <td data-label="Active">{u.is_active ? 'Yes' : 'No'}</td>
                <td data-label="Last Login" className="text-xs text-[#6B7280]">{u.last_login_at || '—'}</td>
                <td className="card-actions text-right">
                  <button
                    type="button"
                    className="font-medium text-brand-magenta hover:underline cursor-pointer"
                    onClick={() => toggleActive(u)}
                  >
                    {u.is_active ? 'Disable' : 'Enable'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleSubmit} className="border-t border-[#F5DCE8] pt-5 space-y-4">
        <h3 className="text-sm font-semibold text-[#111827]">Add User</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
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
            <label className="label">Username</label>
            <input
              className="input"
              value={form.username}
              onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Password</label>
            <input
              type="password"
              className="input"
              minLength={8}
              value={form.password}
              onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
              required
            />
          </div>
          <div>
            <label className="label">Role</label>
            <select
              className="input"
              value={form.role}
              onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
            >
              <option value="manager">Branch Manager</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {form.role === 'manager' && (
            <div>
              <label className="label">Branch</label>
              <select
                className="input"
                value={form.branch_id}
                onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))}
                required
              >
                <option value="">Select branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </div>
          )}
        </div>
        {error && <div className="rounded-lg bg-red-50 px-3.5 py-2 text-sm text-red-700">{error}</div>}
        {success && <div className="rounded-lg bg-emerald-50 px-3.5 py-2 text-sm text-emerald-700">{success}</div>}
        <div className="flex justify-end pt-1">
          <button className="btn-primary px-5 py-2">Add User</button>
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
        <h1 className="text-xl font-semibold text-[#111827]">Users</h1>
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
