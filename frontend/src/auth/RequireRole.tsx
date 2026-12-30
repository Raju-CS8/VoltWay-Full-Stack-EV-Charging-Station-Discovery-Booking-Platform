import { Link, Navigate, Outlet, useLocation } from 'react-router-dom'
import type { User } from '../api/client'
import { useAuth } from './useAuth'

/** Wraps routes that only the listed roles may open. */
export function RequireRole({ roles }: { roles: readonly User['role'][] }) {
  const { user } = useAuth()
  const location = useLocation()

  if (!user) {
    // LoginPage reads "from" to send the visitor back here afterwards.
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }

  if (!roles.includes(user.role)) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-2xl font-bold">No access</h1>
        <p className="text-muted">Your account cannot open this page.</p>
        <Link to="/" className="text-primary underline">
          Go to the start page
        </Link>
      </main>
    )
  }

  return <Outlet />
}