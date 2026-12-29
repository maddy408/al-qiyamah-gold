import { useEffect, useRef, useState } from 'react'
import { api, ApiError } from '../api/client'
import { getDb } from '../offline/db'

/**
 * Searchable customer dropdown that queries GET /customers (with offline IndexedDB fallback)
 * and only opens its menu while focused/searching.
 */
export default function CustomerSelect({ selectedId, selectedLabel, onSelect, onClear }) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [options, setOptions] = useState([])
  const [loading, setLoading] = useState(false)
  const containerRef = useRef(null)

  useEffect(() => {
    function handleOutside(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
      }
    }
    document.addEventListener('mousedown', handleOutside)
    return () => document.removeEventListener('mousedown', handleOutside)
  }, [])

  useEffect(() => {
    let cancelled = false
    const t = setTimeout(async () => {
      setLoading(true)
      try {
        const qs = query.trim() ? `?q=${encodeURIComponent(query.trim())}&per_page=50` : '?per_page=50'
        const res = await api.get(`/customers${qs}`)
        if (!cancelled) setOptions(res.customers || [])
      } catch (err) {
        if (err instanceof ApiError && err.status === 0) {
          const db = await getDb()
          const all = await db.getAll('customers')
          all.sort((a, b) => {
            const aPending = Number(a.id) < 0 ? 1 : 0
            const bPending = Number(b.id) < 0 ? 1 : 0
            if (aPending !== bPending) return bPending - aPending
            return Number(b.id) - Number(a.id)
          })
          const q = query.trim().toLowerCase()
          const filtered = q
            ? all.filter(
                (c) =>
                  (c.name || '').toLowerCase().includes(q) ||
                  (c.mobile || '').includes(q) ||
                  (c.aqg_no || '').toLowerCase().includes(q)
              )
            : all.slice(0, 50)
          if (!cancelled) setOptions(filtered)
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }, 200)

    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [query])

  const displayValue = open ? query : selectedLabel || query

  return (
    <div ref={containerRef} className="relative flex-1">
      <div className="relative flex items-center">
        <span className="pointer-events-none absolute left-3.5 text-[#C80860]">
          <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="11" cy="11" r="8" />
            <path d="m21 21-4.3-4.3" />
          </svg>
        </span>
        <input
          type="text"
          className="input !pl-10 !pr-16 !py-2.5 border-[#ECC8D8] bg-white"
          placeholder="Search existing customer by name or mobile number…"
          value={displayValue}
          onFocus={() => {
            setOpen(true)
            setQuery('')
          }}
          onChange={(e) => {
            setQuery(e.target.value)
            if (!open) setOpen(true)
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') setOpen(false)
          }}
        />
        <div className="absolute right-2.5 flex items-center gap-1">
          {selectedId && (
            <button
              type="button"
              title="Clear selected customer"
              onClick={() => {
                setQuery('')
                onClear()
              }}
              className="rounded-full p-1 text-gray-400 hover:bg-pink-50 hover:text-[#E6096F] cursor-pointer"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
                <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
              </svg>
            </button>
          )}
          <button
            type="button"
            aria-label="Toggle customer dropdown"
            onClick={() => setOpen((v) => !v)}
            className="rounded-full p-1 text-gray-400 hover:text-[#E6096F] cursor-pointer"
          >
            <svg className={`h-4 w-4 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 20 20" fill="currentColor">
              <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
            </svg>
          </button>
        </div>
      </div>

      {open && (
        <div className="absolute right-0 left-0 z-30 mt-1.5 max-h-64 overflow-y-auto rounded-xl border border-[#F2D3E2] bg-white py-1 shadow-[0_12px_32px_rgba(180,20,90,0.14)]">
          {loading ? (
            <div className="px-4 py-3 text-xs text-gray-400">Searching customers…</div>
          ) : options.length === 0 ? (
            <div className="px-4 py-3 text-xs text-gray-500">No matching customers found. Use + Add Customer to create one.</div>
          ) : (
            options.map((c) => {
              const isSelected = c.id === selectedId
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => {
                    onSelect(c)
                    setOpen(false)
                    setQuery('')
                  }}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    isSelected ? 'bg-[#FDF0F6] text-[#B80452]' : 'text-[#1F2430] hover:bg-[#FFF5F9]'
                  }`}
                >
                  <div className="min-w-0">
                    <span className="font-medium">{c.name}</span>
                    <span className="ml-2 text-xs text-gray-500">{c.mobile}</span>
                  </div>
                  {c.aqg_no && (
                    <span className="ml-2 shrink-0 rounded-full bg-[#FDF0F6] px-2.5 py-0.5 text-[11px] font-medium text-[#C80860]">
                      {c.aqg_no}
                    </span>
                  )}
                </button>
              )
            })
          )}
        </div>
      )}
    </div>
  )
}
