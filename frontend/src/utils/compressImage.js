// Makes photos small before they are sent or stored offline, so the free 1 GB of photo storage lasts.
// Scans of ID cards and bills keep more detail so the text stays readable.
const PHOTO = { maxSide: 1280, maxBytes: 200 * 1024 }
const SCAN = { maxSide: 1800, maxBytes: 400 * 1024 }
const SCAN_FIELDS = ['photo', 'bill_photo']

const toBlob = (canvas, quality) => new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality))

async function loadImage(file) {
  if (window.createImageBitmap) {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' })
    } catch {
      // Some browsers can only open the picture through an <img>.
    }
  }
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } finally {
    URL.revokeObjectURL(url)
  }
}

/** Returns a smaller JPEG, or the original file when it is not a picture, cannot be opened, or is already small. */
export async function compressImage(file, { maxSide, maxBytes } = PHOTO) {
  if (!(file instanceof Blob) || !file.type.startsWith('image/')) return file
  try {
    const img = await loadImage(file)
    const width = img.naturalWidth || img.width
    const height = img.naturalHeight || img.height
    const supported = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
    if (supported && file.size <= maxBytes && Math.max(width, height) <= maxSide) return file
    let best = null
    let side = maxSide
    for (let round = 0; round < 3; round++) {
      const scale = Math.min(1, side / Math.max(width, height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(width * scale))
      canvas.height = Math.max(1, Math.round(height * scale))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.imageSmoothingQuality = 'high'
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height)
      for (const quality of [0.82, 0.72, 0.62]) {
        const blob = await toBlob(canvas, quality)
        if (blob && (!best || blob.size < best.size)) best = blob
        if (best && best.size <= maxBytes) break
      }
      if (best && best.size <= maxBytes) break
      side = Math.round(side * 0.8)
    }
    img.close?.()
    if (!best || (supported && best.size >= file.size)) return file
    const name = (file.name || 'photo').replace(/\.[^.]*$/, '') + '.jpg'
    return new File([best], name, { type: 'image/jpeg' })
  } catch {
    return file
  }
}

/** Copy of a form with every picture in it made smaller. */
export async function compressForm(form) {
  const out = new FormData()
  for (const [key, value] of form.entries()) {
    if (value instanceof File) out.append(key, await compressImage(value, SCAN_FIELDS.includes(key) ? SCAN : PHOTO))
    else out.append(key, value)
  }
  return out
}
