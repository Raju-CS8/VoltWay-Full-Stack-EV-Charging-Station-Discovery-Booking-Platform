import { useState, type ComponentProps } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ApiError, type User } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { FormField } from '../components/FormField'

const HOME_BY_ROLE: Record<User['role'], string> = {
  DRIVER: '/explore',
  OWNER: '/owner',
  ADMIN: '/admin',
}

export function LoginPage() {
  const { status, user, login } = useAuth()
  const location = useLocation()
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)

  // Set by the route guard when it redirects a visitor here.
  const requestedPath = (location.state as { from?: string } | null)?.from

  if (status === 'authenticated' && user) {
    return <Navigate to={requestedPath?.startsWith(HOME_BY_ROLE[user.role]) ? requestedPath : HOME_BY_ROLE[user.role]} replace />
  }

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)
    try {
      await login(String(form.get('email')), String(form.get('password')))
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4 py-8">
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Log in to ChargeSlot</h1>

        {error && (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error.message}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            required
            error={error?.fields.email}
          />
          <FormField
            label="Password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            error={error?.fields.password}
          />

          <Link to="/forgot-password" className="block text-sm text-primary underline">
            Forgot password?
          </Link>

          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary transition-opacity disabled:opacity-60"
          >
            {submitting && (
              <span
                aria-hidden="true"
                className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent"
              />
            )}
            {submitting ? 'Logging in…' : 'Log in'}
          </button>
        </form>

        <p className="text-sm text-muted">
          New here?{' '}
          <Link to="/signup" className="text-primary underline">
            Create an account
          </Link>
        </p>
      </div>
    </main>
  )
}
