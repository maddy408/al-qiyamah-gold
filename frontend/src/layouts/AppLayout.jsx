import { useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BranchFilterProvider, useBranchFilter } from '../context/BranchFilterContext'
import SyncStatusBadge from '../components/SyncStatusBadge'
import BrandLogo from '../components/BrandLogo'
import sidebarBanglesImg from '../assets/images/sidebar-bangles.png'

function NavIcon({ name }) {
  switch (name) {
    case 'dashboard':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 3.172 3.293 11.88a1 1 0 0 0 .707 1.707H5v6.414A1.5 1.5 0 0 0 6.5 21.5h3.75a.75.75 0 0 0 .75-.75v-4.5a1 1 0 0 1 2 0v4.5a.75.75 0 0 0 .75.75h3.75a1.5 1.5 0 0 0 1.5-1.5v-6.414h1a1 1 0 0 0 .707-1.707L12 3.172Z" />
        </svg>
      )
    case 'purchase':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M2.25 3a.75.75 0 0 0 0 1.5h1.386c.17 0 .318.114.362.278l2.558 9.592a3.752 3.752 0 0 0-2.806 3.63c0 .414.336.75.75.75h15.75a.75.75 0 0 0 0-1.5H5.378A2.25 2.25 0 0 1 7.5 15h11.218a.75.75 0 0 0 .674-.421 60.358 60.358 0 0 0 2.96-7.228.75.75 0 0 0-.525-.965A60.864 60.864 0 0 0 5.68 4.509l-.232-.867A1.875 1.875 0 0 0 3.636 2.25H2.25ZM3.75 20.25a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0ZM16.5 20.25a1.5 1.5 0 1 1 3 0 1.5 1.5 0 0 1-3 0Z" />
        </svg>
      )
    case 'bills':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" d="M5.625 1.5c-1.036 0-1.875.84-1.875 1.875v17.25c0 1.035.84 1.875 1.875 1.875h12.75c1.035 0 1.875-.84 1.875-1.875V12.75A3.75 3.75 0 0 0 16.5 9h-1.875a1.875 1.875 0 0 1-1.875-1.875V5.25A3.75 3.75 0 0 0 9 1.5H5.625ZM7.5 15a.75.75 0 0 1 .75-.75h7.5a.75.75 0 0 1 0 1.5h-7.5A.75.75 0 0 1 7.5 15Zm.75 2.25a.75.75 0 0 0 0 1.5H12a.75.75 0 0 0 0-1.5H8.25Z" clipRule="evenodd" />
          <path d="M12.971 1.816A5.23 5.23 0 0 1 14.25 5.25v1.875c0 .207.168.375.375.375H16.5a5.23 5.23 0 0 1 3.434 1.279 9.768 9.768 0 0 0-6.963-6.963Z" />
        </svg>
      )
    case 'customers':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M4.5 6.375a4.125 4.125 0 1 1 8.25 0 4.125 4.125 0 0 1-8.25 0ZM14.25 8.625a3.375 3.375 0 1 1 6.75 0 3.375 3.375 0 0 1-6.75 0ZM1.5 19.125a7.125 7.125 0 0 1 14.25 0v.003l-.001.119a.75.75 0 0 1-.363.63 13.067 13.067 0 0 1-6.761 1.873c-2.472 0-4.786-.684-6.76-1.873a.75.75 0 0 1-.364-.63l-.001-.122ZM17.25 19.128l-.001.144a2.25 2.25 0 0 1-.233.96 10.088 10.088 0 0 0 5.06-1.01.75.75 0 0 0 .42-.643 4.875 4.875 0 0 0-6.957-4.611 8.586 8.586 0 0 1 1.71 5.157v.003Z" />
        </svg>
      )
    case 'reports':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path d="M18.375 2.25c-1.035 0-1.875.84-1.875 1.875v15.75c0 1.035.84 1.875 1.875 1.875h.75c1.035 0 1.875-.84 1.875-1.875V4.125c0-1.036-.84-1.875-1.875-1.875h-.75ZM9.75 8.625c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v11.25c0 1.035-.84 1.875-1.875 1.875h-.75a1.875 1.875 0 0 1-1.875-1.875V8.625ZM3 13.125c0-1.036.84-1.875 1.875-1.875h.75c1.036 0 1.875.84 1.875 1.875v6.75c0 1.035-.84 1.875-1.875 1.875h-.75A1.875 1.875 0 0 1 3 19.875v-6.75Z" />
        </svg>
      )
    case 'settings':
      return (
        <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" fill="currentColor">
          <path fillRule="evenodd" d="M11.078 2.25c-.917 0-1.699.663-1.85 1.567L9.05 4.889c-.02.12-.115.26-.297.348a7.493 7.493 0 0 0-.986.57c-.166.115-.334.126-.45.083L6.3 5.508a1.875 1.875 0 0 0-2.282.819l-.922 1.597a1.875 1.875 0 0 0 .432 2.385l.84.692c.095.078.17.229.154.43a7.598 7.598 0 0 0 0 1.139c.015.2-.059.352-.153.43l-.841.692a1.875 1.875 0 0 0-.432 2.385l.922 1.597a1.875 1.875 0 0 0 2.282.818l1.019-.382c.115-.043.283-.031.45.082.312.214.641.405.985.57.182.088.277.228.297.35l.178 1.071c.151.904.933 1.567 1.85 1.567h1.844c.916 0 1.699-.663 1.85-1.567l.178-1.072c.02-.12.114-.26.297-.349.344-.165.673-.356.985-.57.167-.114.335-.125.45-.082l1.02.382a1.875 1.875 0 0 0 2.28-.819l.923-1.597a1.875 1.875 0 0 0-.432-2.385l-.84-.692c-.095-.078-.17-.229-.154-.43a7.614 7.614 0 0 0 0-1.139c-.016-.2.059-.352.153-.43l.84-.692c.708-.582.891-1.59.433-2.385l-.922-1.597a1.875 1.875 0 0 0-2.282-.818l-1.02.382c-.114.043-.282.031-.449-.083a7.49 7.49 0 0 0-.985-.57c-.183-.087-.277-.227-.297-.348l-.179-1.072a1.875 1.875 0 0 0-1.85-1.567h-1.843ZM12 15.75a3.75 3.75 0 1 0 0-7.5 3.75 3.75 0 0 0 0 7.5Z" clipRule="evenodd" />
        </svg>
      )
    default:
      return null
  }
}

const navItems = [
  { to: '/dashboard', label: 'Dashboard', icon: 'dashboard' },
  { to: '/bills/new', label: 'New Purchase', icon: 'purchase' },
  { to: '/bills', label: 'Bills', icon: 'bills', end: true },
  { to: '/customers', label: 'Customers', icon: 'customers' },
  { to: '/reports', label: 'Reports', icon: 'reports' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
]

function BranchSwitcher() {
  const { branches, branchId, setBranchId } = useBranchFilter()
  if (!branches.length) return null
  return (
    <div className="relative inline-flex min-w-0 items-center rounded-full border border-[#F2D3E2] bg-white shadow-[0_2px_8px_rgba(200,10,90,0.08)]">
      <span className="pointer-events-none pl-3.5 text-[#C80860]">
        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M5.223 2.25c-.497 0-.974.198-1.325.55l-1.3 1.298A3.75 3.75 0 0 0 7.5 9.75c.627.47 1.406.75 2.25.75.844 0 1.624-.28 2.25-.75.626.47 1.406.75 2.25.75.844 0 1.623-.28 2.25-.75a3.75 3.75 0 0 0 4.902-5.652l-1.3-1.299a1.875 1.875 0 0 0-1.325-.549H5.223Z" />
          <path fillRule="evenodd" d="M3 20.25v-8.755c1.42.674 3.08.673 4.5 0A5.234 5.234 0 0 0 9.75 12c.804 0 1.568-.182 2.25-.506a5.234 5.234 0 0 0 2.25.506c.804 0 1.567-.182 2.25-.506 1.42.674 3.08.675 4.5.001v8.755h.75a.75.75 0 0 1 0 1.5H2.25a.75.75 0 0 1 0-1.5H3Zm3-6a.75.75 0 0 1 .75-.75h3a.75.75 0 0 1 .75.75v3a.75.75 0 0 1-.75.75h-3a.75.75 0 0 1-.75-.75v-3Zm8.25-.75a.75.75 0 0 0-.75.75v5.25c0 .414.336.75.75.75h3a.75.75 0 0 0 .75-.75v-5.25a.75.75 0 0 0-.75-.75h-3Z" clipRule="evenodd" />
        </svg>
      </span>
      <select
        aria-label="Select branch"
        className="w-full min-w-0 appearance-none truncate bg-transparent py-1.5 pl-2 pr-8 text-[13px] font-medium text-[#1F2430] focus:outline-none cursor-pointer"
        value={branchId ?? ''}
        onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : null)}
      >
        <option value="">All Branches</option>
        {branches.map((b) => (
          <option key={b.id} value={b.id}>{b.name}</option>
        ))}
      </select>
      <span className="pointer-events-none absolute right-3 text-[#4B5563]">
        <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.168l3.71-3.938a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </span>
    </div>
  )
}

function LayoutInner() {
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  // Phone/tablet menu: close it after moving to a page, and on Escape.
  useEffect(() => setMenuOpen(false), [pathname])
  useEffect(() => {
    if (!menuOpen) return undefined
    const onKey = (e) => e.key === 'Escape' && setMenuOpen(false)
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menuOpen])

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex h-dvh overflow-hidden bg-[#FFF7FC] print-reset-layout">
      {menuOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className="fixed inset-0 z-40 bg-black/45 lg:hidden no-print"
        />
      )}
      <aside
        id="app-menu"
        className={`fixed inset-y-0 left-0 z-50 flex w-[250px] shrink-0 flex-col overflow-y-auto text-white transition-[translate,visibility] duration-200 no-print lg:visible lg:relative lg:z-auto lg:w-[222px] lg:translate-x-0 lg:overflow-visible ${
          menuOpen ? 'visible translate-x-0 shadow-2xl' : 'invisible -translate-x-full'
        }`}
        style={{
          background:
            'linear-gradient(180deg, #BE0155 0%, #AD034A 20%, #A60650 40%, #85053E 58%, #C5035A 78%, #BA014F 100%)',
        }}
      >
        {/* Brand Header */}
        <div className="px-4 pt-4 pb-3 text-center">
          <div className="mx-auto mb-2 inline-flex rounded-2xl bg-white/95 p-2 shadow-sm">
            <BrandLogo className="w-16" />
          </div>
          <div className="text-[19px] font-bold leading-[1.26] tracking-wide text-white">
            <div>அல் கியாமா</div>
            <div>கோல்டு</div>
          </div>
          <div className="mt-1 text-[12px] font-medium tracking-wide text-[#F5CB7D]">Al Qiyamah Gold</div>
        </div>

        {/* Navigation */}
        <nav className="relative z-10 flex-1 space-y-1.5 px-3 pt-2">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              onClick={() => setMenuOpen(false)}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-xl px-4 py-3 text-[14px] font-medium transition-all ${
                  isActive
                    ? 'text-white shadow-[0_6px_16px_rgba(0,0,0,0.22)]'
                    : 'text-white/90 hover:bg-white/10'
                }`
              }
              style={({ isActive }) =>
                isActive
                  ? { background: 'linear-gradient(90deg, #F0328C 0%, #EF2789 55%, #EC237F 100%)' }
                  : undefined
              }
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>

        {/* Exact Ornate Stacked Gold Bangles & Curved Gold Line Artwork */}
        <div className="pointer-events-none relative mt-auto hidden w-full select-none lg:block [@media(min-height:740px)]:block">
          <img
            src={sidebarBanglesImg}
            alt=""
            className="block h-[231px] w-full object-cover object-bottom"
          />
        </div>

        {/* Footer */}
        <div
          className="relative z-10 mt-4 flex h-[59px] shrink-0 items-center gap-2 border-t lg:mt-0 [@media(min-height:740px)]:mt-0 border-white/15 px-4 text-[12.5px] font-medium text-white/95"
          style={{ background: 'linear-gradient(180deg, #B5004D 0%, #BA014F 100%)' }}
        >
          <svg className="h-4 w-4 shrink-0 text-white/90" viewBox="0 0 24 24" fill="currentColor">
            <path fillRule="evenodd" d="M12.516 2.17a.75.75 0 0 0-1.032 0 11.209 11.209 0 0 1-7.877 3.08.75.75 0 0 0-.722.515A12.74 12.74 0 0 0 2.25 9.75c0 5.942 4.064 10.933 9.563 12.348a.749.749 0 0 0 .374 0c5.499-1.415 9.563-6.406 9.563-12.348 0-1.39-.223-2.73-.635-3.985a.75.75 0 0 0-.722-.516l-.143.001c-2.996 0-5.717-1.17-7.734-3.08Zm3.094 8.016a.75.75 0 1 0-1.22-.872l-3.236 4.53L9.53 12.22a.75.75 0 0 0-1.06 1.06l2.25 2.25a.75.75 0 0 0 1.14-.094l3.75-5.25Z" clipRule="evenodd" />
          </svg>
          <span>{isAdmin ? 'Admin - Head Office' : 'Branch Manager'}</span>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden print-reset-layout">
        {/* Top Header */}
        <header
          className="relative flex h-[60px] shrink-0 items-center justify-between gap-2 overflow-hidden border-b border-[#F6CFE2] px-3 no-print sm:px-5 lg:h-[68px] lg:px-7"
          style={{
            background: 'linear-gradient(90deg, #FFE5FE 0%, #FCBAE0 26%, #FDEBF7 58%, #FEEAF5 100%)',
          }}
        >
          {/* Flowing pink wave curves */}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 1378 68" preserveAspectRatio="none" fill="none">
            <path d="M180 0C360 55 540 58 780 12C950 -14 1150 18 1378 48V0H180Z" fill="#FFBFE2" fillOpacity="0.55" />
            <path d="M460 68C680 16 960 6 1378 34V68H460Z" fill="#FFD1EC" fillOpacity="0.45" />
          </svg>

          <div className="relative z-10 flex min-w-0 items-center gap-2 lg:gap-3">
            <button
              type="button"
              aria-label="Open menu"
              aria-expanded={menuOpen}
              aria-controls="app-menu"
              onClick={() => setMenuOpen(true)}
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#EAB8D0] bg-white text-[#C80860] lg:hidden"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                <path d="M4 7h16M4 12h16M4 17h16" />
              </svg>
            </button>
            <BranchSwitcher />
          </div>

          <div className="relative z-10 flex shrink-0 items-center gap-2 lg:gap-3.5">
            <SyncStatusBadge />
            <div className="hidden h-5 w-px bg-[#E3B8CE] md:block" />
            <div className="hidden items-center gap-2 text-[13px] font-medium text-[#1F2430] md:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E6096F]/35 bg-[#F7C5DA] text-[#B80452]">
                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
                  <path fillRule="evenodd" d="M7.5 6a4.5 4.5 0 1 1 9 0 4.5 4.5 0 0 1-9 0ZM3.751 20.105a8.25 8.25 0 0 1 16.498 0 .75.75 0 0 1-.437.695A18.683 18.683 0 0 1 12 22.5c-2.786 0-5.433-.608-7.812-1.7a.75.75 0 0 1-.437-.695Z" clipRule="evenodd" />
                </svg>
              </span>
              <span>{user?.name || 'Head Office Admin'}</span>
            </div>
            <button
              onClick={handleLogout}
              aria-label="Logout"
              className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-[#EAB8D0] bg-white px-3 py-1.5 sm:px-4 lg:min-h-0 text-[13px] font-medium text-[#374151] shadow-[0_2px_6px_rgba(0,0,0,0.04)] transition-colors hover:bg-[#FFF5F9] cursor-pointer"
            >
              <svg className="h-4 w-4 text-[#C80860]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span className="hidden sm:inline">Logout</span>
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main
          className="flex-1 overflow-auto px-3 py-4 print-reset-layout sm:px-5 lg:px-7 lg:py-5"
          style={{ background: 'linear-gradient(135deg, #FDFBFE 0%, #FDF6FD 50%, #FFF5FD 100%)' }}
        >
          <Outlet />
        </main>
      </div>
    </div>
  )
}

export default function AppLayout() {
  return (
    <BranchFilterProvider>
      <LayoutInner />
    </BranchFilterProvider>
  )
}
