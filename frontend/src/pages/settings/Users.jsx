import { useEffect, useState } from 'react'
import { api } from '../../api/client'

const empty = { name: '', username: '', password: '', role: 'manager', branch_id: '' }

export default function Users() {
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

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">Users</h1>

      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>Name</th><th>Username</th><th>Role</th><th>Branch</th><th>Active</th><th>Last Login</th><th></th></tr></thead>
          <tbody>
            {users.map((u) => (
              <tr key={u.id}>
                <td>{u.name}</td><td>{u.username}</td><td>{u.role}</td><td>{u.branch_name || '—'}</td>
                <td>{u.is_active ? 'Yes' : 'No'}</td><td>{u.last_login_at || '—'}</td>
                <td><button className="text-brand-magenta hover:underline" onClick={() => toggleActive(u)}>{u.is_active ? 'Disable' : 'Enable'}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <form onSubmit={handleSubmit} className="card max-w-xl space-y-4 p-6">
        <h2 className="font-semibold">Add User</h2>
        <div className="grid grid-cols-2 gap-4">
          <div><label className="label">Name</label><input className="input" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} required /></div>
          <div><label className="label">Username</label><input className="input" value={form.username} onChange={(e) => setForm((f) => ({ ...f, username: e.target.value }))} required /></div>
          <div><label className="label">Password</label><input type="password" className="input" minLength={8} value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} required /></div>
          <div>
            <label className="label">Role</label>
            <select className="input" value={form.role} onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}>
              <option value="manager">Branch Manager</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          {form.role === 'manager' && (
            <div>
              <label className="label">Branch</label>
              <select className="input" value={form.branch_id} onChange={(e) => setForm((f) => ({ ...f, branch_id: e.target.value }))} required>
                <option value="">Select branch</option>
                {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
              </select>
            </div>
          )}
        </div>
        {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
        {success && <div className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">{success}</div>}
        <button className="btn-primary">Add User</button>
      </form>
    </div>
  )
}
