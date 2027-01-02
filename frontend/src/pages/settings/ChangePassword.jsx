import { useState } from 'react'
import { Link } from 'react-router-dom'
import { api, getToken } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { updateOfflinePassword } from '../../offline/auth'

export default function ChangePassword({ embedded = false }) {
  const { user } = useAuth()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSuccess(false)
    setSaving(true)
    try {
      await api.post('/auth/change-password', { current_password: currentPassword, new_password: newPassword })
      if (user?.username) {
        await updateOfflinePassword({
          username: user.username,
          newPassword,
          token: getToken(),
          user,
        }).catch(() => {})
      }
      setSuccess(true)
      setCurrentPassword('')
      setNewPassword('')
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const formContent = (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <label className="label">Current Password</label>
          <input
            type="password"
            className="input"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="label">New Password</label>
          <input
            type="password"
            className="input"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            minLength={8}
            required
          />
        </div>
      </div>

      {error && <div className="rounded-lg bg-red-50 px-3.5 py-2 text-sm text-red-700">{error}</div>}
      {success && <div className="rounded-lg bg-emerald-50 px-3.5 py-2 text-sm text-emerald-700">Password changed.</div>}

      <div className="flex justify-end pt-1">
        <button className="btn-primary px-5 py-2" disabled={saving}>
          {saving ? 'Saving…' : 'Change Password'}
        </button>
      </div>
    </form>
  )

  if (embedded) {
    return formContent
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2D3E2] pb-3">
        <h1 className="text-xl font-semibold text-[#111827]">Change Password</h1>
        <Link to="/settings" className="text-sm font-medium text-brand-magenta hover:underline">
          ← Back to Settings
        </Link>
      </div>
      <div className="rounded-2xl border border-[#F5DCE8] bg-white p-4 sm:p-6">
        {formContent}
      </div>
    </div>
  )
}
