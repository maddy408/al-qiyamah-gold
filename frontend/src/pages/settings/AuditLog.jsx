import { useEffect, useState } from 'react'
import { api } from '../../api/client'
import { formatDate } from '../../utils/format'

export default function AuditLog() {
  const [rows, setRows] = useState([])

  useEffect(() => {
    api.get('/settings/audit-log').then((res) => setRows(res.rows))
  }, [])

  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold">Audit Log</h1>
      <div className="card overflow-x-auto">
        <table className="table-base">
          <thead><tr><th>When</th><th>User</th><th>Action</th><th>Entity</th><th>Details</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td>{formatDate(r.created_at)}</td>
                <td>{r.user_name || '—'}</td>
                <td>{r.action}</td>
                <td>{r.entity_type} #{r.entity_id}</td>
                <td className="max-w-xs truncate font-mono text-xs">{r.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
