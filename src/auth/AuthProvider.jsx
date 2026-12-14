import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './AuthContext'
import { apiUrl } from '../utils/apiUrl'

async function readSession() {
  const response = await fetch(apiUrl('/api/auth/session'), {
    credentials: 'include',
    cache: 'no-store',
  })
  if (!response.ok) return { authenticated: false }
  return response.json()
}

export default function AuthProvider({ children }) {
  const [state, setState] = useState({
    loading: true,
    authenticated: false,
    legacyDevAccess: false,
    account: null,
    accounts: [],
  })

  const refresh = useCallback(async () => {
    try {
      const session = await readSession()
      setState({
        loading: false,
        authenticated: Boolean(session?.authenticated),
        legacyDevAccess: Boolean(session?.legacyDevAccess),
        account: session?.account || null,
        accounts: Array.isArray(session?.accounts) ? session.accounts : [],
      })
      return session
    } catch {
      setState({
        loading: false,
        authenticated: false,
        legacyDevAccess: false,
        account: null,
        accounts: [],
      })
      return null
    }
  }, [])

  useEffect(() => {
    // Initial session restore is the external synchronization this effect owns.
    // oxlint-disable-next-line react/set-state-in-effect
    void refresh()
  }, [refresh])

  const setActiveAccount = useCallback((account) => {
    setState((current) => ({
      ...current,
      authenticated: Boolean(account),
      legacyDevAccess: false,
      account: account || null,
    }))
  }, [])

  const logout = useCallback(async () => {
    const response = await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      credentials: 'include',
      headers: { 'X-Requested-With': 'StoryStudio' },
    })
    if (!response.ok) {
      throw new Error('Logout could not be completed. Check the backend and try again.')
    }
    setState({
      loading: false,
      authenticated: false,
      legacyDevAccess: false,
      account: null,
      accounts: [],
    })
  }, [])

  const value = useMemo(
    () => ({ ...state, refresh, logout, setActiveAccount }),
    [logout, refresh, setActiveAccount, state],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
