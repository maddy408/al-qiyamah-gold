import { createContext, useContext, useEffect, useState } from 'react'
import { api } from '../api/client'
import { useAuth } from './AuthContext'

const BranchFilterContext = createContext(null)

/**
 * "Which branch am I looking at" selector (null = all branches combined).
 * Available to Head Office and all branch users for cross-branch viewing.
 */
export function BranchFilterProvider({ children }) {
  const { user } = useAuth()
  const [branches, setBranches] = useState([])
  const userKey = `${user?.id ?? ''}:${user?.branch_id ?? ''}`
  const [prevUserKey, setPrevUserKey] = useState(userKey)
  const [branchId, setBranchId] = useState(() => user?.branch_id ?? null)

  if (userKey !== prevUserKey) {
    setPrevUserKey(userKey)
    setBranchId(user?.branch_id ?? null)
  }

  useEffect(() => {
    if (!user) return
    api.get('/branches').then((res) => setBranches(res.branches)).catch(() => {})
  }, [user])

  return (
    <BranchFilterContext.Provider value={{ branches, branchId, setBranchId }}>
      {children}
    </BranchFilterContext.Provider>
  )
}

export function useBranchFilter() {
  const ctx = useContext(BranchFilterContext)
  if (!ctx) throw new Error('useBranchFilter must be used within BranchFilterProvider')
  return ctx
}
