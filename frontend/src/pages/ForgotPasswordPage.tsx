import { useState, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

export function ForgotPasswordPage() {
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    setSubmitting(true)
    setError(null)
    try {
      // The server sends the same reply whether or not the account exists.
      const response = await apiRequest<{ message: string }>('/auth/forgot', {
        method: 'POST',
        body: { email: form.get('email') },
      })
      setMessage(response.message)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4 py-8">
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Reset your password</h1>

        {error && (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error.message}
          </p>
        )}

        {message ? (
          <>
            <p role="status">{message}</p>
            <p className="text-sm text-muted">
              Demo: the link is printed in the server log instead of being emailed.
            </p>
          </>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              label="Email"
              name="email"
              type="email"
              autoComplete="email"
              required
              error={error?.fields.email}
            />
            <SubmitButton pending={submitting} label="Send reset link" pendingLabel="Sending..." />
          </form>
        )}

        <Link to="/login" className="block text-primary underline">
          Back to log in
        </Link>
      </div>
    </main>
  )
}
