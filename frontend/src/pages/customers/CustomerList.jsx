import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api, ApiError } from '../../api/client'
import { getDb } from '../../offline/db'
import { onSyncStatus } from '../../offline/sync'
import { exportToExcel, readExcelFile } from '../../utils/excel'

export default function CustomerList() {
  const [searchInput, setSearchInput] = useState('')
  const [q, setQ] = useState('')
  const [rows, setRows] = useState([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [offline, setOffline] = useState(false)
  const [loading, setLoading] = useState(true)
  const [refreshTick, setRefreshTick] = useState(0)
  const [importMsg, setImportMsg] = useState('')
  const [importing, setImporting] = useState(false)

  useEffect(() => {
    return onSyncStatus((detail) => {
      if (detail?.type === 'synced' || detail?.type === 'pulled') {
        setRefreshTick((t) => t + 1)
      }
    })
  }, [])

  useEffect(() => {
    setLoading(true)
    const t = setTimeout(() => {
      api
        .get(`/customers?q=${encodeURIComponent(q)}&page=${page}&per_page=25`)
        .then((res) => {
          setRows(res.customers)
          setTotal(res.total)
          setOffline(false)
        })
        .catch(async (err) => {
          if (err instanceof ApiError && err.status === 0) {
            setOffline(true)
            const db = await getDb()
            const all = await db.getAll('customers')
            const term = q.trim().toLowerCase()
            const filtered = term
              ? all.filter(
                  (c) =>
                    (c.name || '').toLowerCase().includes(term) ||
                    (c.mobile || '').includes(term) ||
                    (c.aqg_no || '').toLowerCase().includes(term)
                )
              : all
            filtered.sort((a, b) => {
              const aPending = Number(a.id) < 0 ? 1 : 0
              const bPending = Number(b.id) < 0 ? 1 : 0
              if (aPending !== bPending) return bPending - aPending
              return Number(b.id) - Number(a.id)
            })
            const start = (page - 1) * 25
            setRows(filtered.slice(start, start + 25))
            setTotal(filtered.length)
          }
        })
        .finally(() => setLoading(false))
    }, 300)
    return () => clearTimeout(t)
  }, [q, page, refreshTick])

  const handleSearch = (e) => {
    e.preventDefault()
    setPage(1)
    setQ(searchInput.trim())
  }

  const handleClear = () => {
    setSearchInput('')
    setPage(1)
    setQ('')
  }

  const handleDelete = async (c) => {
    if (!window.confirm(`Delete customer "${c.name}" (${c.aqg_no})?`)) return
    try {
      await api.delete(`/customers/${c.id}`)
      setRefreshTick((t) => t + 1)
    } catch (err) {
      alert(err.message || 'Could not delete customer')
    }
  }

  const parseCsvLine = (line) => {
    const out = []
    let cur = ''
    let inQuotes = false
    for (let i = 0; i < line.length; i++) {
      const ch = line[i]
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"'
          i++
        } else {
          inQuotes = !inQuotes
        }
      } else if (ch === ',' && !inQuotes) {
        out.push(cur.trim())
        cur = ''
      } else {
        cur += ch
      }
    }
    out.push(cur.trim())
    return out
  }

  const downloadSampleTemplate = () => {
    exportToExcel(
      [
        {
          name: 'Sample Customer',
          mobile: '9876543210',
          email: 'sample@example.com',
          occupation: 'Business',
          dob: '1990-05-15',
          address: '12 Main Road, Surandai',
          id_proof_type: 'Aadhaar',
          id_proof_number: '123456789012',
          address_proof_type: 'Ration Card',
          address_proof_number: 'RC12345',
        },
      ],
      'customer_import_sample.xlsx',
      'Customers'
    )
  }

  const handleExportExcel = async () => {
    try {
      const res = await api.get('/customers?per_page=10000')
      const list = (res.customers || []).map((c) => ({
        'AQG No': c.aqg_no,
        Name: c.name,
        Mobile: c.mobile,
        Email: c.email || '',
        Occupation: c.occupation || '',
        DOB: c.dob || '',
        Address: c.address || '',
        'ID Proof Type': c.id_proof_type || '',
        'ID Proof Number': c.id_proof_number || '',
        'Address Proof Type': c.address_proof_type || '',
        'Address Proof Number': c.address_proof_number || '',
        'Home Branch': c.home_branch_name || '',
      }))
      exportToExcel(list, `customers_${new Date().toISOString().slice(0, 10)}.xlsx`, 'Customers')
    } catch (err) {
      alert(err.message || 'Export failed')
    }
  }

  const handleImportExcel = async (file) => {
    if (!file) return
    setImporting(true)
    setImportMsg('')
    try {
      const rawRows = await readExcelFile(file)
      if (!rawRows.length) {
        setImportMsg('Excel file has no data rows.')
        return
      }
      const rowsToImport = rawRows.map((r) => {
        const norm = {}
        Object.entries(r).forEach(([k, v]) => {
          norm[String(k).toLowerCase().replace(/[^a-z0-9]+/g, '_')] = String(v ?? '').trim()
        })
        return {
          name: norm.name || norm.customer_name || '',
          mobile: norm.mobile || norm.mobile_no || norm.phone || '',
          email: norm.email || '',
          occupation: norm.occupation || '',
          dob: norm.dob || '',
          address: norm.address || '',
          id_proof_type: norm.id_proof_type || '',
          id_proof_number: norm.id_proof_number || '',
          address_proof_type: norm.address_proof_type || '',
          address_proof_number: norm.address_proof_number || '',
        }
      })
      const res = await api.post('/customers/import', { rows: rowsToImport })
      setImportMsg(`Imported ${res.created} customers (${res.skipped} skipped).` + (res.errors?.length ? ` Errors: ${res.errors.slice(0, 3).join('; ')}` : ''))
      setRefreshTick((t) => t + 1)
    } catch (err) {
      setImportMsg(err.message || 'Import failed')
    } finally {
      setImporting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-semibold">Customers</h1>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap">
          <button type="button" className="btn-outline" onClick={handleExportExcel}>
            Export Excel
          </button>
          <button type="button" className="btn-outline" onClick={downloadSampleTemplate}>
            Sample Template
          </button>
          <label className="btn-outline cursor-pointer">
            {importing ? 'Importing…' : 'Import Excel'}
            <input type="file" accept=".xlsx,.xls,.csv" className="hidden" disabled={importing} onChange={(e) => { handleImportExcel(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          <Link to="/customers/new" className="btn-primary">+ Add Customer</Link>
        </div>
      </div>

      {importMsg && (
        <div className="rounded-md bg-blue-50 px-3 py-2 text-sm text-blue-800">{importMsg}</div>
      )}

      {offline && (
        <div className="rounded-md bg-amber-50 px-3 py-2 text-sm text-amber-700">
          Offline mode — showing cached customers. New customers or edits will sync when you reconnect.
        </div>
      )}

      <form onSubmit={handleSearch} className="flex flex-wrap items-center gap-2">
        <input
          className="input min-w-0 flex-1 sm:max-w-sm"
          placeholder="Enter 10-digit mobile number (or name / AQG)…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
        />
        <button type="submit" className="btn-primary">Search</button>
        {q && (
          <button type="button" className="btn-outline" onClick={handleClear}>Clear</button>
        )}
      </form>

      <div className="card overflow-x-auto">
        <table className="table-base table-cards">
          <thead>
            <tr>
              <th>AQG No</th><th>Name</th><th>Mobile</th><th>Occupation</th><th>Home Branch</th><th></th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">Loading…</td></tr>
            ) : rows.length === 0 ? (
              <tr><td colSpan={6} className="py-6 text-center text-gray-400">No customers found</td></tr>
            ) : (
              rows.map((c) => (
                <tr key={c.id}>
                  <td data-label="AQG No" className="font-mono text-xs">{c.aqg_no}</td>
                  <td data-label="Name">{c.name}</td>
                  <td data-label="Mobile">{c.mobile}</td>
                  <td data-label="Occupation">{c.occupation || '—'}</td>
                  <td data-label="Home Branch">{c.home_branch_name || '—'}</td>
                  <td className="card-actions">
                    <div className="flex items-center gap-2">
                      <Link to={`/customers/${c.id}`} title="View" className="rounded p-1 text-brand-magenta hover:bg-pink-50">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                      </Link>
                      <Link to={`/customers/${c.id}/edit`} title="Edit" className="rounded p-1 text-blue-600 hover:bg-blue-50">
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
                      </Link>
                      {!offline && (
                        <button type="button" title="Delete" onClick={() => handleDelete(c)} className="rounded p-1 text-red-600 hover:bg-red-50">
                          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="flex items-center justify-between text-sm text-gray-500">
        <span>{total} customers</span>
        <div className="flex gap-2">
          <button className="btn-outline !py-1" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Prev</button>
          <button className="btn-outline !py-1" disabled={page * 25 >= total} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      </div>
    </div>
  )
}
