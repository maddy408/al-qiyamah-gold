import { useEffect, useState } from 'react'
import { getOutbox, onSyncStatus, isOnline, pushOutbox } from '../offline/sync'
import { useAuth } from '../context/AuthContext'

export default function SyncStatusBadge() {
  const { isOfflineSession } = useAuth()
  const [online, setOnline] = useState(isOnline())
  const [pending, setPending] = useState(0)
  const [failedCount, setFailedCount] = useState(0)
  const [lastError, setLastError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const [justSynced, setJustSynced] = useState(false)

  async function refresh() {
    const items = await getOutbox()
    setPending(items.length)
    const failed = items.filter((i) => i.sync_status === 'failed')
    setFailedCount(failed.length)
    if (failed.length > 0) {
      setLastError(failed[0].sync_error || 'Sync failed')
    } else if (items.length === 0) {
      setLastError('')
    }
  }

  useEffect(() => {
    refresh()
    const off = onSyncStatus((detail) => {
      setOnline(isOnline())
      if (detail?.type === 'syncing') {
        setSyncing(true)
        setJustSynced(false)
      } else {
        setSyncing(false)
        if (detail?.type === 'synced' && detail.pushed > 0 && detail.remaining === 0) {
          setJustSynced(true)
          setTimeout(() => setJustSynced(false), 4000)
        }
        if (detail?.lastError) {
          setLastError(detail.lastError)
        }
      }
      refresh()
    })
    const id = setInterval(refresh, 15000)
    return () => {
      off()
      clearInterval(id)
    }
  }, [])

  const hasError = online && failedCount > 0 && !syncing

  return (
    <div className="relative inline-flex items-center gap-2">
      {isOfflineSession && (
        <span
          data-testid="offline-session-badge"
          title="Signed in using locally verified offline credentials"
          className="inline-flex items-center gap-1.5 rounded-full border border-amber-300 bg-amber-50 px-3 py-1 text-[12px] font-semibold text-amber-800"
        >
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          <span>Offline Login</span>
        </span>
      )}
      <button
        type="button"
        onClick={() => pushOutbox().catch(() => {})}
        title={
          hasError
            ? `Sync failed: ${lastError} — click to retry`
            : pending
              ? `${pending} item(s) waiting to sync — click to retry now`
              : 'All data synced'
        }
        className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium shadow-[0_2px_6px_rgba(0,0,0,0.03)] transition-colors cursor-pointer ${
          hasError
            ? 'border-red-300 bg-red-50 text-red-700'
            : !online
              ? 'border-amber-200 bg-amber-50 text-amber-700'
              : 'border-[#DCEFE2] bg-white/95 text-[#15803D]'
        }`}
      >
        <span
          className={`h-2 w-2 rounded-full ${
            syncing
              ? 'animate-pulse bg-blue-500'
              : hasError
                ? 'bg-red-500'
                : online
                  ? 'bg-[#22C55E]'
                  : 'bg-amber-500'
          }`}
        />
        <span>{syncing ? 'Syncing…' : online ? 'Online' : 'Offline'}</span>
        {pending > 0 && !hasError && (
          <span className="ml-0.5 rounded-full bg-amber-100 px-1.5 text-[11px] text-amber-800">{pending} pending</span>
        )}
        {hasError && (
          <span className="ml-0.5 rounded-full bg-red-100 px-1.5 text-[11px] text-red-800">
            {failedCount} failed — Retry
          </span>
        )}
        {justSynced && pending === 0 && !hasError && (
          <span className="ml-0.5 rounded-full bg-green-100 px-1.5 text-[11px] text-green-800">Synced</span>
        )}
      </button>
      {hasError && lastError && (
        <span
          data-testid="sync-error-message"
          className="hidden max-w-[260px] truncate rounded-full border border-red-200 bg-red-50 px-2.5 py-1 text-xs font-medium text-red-700 lg:inline"
          title={lastError}
        >
          {lastError}
        </span>
      )}
    </div>
  )
}
