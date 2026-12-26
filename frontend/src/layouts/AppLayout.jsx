import { NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { BranchFilterProvider, useBranchFilter } from '../context/BranchFilterContext'
import SyncStatusBadge from '../components/SyncStatusBadge'

const navItems = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/bills/new', label: 'New Purchase' },
  { to: '/bills', label: 'Bills' },
  { to: '/customers', label: 'Customers' },
  { to: '/reports', label: 'Reports' },
  { to: '/settings', label: 'Settings' },
]

function BranchSwitcher() {
  const { isAdmin } = useAuth()
  const { branches, branchId, setBranchId } = useBranchFilter()
  if (!isAdmin) return null
  return (
    <select
      className="input !py-1.5 !w-auto text-sm"
      value={branchId ?? ''}
      onChange={(e) => setBranchId(e.target.value ? Number(e.target.value) : null)}
    >
      <option value="">All Branches</option>
      {branches.map((b) => (
        <option key={b.id} value={b.id}>{b.name}</option>
      ))}
    </select>
  )
}

function LayoutInner() {
  const { user, logout, isAdmin } = useAuth()
  const navigate = useNavigate()

  async function handleLogout() {
    await logout()
    navigate('/login')
  }

  return (
    <div className="flex h-screen bg-gray-50">
      <aside className="flex w-56 flex-col bg-brand-purple text-white no-print">
        <div className="px-4 py-5 border-b border-white/10">
          <div className="text-lg font-bold leading-tight">அல்கியாமா கோல்டு</div>
          <div className="text-xs text-brand-gold-light">Al Qiyamah Gold</div>
        </div>
        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              className={({ isActive }) =>
                `block rounded-md px-3 py-2 text-sm font-medium ${
                  isActive ? 'bg-brand-magenta text-white' : 'text-white/80 hover:bg-white/10'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-white/10 p-3 text-xs text-white/60">
          {isAdmin ? 'Admin · Head Office' : 'Branch Manager'}
        </div>
      </aside>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex items-center justify-between border-b bg-white px-6 py-3 no-print">
          <div className="flex items-center gap-3">
            <BranchSwitcher />
          </div>
          <div className="flex items-center gap-4">
            <SyncStatusBadge />
            <span className="text-sm text-gray-600">{user?.name}</span>
            <button onClick={handleLogout} className="btn-outline !py-1 !px-3 text-sm">Logout</button>
          </div>
        </header>
        <main className="flex-1 overflow-auto p-6">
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
