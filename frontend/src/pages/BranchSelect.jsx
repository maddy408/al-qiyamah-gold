import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import logo from '../assets/images/logo.jpg'

export default function BranchSelect() {
  const navigate = useNavigate()
  const [branches, setBranches] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get('/public/branches')
      .then((res) => setBranches(res.branches || []))
      .catch(() => setError('Could not load branches. Check your connection and reload.'))
  }, [])

  return (
    <div className="min-h-screen bg-gradient-to-b from-pink-50 via-white to-pink-50 px-4 py-10">
      <div className="mx-auto flex max-w-4xl flex-col items-center">
        <img src={logo} alt="Al Qiyamah Gold" className="w-28" />
        <h1 className="mt-4 text-xl font-bold text-brand-magenta">Select Your Branch</h1>
        <p className="mt-1 text-sm text-gray-500">Choose a branch to continue to its login</p>

        {error && (
          <div className="mt-6 rounded-md bg-red-50 px-4 py-2 text-sm text-red-700">{error}</div>
        )}

        <div className="mt-8 grid w-full grid-cols-1 gap-5 sm:grid-cols-2">
          {branches.map((b) => (
            <button
              key={b.code}
              onClick={() => navigate(`/login/${b.code}`)}
              className="group card flex flex-col items-start gap-2 border-pink-100 p-6 text-left transition hover:-translate-y-0.5 hover:border-brand-magenta hover:shadow-md"
            >
              <div className="flex w-full items-center justify-between">
                <span className="rounded-full bg-pink-50 px-3 py-1 text-xs font-semibold text-brand-magenta">
                  {b.code}
                </span>
                {!!b.is_main && (
                  <span className="rounded-full bg-brand-gold-light px-3 py-1 text-xs font-semibold text-brand-purple">
                    Head Office
                  </span>
                )}
              </div>
              <div className="text-lg font-bold text-gray-800 group-hover:text-brand-magenta">{b.name}</div>
              {b.name_ta && <div className="text-sm text-gray-500">{b.name_ta}</div>}
              {b.phone && <div className="text-xs text-gray-400">📞 {b.phone}</div>}
              <span className="mt-2 text-sm font-medium text-brand-magenta">Login to this branch →</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
