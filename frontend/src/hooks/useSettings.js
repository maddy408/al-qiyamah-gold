import { useEffect, useState } from 'react'
import { api, ApiError } from '../api/client'
import { getOfflineSettings } from '../offline/cache'

export function useSettings() {
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api
      .get('/settings')
      .then((res) => setSettings(res.settings))
      .catch(async (err) => {
        if (err instanceof ApiError && err.status === 0) {
          setSettings(await getOfflineSettings())
        }
      })
      .finally(() => setLoading(false))
  }, [])

  return { settings, loading }
}

export function csvList(value) {
  return (value || '').split(',').map((s) => s.trim()).filter(Boolean)
}
