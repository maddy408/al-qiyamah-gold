import { useEffect, useState } from 'react'
import { getOutboxCount } from '../offline/sync'
import { onSyncStatus, isOnline, pushOutbox } from '../offline/sync'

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
      className={`flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${
        online ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'
      }`}
    >
      <span className={`h-2 w-2 rounded-full ${online ? 'bg-green-500' : 'bg-amber-500'}`} />
      {online ? 'Online' : 'Offline'}
      {pending > 0 && <span className="ml-1 rounded-full bg-white/70 px-1.5">{pending} pending</span>}
    </button>
  )
}
