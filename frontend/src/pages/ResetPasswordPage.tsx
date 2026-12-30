import { useState, type ComponentProps } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [changed, setChanged] = useState(false)

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)
    try {
      await apiRequest('/auth/reset', {
        method: 'POST',
        body: { ...Object.fromEntries(form), token },
      })
      setChanged(true)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4 py-8">
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-bold">
          {changed ? 'Password changed' : 'Choose a new password'}
        </h1>

        {error && (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error.message}
          </p>
        )}

        {!token && <p>This link is incomplete. Open the full link you were sent.</p>}

        {token && !changed && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              label="New password"
              name="password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={128}
              required
              error={error?.fields.password}
            />
            <FormField
              label="Confirm new password"
              name="confirm_password"
              type="password"
              autoComplete="new-password"
              required
              error={error?.fields.confirm_password}
            />
            <SubmitButton pending={submitting} label="Change password" pendingLabel="Saving…" />
          </form>
        )}

        <Link to="/login" className="block text-primary underline">
          Go to log in
        </Link>
      </div>
    </main>
  )
}