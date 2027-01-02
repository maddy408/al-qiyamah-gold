import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { useAuth } from '../../context/AuthContext'
import { getOfflineSettings } from '../../offline/cache'
import ChangePassword from './ChangePassword'
import Branches from './Branches'
import Users from './Users'
import AuditLog from './AuditLog'

export default function SettingsHome() {
  const { isAdmin, user, isOfflineSession } = useAuth()
  const [activeTab, setActiveTab] = useState('account')
  const [form, setForm] = useState({ terms_text: '', id_proof_types: '', address_proof_types: '' })
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => setForm((f) => ({ ...f, ...res.settings })))
      .catch(async () => {
        const cached = await getOfflineSettings()
        if (cached) setForm((f) => ({ ...f, ...cached }))
      })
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

  const tabs = [
    { id: 'account', label: 'Account' },
    ...(isAdmin
      ? [
          { id: 'branches', label: 'Branches' },
          { id: 'users', label: 'Users' },
          { id: 'audit-log', label: 'Audit Log' },
        ]
      : []),
  ]

  const currentTab = tabs.some((t) => t.id === activeTab) ? activeTab : 'account'

  return (
    <div className="w-full space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[22px] font-bold tracking-tight text-[#111827]">Settings</h1>
          <p className="text-[13px] text-[#6B7280]">
            Manage account security, branches, users, proof types, and invoice sale terms
          </p>
        </div>
        {saved && (
          <span className="rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1 text-xs font-medium text-emerald-700">
            Saved.
          </span>
        )}
      </div>

      {/* Tabbed Section: Account, Branches, Users, Audit Log */}
      <section className="rounded-2xl border border-[#F5DCE8] bg-white shadow-[0_4px_20px_rgba(180,20,90,0.04)]">
        <div className="flex flex-wrap items-center gap-1 border-b border-[#F2D3E2] px-6 pt-3">
          {tabs.map((tab) => {
            const isActive = currentTab === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors cursor-pointer ${
                  isActive
                    ? 'border-brand-magenta font-semibold text-brand-magenta'
                    : 'border-transparent font-medium text-[#4B5563] hover:border-[#F2D3E2] hover:text-brand-magenta'
                }`}
              >
                {tab.label}
              </button>
            )
          })}
        </div>

        <div className="p-4 sm:p-6">
          {currentTab === 'account' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#F5DCE8] pb-4">
                <div>
                  <h2 className="text-base font-semibold text-[#111827]">Account</h2>
                  <p className="text-xs text-[#6B7280]">
                    Signed in as <span className="font-medium text-[#374151]">{user?.name || (isAdmin ? 'Admin' : 'Branch Manager')}</span> ({isAdmin ? 'Admin' : 'Branch Manager'})
                    {isOfflineSession && (
                      <span className="ml-2 inline-flex items-center rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                        Offline Login
                      </span>
                    )}
                  </p>
                </div>
              </div>
              <ChangePassword embedded />
            </div>
          )}

          {isAdmin && currentTab === 'branches' && <Branches embedded />}
          {isAdmin && currentTab === 'users' && <Users embedded />}
          {isAdmin && currentTab === 'audit-log' && <AuditLog embedded />}
        </div>
      </section>

      {isAdmin && (
        <>
          {/* ID / Address Proof Types Section */}
          <section className="rounded-2xl border border-[#F5DCE8] bg-white p-4 sm:p-6 shadow-[0_4px_20px_rgba(180,20,90,0.04)]">
            <div className="border-b border-[#F5DCE8] pb-3.5">
              <h2 className="text-base font-semibold text-[#111827]">
                ID / Address Proof Types
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Comma-separated values shown on Customer &amp; Bill forms
              </p>
            </div>

            <div className="divide-y divide-[#F7E5EE]">
              <div className="grid grid-cols-1 gap-3 py-4 sm:grid-cols-12 sm:items-center">
                <label className="text-sm font-medium text-[#374151] sm:col-span-3">
                  ID Proof Types
                </label>
                <div className="sm:col-span-7">
                  <input
                    className="input"
                    value={form.id_proof_types}
                    onChange={(e) => setForm((f) => ({ ...f, id_proof_types: e.target.value }))}
                  />
                </div>
                <div className="flex sm:col-span-2 sm:justify-end">
                  <button
                    className="btn-outline w-full sm:w-auto"
                    disabled={saving}
                    onClick={() => saveGlobal('id_proof_types')}
                  >
                    Save
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 pt-4 sm:grid-cols-12 sm:items-center">
                <label className="text-sm font-medium text-[#374151] sm:col-span-3">
                  Address Proof Types
                </label>
                <div className="sm:col-span-7">
                  <input
                    className="input"
                    value={form.address_proof_types}
                    onChange={(e) => setForm((f) => ({ ...f, address_proof_types: e.target.value }))}
                  />
                </div>
                <div className="flex sm:col-span-2 sm:justify-end">
                  <button
                    className="btn-outline w-full sm:w-auto"
                    disabled={saving}
                    onClick={() => saveGlobal('address_proof_types')}
                  >
                    Save
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Sale Terms Section */}
          <section className="rounded-2xl border border-[#F5DCE8] bg-white p-4 sm:p-6 shadow-[0_4px_20px_rgba(180,20,90,0.04)] space-y-4">
            <div className="border-b border-[#F5DCE8] pb-3.5">
              <h2 className="text-base font-semibold text-[#111827]">
                Sale Terms (நகை விற்க நிபந்தனைகள்)
              </h2>
              <p className="mt-0.5 text-xs text-[#6B7280]">
                Printed on page 2 of every invoice
              </p>
            </div>

            <p className="text-xs text-amber-700">
              Please proofread this text — it was transcribed from the printed form and should be verified by the client.
            </p>

            <textarea
              className="input font-mono text-[13px] leading-relaxed"
              rows={14}
              value={form.terms_text}
              onChange={(e) => setForm((f) => ({ ...f, terms_text: e.target.value }))}
            />

            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F7E5EE] pt-4">
              <div>
                {saved && <span className="text-sm font-medium text-emerald-700">Saved.</span>}
              </div>
              <button
                className="btn-primary px-5 py-2"
                disabled={saving}
                onClick={() => saveGlobal('terms_text')}
              >
                {saving ? 'Saving…' : 'Save Terms'}
              </button>
            </div>
          </section>
        </>
      )}
    </div>
  )
}
