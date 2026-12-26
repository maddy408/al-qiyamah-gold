import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from './AuthContext'

const BranchFilterContext = createContext(null)

/**
 * Admin-only "which branch am I looking at" selector (null = all branches combined).
 * Managers never see this — their branch is fixed server-side from the session.
 */
export function BranchFilterProvider({ children }) {
  const { user, isAdmin } = useAuth()
  const [branches, setBranches] = useState([])
  const [branchId, setBranchId] = useState(null)

  useEffect(() => {
    if (!user) return
    api.get('/branches').then((res) => setBranches(res.branches)).catch(() => {})
  }, [user])

  return (
    <BranchFilterContext.Provider value={{ branches, branchId: isAdmin ? branchId : user?.branch_id, setBranchId }}>
      {children}
    </BranchFilterContext.Provider>
  )
}

export function useBranchFilter() {
  const ctx = useContext(BranchFilterContext)
  if (!ctx) throw new Error('useBranchFilter must be used within BranchFilterProvider')
  return ctx
}
