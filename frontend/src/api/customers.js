import { api, ApiError } from './client'
import { getDb } from '../offline/db'

/** Looks up a customer by mobile, falling back to the offline cache when there's no connection. */
export async function lookupCustomerByMobile(mobile) {
  try {
    const res = await api.get(`/customers/lookup/${mobile}`)
    return res.customer
  } catch (err) {
    if (err instanceof ApiError && err.status === 0) {
      const db = await getDb()
      const rows = await db.getAllFromIndex('customers', 'mobile', mobile)
      return rows[0] || null
    }
    throw err
  }
}
