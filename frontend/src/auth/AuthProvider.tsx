import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { apiRequest, refreshSession, setAccessToken } from '../api/client'
import type { AuthSession, User } from '../api/client'
import { AuthContext, type AuthStatus } from './useAuth'

interface AuthState {
  status: AuthStatus
  user: User | null
}

const LOADING: AuthState = { status: 'loading', user: null }
const ANONYMOUS: AuthState = { status: 'anonymous', user: null }
const UNAVAILABLE: AuthState = { status: 'unavailable', user: null }

const signedIn = (user: User): AuthState => ({ status: 'authenticated', user })

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>(LOADING)
  const [attempt, setAttempt] = useState(0)

  // The access token lives in memory, so a page load starts by using the refresh cookie.
  useEffect(() => {
    let active = true
    refreshSession()
      .then((session) => {
        if (active) setState(session ? signedIn(session.user) : ANONYMOUS)
      })
      .catch(() => {
        if (active) setState(UNAVAILABLE)
      })
    return () => {
      active = false
    }
  }, [attempt])

  const login = useCallback(async (email: string, password: string) => {
    const session = await apiRequest<AuthSession>('/auth/login', {
      method: 'POST',
      body: { email, password },
    })
    setAccessToken(session.access_token)
    setState(signedIn(session.user))
    return session.user
  }, [])

  // State is cleared only after the server has ended the session.
  const logout = useCallback(async () => {
    await apiRequest<void>('/auth/logout', { method: 'POST' })
    setAccessToken(null)
    setState(ANONYMOUS)
  }, [])

  const retry = useCallback(() => {
    setState(LOADING)
    setAttempt((count) => count + 1)
  }, [])

  const value = useMemo(
    () => ({ ...state, login, logout, retry }),
    [state, login, logout, retry],
  )

  return <AuthContext value={value}>{children}</AuthContext>
}