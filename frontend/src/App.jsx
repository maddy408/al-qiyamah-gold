import { Routes, Route, Navigate } from 'react-router-dom'
import { useAuth } from './context/AuthContext'
import AppLayout from './layouts/AppLayout'
import ProtectedRoute from './components/ProtectedRoute'
import AdminRoute from './components/AdminRoute'

import Splash from './pages/Splash'
import BranchSelect from './pages/BranchSelect'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import CustomerList from './pages/customers/CustomerList'
import CustomerForm from './pages/customers/CustomerForm'
import CustomerDetail from './pages/customers/CustomerDetail'
import BillForm from './pages/bills/BillForm'
import BillList from './pages/bills/BillList'
import BillView from './pages/bills/BillView'
import Reports from './pages/reports/Reports'
import SettingsHome from './pages/settings/SettingsHome'
import Branches from './pages/settings/Branches'
import Users from './pages/settings/Users'
import AuditLog from './pages/settings/AuditLog'
import ChangePassword from './pages/settings/ChangePassword'

import PublicHome from './pages/public/PublicHome'
import AdminRateLogin from './pages/public/AdminRateLogin'
import AdminRateUpdate from './pages/public/AdminRateUpdate'

export default function App() {
  const { ready } = useAuth()
  if (!ready) {
    return (
      <div className="flex h-screen items-center justify-center text-gray-500">Loading…</div>
    )
  }

  return (
    <Routes>
      {/* Splash -> branch picker -> per-branch login, shown by default on a fresh load */}
      <Route path="/" element={<Splash />} />
      <Route path="/branches" element={<BranchSelect />} />

      {/* Public company website */}
      <Route path="/site" element={<PublicHome />} />
      <Route path="/site/admin" element={<AdminRateLogin />} />
      <Route path="/site/admin/rate" element={<AdminRateUpdate />} />

      {/* Billing application login */}
      <Route path="/login" element={<Login />} />
      <Route path="/login/:branchCode" element={<Login />} />

      {/* Billing application (protected) — pathless layout route, so child
          paths below resolve as top-level URLs (e.g. "/dashboard", "/bills") */}
      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="dashboard" element={<Dashboard />} />
        <Route path="customers" element={<CustomerList />} />
        <Route path="customers/new" element={<CustomerForm />} />
        <Route path="customers/:id" element={<CustomerDetail />} />
        <Route path="customers/:id/edit" element={<CustomerForm />} />
        <Route path="bills" element={<BillList />} />
        <Route path="bills/new" element={<BillForm />} />
        <Route path="bills/:id/edit" element={<BillForm />} />
        <Route path="bills/:id" element={<BillView />} />
        <Route path="reports" element={<Reports />} />
        <Route path="settings" element={<SettingsHome />} />
        <Route path="settings/change-password" element={<ChangePassword />} />
        <Route
          path="settings/branches"
          element={
            <AdminRoute>
              <Branches />
            </AdminRoute>
          }
        />
        <Route
          path="settings/users"
          element={
            <AdminRoute>
              <Users />
            </AdminRoute>
          }
        />
        <Route
          path="settings/audit-log"
          element={
            <AdminRoute>
              <AuditLog />
            </AdminRoute>
          }
        />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  )
}
