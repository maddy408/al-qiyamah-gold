import { useEffect, useState } from 'react'
import { API_URL, getToken } from '../api/client'

/**
 * Renders a protected bill photo from either a local dataUrl (offline/preview)
 * or a server relative path via authenticated fetch -> ObjectURL.
 * Always preserves natural proportions via object-contain.
 */
export default function BillPhotoImg({ path, dataUrl, alt, className = 'h-full w-full object-contain' }) {
  const [blobUrl, setBlobUrl] = useState('')

  useEffect(() => {
    if (dataUrl || !path) {
      setBlobUrl('')
      return
    }
    let active = true
    let createdUrl = ''
    const token = getToken()
    fetch(`${API_URL}/files/${path}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load image')
        return res.blob()
      })
      .then((blob) => {
        if (!active) return
        createdUrl = URL.createObjectURL(blob)
        setBlobUrl(createdUrl)
      })
      .catch(() => {
        if (active) setBlobUrl('')
      })

    return () => {
      active = false
      if (createdUrl) URL.revokeObjectURL(createdUrl)
    }
  }, [path, dataUrl])

  const src = dataUrl || blobUrl
  if (!src) return null

  return <img src={src} alt={alt} className={className} />
}
