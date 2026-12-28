import { useEffect, useState } from 'react'
import { getOutboxCount, onSyncStatus, isOnline, pushOutbox } from '../offline/sync'

export default function SyncStatusBadge() {
  const [online, setOnline] = useState(isOnline())
  const [pending, setPending] = useState(0)

  async function refresh() {
    setPending(await getOutboxCount())
  }

  useEffect(() => {
    refresh()
    const off = onSyncStatus(() => {
      setOnline(isOnline())
      refresh()
    })
    const id = setInterval(refresh, 15000)
    return () => {
      off()
      clearInterval(id)
    }
  }, [])

  return (
    <button
      type="button"
      onClick={() => pushOutbox().catch(() => {})}
      title={pending ? `${pending} bill(s) waiting to sync — click to retry now` : 'All bills synced'}
      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-[13px] font-medium shadow-[0_2px_6px_rgba(0,0,0,0.03)] transition-colors cursor-pointer ${
        online
          ? 'border-[#DCEFE2] bg-white/95 text-[#15803D]'
          : 'border-amber-200 bg-amber-50 text-amber-700'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${online ? 'bg-[#22C55E]' : 'bg-amber-500'}`} />
      <span>{online ? 'Online' : 'Offline'}</span>
      {pending > 0 && <span className="ml-0.5 rounded-full bg-green-100 px-1.5 text-[11px]">{pending} pending</span>}
    </button>
  )
}
