import { api, ApiError } from './client'
import { queueOfflineBill } from '../offline/sync'
import { fileToDataUrl } from '../components/PhotoUploadCard'

/**
 * Create a bill. Always stamps a client-side uuid first so that, whether the
 * request succeeds immediately, fails and gets queued, or succeeds-but-the-
 * response-is-lost, the bill has one stable identity end to end.
 *
 * Returns { ok: true, ...billResult } on success, or { ok: false, queued: true, uuid }
 * if we're offline and the bill was queued for later sync.
 */
export async function createBill(payload, options = {}) {
  const uuid = payload.uuid || crypto.randomUUID()
  const full = { ...payload, uuid }

  const isLegacyFile = options instanceof File || options instanceof Blob
  const photoFile = isLegacyFile ? options : options?.photoFile
  const customerPhoto = isLegacyFile ? null : options?.customerPhoto
  const jewelleryPhoto = isLegacyFile ? null : options?.jewelleryPhoto

  const hasFiles = Boolean(photoFile || customerPhoto?.file || jewelleryPhoto?.file)

  try {
    let result
    if (hasFiles) {
      const fd = new FormData()
      const { items, customer, ...scalars } = full
      Object.entries(scalars).forEach(([k, v]) => fd.append(k, v ?? ''))
      fd.append('_json', JSON.stringify({ items, customer }))
      if (photoFile) fd.append('bill_photo', photoFile)
      if (customerPhoto?.file) fd.append('customer_photo', customerPhoto.file)
      if (jewelleryPhoto?.file) fd.append('jewellery_photo', jewelleryPhoto.file)
      result = await api.postForm('/bills', fd)
    } else {
      result = await api.post('/bills', full)
    }
    return { ok: true, ...result }
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      const offlinePayload = { ...full }
      if (customerPhoto?.dataUrl) {
        offlinePayload.customer_photo_data = customerPhoto.dataUrl
      } else if (customerPhoto?.file) {
        offlinePayload.customer_photo_data = await fileToDataUrl(customerPhoto.file)
      }
      if (jewelleryPhoto?.dataUrl) {
        offlinePayload.jewellery_photo_data = jewelleryPhoto.dataUrl
      } else if (jewelleryPhoto?.file) {
        offlinePayload.jewellery_photo_data = await fileToDataUrl(jewelleryPhoto.file)
      }
      await queueOfflineBill(offlinePayload)
      return { ok: false, queued: true, uuid }
    }
    throw err
  }
}

export async function updateBillPhotos(billId, { customerPhoto, jewelleryPhoto, removeCustomerPhoto, removeJewelleryPhoto }) {
  const fd = new FormData()
  if (customerPhoto?.file) fd.append('customer_photo', customerPhoto.file)
  if (jewelleryPhoto?.file) fd.append('jewellery_photo', jewelleryPhoto.file)
  if (removeCustomerPhoto) fd.append('remove_customer_photo', '1')
  if (removeJewelleryPhoto) fd.append('remove_jewellery_photo', '1')
  return api.postForm(`/bills/${billId}/photos`, fd)
}
