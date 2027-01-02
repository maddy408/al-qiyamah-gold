import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { formatDate } from '../../utils/format'

export default function AuditLog({ embedded = false }) {
  const [rows, setRows] = useState([])

  useEffect(() => {
    api.get('/settings/audit-log').then((res) => setRows(res.rows))
  }, [])

  const table = (
    <div className="overflow-x-auto">
      <table className="table-base table-cards">
        <thead>
          <tr>
            <th>When</th>
            <th>User</th>
            <th>Action</th>
            <th>Entity</th>
            <th>Details</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="hover:bg-[#FFF9FC]">
              <td data-label="When" className="whitespace-nowrap text-[#4B5563]">{formatDate(r.created_at)}</td>
              <td data-label="User" className="font-medium text-[#111827]">{r.user_name || '—'}</td>
              <td data-label="Action">{r.action}</td>
              <td data-label="Entity"><span>{r.entity_type} #{r.entity_id}</span></td>
              <td data-label="Details" className="max-w-md truncate font-mono text-xs text-[#6B7280] max-lg:whitespace-normal">{r.details}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )

  if (embedded) {
    return table
  }

  return (
    <div className="w-full space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2D3E2] pb-3">
        <h1 className="text-xl font-semibold text-[#111827]">Audit Log</h1>
        <Link to="/settings" className="text-sm font-medium text-brand-magenta hover:underline">
          ← Back to Settings
        </Link>
      </div>
      <div className="rounded-2xl border border-[#F5DCE8] bg-white p-4 sm:p-6">
        {table}
      </div>
    </div>
  )
}
