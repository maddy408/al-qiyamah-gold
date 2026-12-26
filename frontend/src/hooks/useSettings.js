import { useEffect, useState } from 'react'
import { api } from '../api/client'

export function useSettings() {
  const [settings, setSettings] = useState({})
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/settings').then((res) => setSettings(res.settings)).catch(() => {}).finally(() => setLoading(false))
  }, [])

  return { settings, loading }
}

export function csvList(value) {
  return (value || '').split(',').map((s) => s.trim()).filter(Boolean)
}
