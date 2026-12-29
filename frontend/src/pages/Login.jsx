import { useEffect, useState } from 'react'
import { useNavigate, useParams, Navigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { api } from '../api/client'
import { getDb } from '../offline/db'
import { hasAnyOfflineCredentials } from '../offline/auth'
import BrandLogo from '../components/BrandLogo'
import necklaceBg from '../assets/images/branch-necklace.jpg'
import banglesBg from '../assets/images/sidebar-bangles.png'

function StoreIcon({ className = 'w-5 h-5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M4 4h16l1 5a3 3 0 01-2.5 2.96V19a1 1 0 01-1 1h-4v-5h-3v5H6.5a1 1 0 01-1-1v-7.04A3 3 0 013 9l1-5zm2.5 14H9v-4a1 1 0 011-1h4a1 1 0 011 1v4h2.5v-6.06a3 3 0 01-2.75-1.19 3 3 0 01-5.5 0A3 3 0 016.5 11.94V18z" />
    </svg>
  )
}

function UserIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 12a4.5 4.5 0 100-9 4.5 4.5 0 000 9zm0 2c-4.42 0-8 2.24-8 5v1a1 1 0 001 1h14a1 1 0 001-1v-1c0-2.76-3.58-5-8-5z" />
    </svg>
  )
}

function LockIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M17 9h-1V7a4 4 0 00-8 0v2H7a2 2 0 00-2 2v8a2 2 0 002 2h10a2 2 0 002-2v-8a2 2 0 00-2-2zm-7-2a2 2 0 114 0v2h-4V7zm2 9.5a1.5 1.5 0 110-3 1.5 1.5 0 010 3z" />
    </svg>
  )
}

function EyeIcon({ open, className = 'w-4 h-4' }) {
  if (open) {
    return (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.5 12s3.5-6.5 9.5-6.5S21.5 12 21.5 12s-3.5 6.5-9.5 6.5S2.5 12 2.5 12z" />
        <circle cx="12" cy="12" r="2.75" />
      </svg>
    )
  }
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.58 10.58a2.75 2.75 0 003.84 3.84M9.88 5.09A9.77 9.77 0 0112 4.88c6 0 9.5 7.12 9.5 7.12a16.8 16.8 0 01-3.17 4.2M6.61 6.61A16.5 16.5 0 002.5 12s3.5 7.12 9.5 7.12c1.64 0 3.13-.42 4.44-1.08" />
    </svg>
  )
}

function CircleArrowRightIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M12 2a10 10 0 100 20 10 10 0 000-20zm1.29 13.71a1 1 0 01-1.42-1.42L13.17 13H8a1 1 0 110-2h5.17l-1.3-1.29a1 1 0 111.42-1.42l3 3a1 1 0 010 1.42l-3 3z" />
    </svg>
  )
}

function MandalaDecoration({ className = '' }) {
  return (
    <svg viewBox="0 0 200 200" fill="none" className={className} aria-hidden="true">
      <g stroke="currentColor" strokeWidth="0.9">
        <circle cx="100" cy="100" r="22" />
        <circle cx="100" cy="100" r="42" />
        <circle cx="100" cy="100" r="64" />
        <circle cx="100" cy="100" r="88" strokeDasharray="3 3" />
        {Array.from({ length: 12 }).map((_, i) => {
          const angle = i * 30
          return (
            <g key={i} transform={`rotate(${angle} 100 100)`}>
              <path d="M100 78 C108 62, 108 46, 100 36 C92 46, 92 62, 100 78 Z" />
              <path d="M100 36 C110 22, 110 14, 100 8 C90 14, 90 22, 100 36 Z" />
              <circle cx="100" cy="24" r="2" />
            </g>
          )
        })}
      </g>
    </svg>
  )
}

export default function Login() {
  const { user, login } = useAuth()
  const navigate = useNavigate()
  const { branchCode } = useParams()
  const [branch, setBranch] = useState(null)
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [online, setOnline] = useState(navigator.onLine)
  const [hasOfflineAccount, setHasOfflineAccount] = useState(false)

  useEffect(() => {
    const onOnline = () => setOnline(true)
    const onOffline = () => setOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    hasAnyOfflineCredentials().then(setHasOfflineAccount).catch(() => {})
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [])

  useEffect(() => {
    if (!branchCode) return
    api
      .get('/public/branches')
      .then((res) => setBranch((res.branches || []).find((b) => b.code === branchCode) || null))
      .catch(async () => {
        try {
          const db = await getDb()
          const cached = await db.getAll('branches')
          setBranch(cached.find((b) => b.code === branchCode) || null)
        } catch {
          /* ignore */
        }
      })
  }, [branchCode])

  if (user) return <Navigate to="/dashboard" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      await login(username, password)
      navigate('/dashboard')
    } catch (err) {
      setError(err.message || 'Login failed')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="relative flex min-h-screen w-full items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFE8F3] via-[#FFF9FC] to-[#FFE2F0] px-4 py-5">
      {/* Soft ambient background glows */}
      <div
        className="pointer-events-none absolute -top-24 right-0 h-[420px] w-[420px] rounded-full bg-[#FFCCE5]/45 blur-3xl"
        aria-hidden="true"
      />
      <div
        className="pointer-events-none absolute -bottom-24 -left-16 h-[380px] w-[380px] rounded-full bg-[#FFD6EA]/40 blur-3xl"
        aria-hidden="true"
      />

      {/* Top-left flowing magenta & gold wave */}
      <svg
        viewBox="0 0 600 260"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute top-0 left-0 h-24 w-56 sm:h-36 sm:w-[380px] lg:h-44 lg:w-[480px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="loginTopWaveMain" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8B023F" />
            <stop offset="50%" stopColor="#C8075E" />
            <stop offset="100%" stopColor="#F02382" />
          </linearGradient>
          <linearGradient id="loginTopWaveAccent" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#E6096F" stopOpacity="0.30" />
            <stop offset="100%" stopColor="#FF75B5" stopOpacity="0.08" />
          </linearGradient>
          <linearGradient id="loginGoldRibbonTop" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#C89323" />
            <stop offset="45%" stopColor="#F7E29B" />
            <stop offset="100%" stopColor="#D4A017" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path
          d="M0 0 H580 C430 12, 320 45, 220 115 C140 170, 65 185, 0 175 Z"
          fill="url(#loginTopWaveAccent)"
        />
        <path
          d="M0 0 H450 C310 10, 220 48, 155 110 C95 166, 42 174, 0 165 Z"
          fill="url(#loginTopWaveMain)"
        />
        <path
          d="M0 165 C42 174, 95 166, 155 110 C220 48, 310 10, 450 0"
          stroke="url(#loginGoldRibbonTop)"
          strokeWidth="4"
          strokeLinecap="round"
        />
      </svg>

      {/* Top-right soft-focus gold necklace */}
      <div
        className="pointer-events-none absolute -top-2 -right-2 h-[180px] w-[180px] select-none sm:h-[280px] sm:w-[280px] lg:h-[360px] lg:w-[360px]"
        aria-hidden="true"
      >
        <img
          src={necklaceBg}
          alt=""
          className="h-full w-full object-cover object-right-top opacity-85 mix-blend-multiply"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 80% 80% at 82% 18%, rgba(0,0,0,0.95) 28%, rgba(0,0,0,0.45) 56%, transparent 78%)',
            maskImage:
              'radial-gradient(ellipse 80% 80% at 82% 18%, rgba(0,0,0,0.95) 28%, rgba(0,0,0,0.45) 56%, transparent 78%)',
          }}
        />
      </div>

      {/* Left-edge subtle mandala ornament */}
      <MandalaDecoration className="pointer-events-none absolute top-[24%] -left-20 hidden h-56 w-56 text-[#C99178]/20 sm:block" />

      {/* Bottom-left gold bangles & wave */}
      <div
        className="pointer-events-none absolute bottom-0 left-0 hidden h-40 w-44 select-none sm:block lg:h-48 lg:w-52"
        aria-hidden="true"
      >
        <img
          src={banglesBg}
          alt=""
          className="h-full w-full object-cover object-left-bottom"
          style={{
            WebkitMaskImage:
              'radial-gradient(ellipse 90% 85% at 25% 80%, rgba(0,0,0,1) 48%, rgba(0,0,0,0.5) 70%, transparent 90%)',
            maskImage:
              'radial-gradient(ellipse 90% 85% at 25% 80%, rgba(0,0,0,1) 48%, rgba(0,0,0,0.5) 70%, transparent 90%)',
          }}
        />
      </div>

      {/* Bottom-right flowing magenta & gold wave */}
      <svg
        viewBox="0 0 600 240"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 h-20 w-52 sm:h-32 sm:w-[360px] lg:h-36 lg:w-[480px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="loginBottomWaveMain" x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#8B023F" />
            <stop offset="55%" stopColor="#C8075E" />
            <stop offset="100%" stopColor="#EE1E7D" />
          </linearGradient>
          <linearGradient id="loginGoldRibbonBottom" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#D4A017" stopOpacity="0.15" />
            <stop offset="55%" stopColor="#F7E29B" />
            <stop offset="100%" stopColor="#C89323" />
          </linearGradient>
        </defs>
        <path
          d="M600 240 H60 C175 232, 265 202, 360 155 C445 112, 520 75, 600 68 Z"
          fill="url(#loginBottomWaveMain)"
        />
        <path
          d="M60 240 C175 232, 265 202, 360 155 C445 112, 520 75, 600 68"
          stroke="url(#loginGoldRibbonBottom)"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>

      {/* Centered Login Card */}
      <div className="relative z-10 w-full max-w-[410px] rounded-[24px] border border-[#F7D9E7] bg-white px-6 py-5 shadow-[0_18px_45px_-12px_rgba(190,24,93,0.16),0_4px_16px_rgba(0,0,0,0.04)] sm:px-7 sm:py-6">
        <div className="text-center">
          <BrandLogo className="mx-auto w-20 select-none mix-blend-multiply sm:w-24" />
          <div className="mt-1 text-[21px] font-bold leading-tight text-[#B80657] sm:text-[23px]">
            அல்கியாமா கோல்டு
          </div>
          <div className="mt-0.5 text-[13px] font-medium text-[#4B5563]">
            Al Qiyamah Gold Private Limited
          </div>
          <div className="mt-1 flex items-center justify-center gap-2.5">
            <span
              className="h-[1px] w-8 bg-gradient-to-l from-[#D4A017] to-transparent"
              aria-hidden="true"
            />
            <span className="text-[11px] font-medium italic text-[#B8860B]">
              Trust is our treasure
            </span>
            <span
              className="h-[1px] w-8 bg-gradient-to-r from-[#D4A017] to-transparent"
              aria-hidden="true"
            />
          </div>
        </div>

        {branchCode && (
          <div className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-[#F8D4E6] bg-[#FCEBF3] px-3.5 py-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              <StoreIcon className="h-5 w-5 shrink-0 text-[#B80657]" />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-bold leading-tight text-[#B80657]">
                  {branch ? `${branch.name} Branch` : `Branch ${branchCode}`}
                </div>
                <div className="mt-0.5 text-[11px] font-medium text-[#6B7280]">
                  {branch
                    ? `${branch.code}${branch.is_main ? ' • Head Office' : ''}`
                    : branchCode}
                </div>
              </div>
            </div>
            <Link
              to="/branches"
              className="shrink-0 text-[12px] font-semibold text-[#B80657] hover:underline"
            >
              Change Branch →
            </Link>
          </div>
        )}

        {!online && (
          <div
            data-testid="offline-login-indicator"
            className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2 text-xs font-medium text-amber-800"
          >
            <span className="h-2 w-2 shrink-0 rounded-full bg-amber-500" />
            <span>
              {hasOfflineAccount
                ? 'Offline Login — Sign in with your previously verified credentials'
                : 'Offline Mode — First login on this device requires an internet connection'}
            </span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div>
            <label
              htmlFor="login-username"
              className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-[#1F2937]"
            >
              <UserIcon className="h-3.5 w-3.5 text-[#C4075E]" />
              <span>Username</span>
            </label>
            <div className="relative">
              <UserIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C4075E]" />
              <input
                id="login-username"
                className="w-full rounded-xl border border-[#E5D5DD] bg-white py-2 pr-3.5 pl-10 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] transition focus:border-[#E6096F] focus:outline-none focus:ring-2 focus:ring-[#E6096F]/15"
                placeholder="Enter your username"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
                required
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="login-password"
              className="mb-1 flex items-center gap-1.5 text-[13px] font-semibold text-[#1F2937]"
            >
              <LockIcon className="h-3.5 w-3.5 text-[#C4075E]" />
              <span>Password</span>
            </label>
            <div className="relative">
              <LockIcon className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-[#C4075E]" />
              <input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                className="w-full rounded-xl border border-[#E5D5DD] bg-white py-2 pr-10 pl-10 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] transition focus:border-[#E6096F] focus:outline-none focus:ring-2 focus:ring-[#E6096F]/15"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute top-1/2 right-3 -translate-y-1/2 cursor-pointer text-[#6B7280] transition hover:text-[#B80657]"
              >
                <EyeIcon open={showPassword} className="h-4 w-4" />
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="mt-1 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#B80657] via-[#DF0A6E] to-[#F51D82] px-5 py-2.5 text-[14px] font-semibold text-white shadow-[0_6px_18px_rgba(214,11,108,0.34)] transition hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <CircleArrowRightIcon className="h-4 w-4" />
            <span>{loading ? 'Signing in…' : 'Sign In'}</span>
          </button>
        </form>

        <div className="mt-4 border-t border-[#F7E5EE] pt-3.5 text-center">
          <Link
            to="/branches"
            className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#B80657] hover:underline"
          >
            ← Back to All Branches
          </Link>
        </div>
      </div>
    </div>
  )
}
