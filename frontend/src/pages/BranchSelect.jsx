import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api } from '../api/client'
import { getDb } from '../offline/db'
import BrandLogo from '../components/BrandLogo'
import necklaceBg from '../assets/images/branch-necklace.jpg'

function CrownIcon({ className = 'w-3.5 h-3.5' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M3 18h18v2H3v-2zm0-2l-1-9 5.5 4L12 4l4.5 7L22 7l-1 9H3z" />
    </svg>
  )
}

function PhoneIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M6.62 10.79a15.05 15.05 0 006.59 6.59l2.2-2.2a1 1 0 011.01-.24c1.12.37 2.33.57 3.58.57a1 1 0 011 1V20a1 1 0 01-1 1C10.61 21 3 13.39 3 4a1 1 0 011-1h3.5a1 1 0 011 1c0 1.25.2 2.46.57 3.58a1 1 0 01-.25 1.01l-2.2 2.2z" />
    </svg>
  )
}

function ArrowRightIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" d="M4 10h12m0 0l-4.5-4.5M16 10l-4.5 4.5" />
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

export default function BranchSelect() {
  const navigate = useNavigate()
  const [branches, setBranches] = useState([])
  const [error, setError] = useState('')

  useEffect(() => {
    api
      .get('/public/branches')
      .then(async (res) => {
        const list = res.branches || []
        setBranches(list)
        try {
          const db = await getDb()
          const tx = db.transaction('branches', 'readwrite')
          await Promise.all(list.map((b) => tx.objectStore('branches').put(b)))
          await tx.done
        } catch {
          /* ignore cache write failure */
        }
      })
      .catch(async () => {
        try {
          const db = await getDb()
          const cached = await db.getAll('branches')
          if (cached.length > 0) {
            setBranches(cached)
            return
          }
        } catch {
          /* ignore */
        }
        setError('Could not load branches. Check your connection and reload.')
      })
  }, [])

  return (
    <div className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-gradient-to-br from-[#FFE8F3] via-[#FFF9FC] to-[#FFE2F0] px-4 py-4 sm:py-5">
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
          <linearGradient id="topWaveMain" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#8B023F" />
            <stop offset="50%" stopColor="#C8075E" />
            <stop offset="100%" stopColor="#F02382" />
          </linearGradient>
          <linearGradient id="topWaveAccent" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#E6096F" stopOpacity="0.35" />
            <stop offset="100%" stopColor="#FF75B5" stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id="goldRibbonTop" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#C89323" />
            <stop offset="45%" stopColor="#F7E29B" />
            <stop offset="100%" stopColor="#D4A017" stopOpacity="0.2" />
          </linearGradient>
        </defs>
        <path
          d="M0 0 H580 C430 12, 320 45, 220 115 C140 170, 65 185, 0 175 Z"
          fill="url(#topWaveAccent)"
        />
        <path
          d="M0 0 H450 C310 10, 220 48, 155 110 C95 166, 42 174, 0 165 Z"
          fill="url(#topWaveMain)"
        />
        <path
          d="M0 165 C42 174, 95 166, 155 110 C220 48, 310 10, 450 0"
          stroke="url(#goldRibbonTop)"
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

      {/* Left-edge subtle mandala ornaments */}
      <MandalaDecoration className="pointer-events-none absolute top-[22%] -left-20 hidden h-56 w-56 text-[#C99178]/20 sm:block" />
      <MandalaDecoration className="pointer-events-none absolute -bottom-16 -left-20 hidden h-64 w-64 text-[#C99178]/20 sm:block" />

      {/* Bottom-right flowing magenta & gold wave */}
      <svg
        viewBox="0 0 600 240"
        fill="none"
        preserveAspectRatio="none"
        className="pointer-events-none absolute right-0 bottom-0 h-20 w-52 sm:h-32 sm:w-[360px] lg:h-36 lg:w-[460px]"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id="bottomWaveMain" x1="1" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#8B023F" />
            <stop offset="55%" stopColor="#C8075E" />
            <stop offset="100%" stopColor="#EE1E7D" />
          </linearGradient>
          <linearGradient id="goldRibbonBottom" x1="0" y1="1" x2="1" y2="0">
            <stop offset="0%" stopColor="#D4A017" stopOpacity="0.15" />
            <stop offset="55%" stopColor="#F7E29B" />
            <stop offset="100%" stopColor="#C89323" />
          </linearGradient>
        </defs>
        <path
          d="M600 240 H60 C175 232, 265 202, 360 155 C445 112, 520 75, 600 68 Z"
          fill="url(#bottomWaveMain)"
        />
        <path
          d="M60 240 C175 232, 265 202, 360 155 C445 112, 520 75, 600 68"
          stroke="url(#goldRibbonBottom)"
          strokeWidth="4.5"
          strokeLinecap="round"
        />
      </svg>

      {/* Main Content */}
      <div className="relative z-10 mx-auto flex w-full max-w-[760px] flex-col items-center">
        {/* Brand Logo with flanking subtle gold lines */}
        <div className="relative flex items-center justify-center">
          <span
            className="pointer-events-none absolute right-full bottom-[5px] mr-2 hidden h-[1px] w-9 bg-gradient-to-l from-[#D4A017]/75 to-transparent sm:block"
            aria-hidden="true"
          />
          <BrandLogo className="w-20 select-none mix-blend-multiply sm:w-24" />
          <span
            className="pointer-events-none absolute left-full bottom-[5px] ml-2 hidden h-[1px] w-9 bg-gradient-to-r from-[#D4A017]/75 to-transparent sm:block"
            aria-hidden="true"
          />
        </div>

        {/* Heading with flanking gold divider lines */}
        <div className="mt-1.5 flex w-full max-w-[680px] items-center justify-center gap-3 sm:gap-5">
          <span
            className="hidden h-[1px] flex-1 max-w-[140px] bg-gradient-to-r from-transparent via-[#D4A017]/60 to-[#D4A017] sm:block"
            aria-hidden="true"
          />
          <h1 className="text-center text-[20px] font-bold leading-tight tracking-tight text-[#B80657] sm:text-[24px]">
            Select Your Branch
          </h1>
          <span
            className="hidden h-[1px] flex-1 max-w-[140px] bg-gradient-to-l from-transparent via-[#D4A017]/60 to-[#D4A017] sm:block"
            aria-hidden="true"
          />
        </div>
        <p className="mt-0.5 text-center text-[13px] font-medium text-[#374151]">
          Choose a branch to continue to its login
        </p>

        {error && (
          <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-2 text-xs text-red-700 shadow-xs sm:text-sm">
            {error}
          </div>
        )}

        {/* Branch Cards Grid */}
        <div className="mt-4 grid w-full grid-cols-1 gap-3.5 sm:mt-5 sm:grid-cols-2 sm:gap-4">
          {branches.map((b) => (
            <div
              key={b.code}
              role="button"
              tabIndex={0}
              onClick={() => navigate(`/login/${b.code}`)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  navigate(`/login/${b.code}`)
                }
              }}
              className="group relative flex cursor-pointer flex-col overflow-hidden rounded-[18px] border border-[#F5D0E2] bg-white px-4 py-3.5 text-left shadow-[0_8px_22px_-6px_rgba(190,24,93,0.10),0_2px_6px_rgba(0,0,0,0.03)] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#E6096F]/45 hover:shadow-[0_12px_28px_-6px_rgba(190,24,93,0.18)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E6096F] sm:px-5 sm:py-4"
            >
              {/* Subtle soft pink wave inside card bottom */}
              <svg
                viewBox="0 0 400 120"
                fill="none"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-x-0 bottom-0 h-16 w-full"
                aria-hidden="true"
              >
                <path
                  d="M0 55 C110 25, 220 75, 400 28 L400 120 L0 120 Z"
                  fill="#FFF2F8"
                />
              </svg>

              <div className="relative z-10 flex flex-1 flex-col">
                {/* Top Badges Row */}
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-[#FCE7F1] px-3 py-0.5 text-[11px] font-bold tracking-wide text-[#C4075E] uppercase">
                    {b.code}
                  </span>
                  {Boolean(b.is_main) && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-[#FCE18A] via-[#F2C357] to-[#E5A93B] px-3 py-0.5 text-[11px] font-semibold text-[#3B2606] shadow-[0_2px_6px_rgba(212,160,23,0.25)]">
                      <CrownIcon className="h-3 w-3 text-[#3B2606]" />
                      <span>Head Office</span>
                    </span>
                  )}
                </div>

                {/* Branch Name & Tamil Name */}
                <div className="mt-2 text-[17px] font-bold leading-snug text-[#111827] sm:text-[19px]">
                  {b.name}
                </div>
                {b.name_ta && (
                  <div className="mt-0.5 text-[13px] font-medium text-[#374151]">
                    {b.name_ta}
                  </div>
                )}

                {/* Phone Number */}
                {b.phone && (
                  <div className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#1F2937]">
                    <PhoneIcon className="h-3.5 w-3.5 shrink-0 text-[#C80863]" />
                    <span>{b.phone}</span>
                  </div>
                )}

                {/* Login CTA Button */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation()
                    navigate(`/login/${b.code}`)
                  }}
                  className="mt-3 flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#B80657] via-[#DF0A6E] to-[#F51D82] px-4 py-2 text-[13px] font-semibold text-white shadow-[0_4px_12px_rgba(214,11,108,0.30)] transition-all duration-200 group-hover:brightness-105 group-hover:shadow-[0_6px_16px_rgba(214,11,108,0.38)]"
                >
                  <span>Login to this branch</span>
                  <ArrowRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
