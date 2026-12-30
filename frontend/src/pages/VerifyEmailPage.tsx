import { useState, type ComponentProps } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { SubmitButton } from '../components/SubmitButton'

export function VerifyEmailPage() {
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [verified, setVerified] = useState(false)

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      await apiRequest('/auth/verify', { method: 'POST', body: { token } })
      setVerified(true)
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
          {verified ? 'Email verified' : 'Verify your email'}
        </h1>

        {error && (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error.message}
          </p>
        )}

        {!token && <p>This link is incomplete. Open the full link you were sent.</p>}

        {token && !verified && (
          <form onSubmit={handleSubmit}>
            <SubmitButton pending={submitting} label="Verify my email" pendingLabel="Verifying…" />
          </form>
        )}

        <Link to="/login" className="block text-primary underline">
          Go to log in
        </Link>
      </div>
    </main>
  )
}