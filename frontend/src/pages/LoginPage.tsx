import { useState, type ComponentProps } from 'react'
import { Link, Navigate, useLocation } from 'react-router-dom'
import { ApiError, type User } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AuthLayout } from '../components/AuthLayout'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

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
    const home = HOME_BY_ROLE[user.role]
    return <Navigate to={requestedPath?.startsWith(home) ? requestedPath : home} replace />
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
    <AuthLayout title="Log in to ChargeSlot">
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
        <Link to="/forgot-password" className="block text-right text-sm text-primary underline">
          Forgot password?
        </Link>
        <SubmitButton pending={submitting} label="Log in" pendingLabel="Logging in…" />
      </form>

      <p className="text-center text-sm text-muted">
        New here?{' '}
        <Link to="/signup" className="text-primary underline">
          Create an account
        </Link>
      </p>
    </AuthLayout>
  )
}