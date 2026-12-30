import { useState, type ComponentProps } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

const ROLE_OPTIONS = [
  { value: 'DRIVER', label: 'Driver' },
  { value: 'OWNER', label: 'Station owner' },
]

const CARD = 'space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm'
const PAGE = 'mx-auto flex min-h-screen w-full max-w-sm flex-col justify-center px-4 py-8'

export function SignupPage() {
  const { status } = useAuth()
  const [error, setError] = useState<ApiError | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [sentTo, setSentTo] = useState<string | null>(null)

  if (status === 'authenticated') return <Navigate to="/" replace />

  const handleSubmit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get('email'))
    setSubmitting(true)
    setError(null)
    try {
      await apiRequest('/auth/signup', {
        method: 'POST',
        body: {
          ...Object.fromEntries(form),
          accept_terms: form.has('accept_terms'),
        },
      })
      setSentTo(email)
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setSubmitting(false)
    }
  }

  if (sentTo) {
    return (
      <main className={PAGE}>
        <div className={CARD}>
          <h1 className="text-2xl font-bold">Check your email</h1>
          <p>We sent a verification link to {sentTo}.</p>
          <p className="text-sm text-muted">
            Demo: the link is printed in the server log instead of being emailed.
          </p>
          <Link to="/login" className="text-primary underline">
            Go to log in
          </Link>
        </div>
      </main>
    )
  }

  return (
    <main className={PAGE}>
      <div className={CARD}>
        <h1 className="text-2xl font-bold">Create your account</h1>

        {error && (
          <p role="alert" className="rounded-lg border border-danger px-3 py-2 text-sm text-danger">
            {error.message}
          </p>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField
            label="Name"
            name="name"
            autoComplete="name"
            maxLength={100}
            required
            error={error?.fields.name}
          />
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
            autoComplete="new-password"
            minLength={8}
            maxLength={128}
            required
            error={error?.fields.password}
          />
          <FormField
            label="Confirm password"
            name="confirm_password"
            type="password"
            autoComplete="new-password"
            required
            error={error?.fields.confirm_password}
          />

          <fieldset className="space-y-1">
            <legend className="font-medium">I am a</legend>
            {ROLE_OPTIONS.map((option, index) => (
              <label key={option.value} className="flex items-center gap-2">
                <input
                  type="radio"
                  name="role"
                  value={option.value}
                  defaultChecked={index === 0}
                />
                {option.label}
              </label>
            ))}
            {error?.fields.role && <p className="text-sm text-danger">{error.fields.role}</p>}
          </fieldset>

          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" name="accept_terms" required className="mt-1" />
            <span>
              I accept the{' '}
              <Link to="/terms" className="text-primary underline">
                terms
              </Link>
            </span>
          </label>

          <SubmitButton pending={submitting} label="Sign up" pendingLabel="Creating account…" />
        </form>

        <p className="text-sm text-muted">
          Already have an account?{' '}
          <Link to="/login" className="text-primary underline">
            Log in
          </Link>
        </p>
      </div>
    </main>
  )
}