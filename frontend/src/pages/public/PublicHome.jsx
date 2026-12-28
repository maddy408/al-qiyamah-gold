import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api/client'
import { formatINR } from '../../utils/format'
import BrandLogo from '../../components/BrandLogo'

const PURITIES = ['24K', '22K', '20K', '18K']

export default function PublicHome() {
  const [info, setInfo] = useState({})
  const [branches, setBranches] = useState([])
  const [rates, setRates] = useState([])
  const [mobile, setMobile] = useState('')
  const [purity, setPurity] = useState('22K')
  const [grams, setGrams] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    api.get('/public/company').then((r) => setInfo(r.info)).catch(() => {})
    api.get('/public/branches').then((r) => setBranches(r.branches)).catch(() => {})
    api.get('/public/rate').then((r) => setRates(r.rates)).catch(() => {})
  }, [])

  const rateForPurity = rates.find((r) => r.purity === purity)

  async function submitEnquiry(e) {
    e.preventDefault()
    setError('')
    setResult(null)
    if (!/^[0-9]{10}$/.test(mobile)) return setError('Enter a valid 10-digit mobile number')
    if (!grams || Number(grams) <= 0) return setError('Enter the weight in grams')
    setSubmitting(true)
    try {
      const res = await api.post('/public/enquiry', { mobile, purity, grams: Number(grams) })
      setResult(res)
    } catch (err) {
      setError(err.message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-brand-purple py-8 text-center text-white">
        <div className="mx-auto mb-3 inline-flex rounded-2xl bg-white/95 p-2 shadow-sm">
          <BrandLogo className="w-16" />
        </div>
        <div className="text-3xl font-bold">{info.company_name_ta || 'அல்கியாமா கோல்டு'}</div>
        <div className="text-lg">{info.company_name}</div>
        <div className="mt-1 text-brand-gold-light italic">Trust is our treasure</div>
      </header>

      <main className="mx-auto max-w-3xl space-y-8 px-4 py-10">
        <section className="card p-6">
          <h2 className="mb-3 text-lg font-semibold text-brand-magenta">Check Today's Gold Rate &amp; Get an Estimate</h2>
          <form onSubmit={submitEnquiry} className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="label">Mobile Number</label>
              <input className="input" maxLength={10} value={mobile} onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))} required />
            </div>
            <div>
              <label className="label">Purity</label>
              <select className="input" value={purity} onChange={(e) => setPurity(e.target.value)}>
                {PURITIES.map((p) => <option key={p} value={p}>{p}</option>)}
              </select>
            </div>
            <div>
              <label className="label">Weight (grams)</label>
              <input type="number" step="0.001" className="input" value={grams} onChange={(e) => setGrams(e.target.value)} required />
            </div>
            <div className="sm:col-span-3 text-sm text-gray-500">
              Today's {purity} rate: <b>{rateForPurity ? formatINR(rateForPurity.rate_per_gram) + '/g' : 'Not published yet'}</b>
            </div>
            {error && <div className="sm:col-span-3 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
            {result && (
              <div className="sm:col-span-3 rounded-md bg-green-50 px-3 py-2 text-sm text-green-700">
                Estimated value: <b>{formatINR(result.estimated_amount)}</b>. Our team will contact you shortly. This is an estimate only — final price is decided at the branch.
              </div>
            )}
            <button className="btn-primary sm:col-span-3" disabled={submitting}>{submitting ? 'Submitting…' : 'Get Estimate'}</button>
          </form>
        </section>

        <section className="card p-6">
          <h2 className="mb-3 text-lg font-semibold text-brand-magenta">Our Branches</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {branches.map((b) => (
              <div key={b.code} className="rounded-md border p-3">
                <div className="font-semibold">{b.name} {b.is_main ? <span className="text-xs text-brand-gold">(Head Office)</span> : null}</div>
                <div className="text-sm text-gray-500">{b.name_ta}</div>
                <div className="mt-1 text-sm">{b.address}</div>
                <div className="text-sm">📞 {b.phone}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="card p-6 text-sm text-gray-600">
          <div><b>CIN:</b> {info.company_cin}</div>
          <div><b>Contact:</b> {info.company_phones}</div>
          <div><b>Head Office:</b> {info.head_office_address}</div>
        </section>

        <div className="text-center text-xs text-gray-400">
          <Link to="/login" className="hover:underline">Staff Login</Link> · <Link to="/site/admin" className="hover:underline">Update Today's Rate</Link>
        </div>
      </main>
    </div>
  )
}
