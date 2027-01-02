import { useState, type ComponentProps } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { AuthLayout } from '../components/AuthLayout'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'

const ROLE_OPTIONS = [
  { value: 'DRIVER', label: 'Driver', hint: 'Find and book chargers' },
  { value: 'OWNER', label: 'Station owner', hint: 'List your chargers' },
]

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
        body: { ...Object.fromEntries(form), accept_terms: form.has('accept_terms') },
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
      <AuthLayout title="Verify your account">
        <p>A verification link was created for {sentTo}.</p>
        <p className="text-sm text-muted">
          Demo: the link is written to the server log instead of being emailed.
        </p>
        <Link to="/login" className="text-primary underline">
          Go to log in
        </Link>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout title="Create your account">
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

        <fieldset>
          <legend className="pb-2 font-medium">I am a</legend>
          <div className="grid grid-cols-2 gap-3">
            {ROLE_OPTIONS.map((option, index) => (
              <label
                key={option.value}
                className="cursor-pointer rounded-xl border border-border p-3 transition-colors has-checked:border-primary has-checked:bg-primary/10"
              >
                <span className="flex items-center gap-2 font-semibold">
                  <input
                    type="radio"
                    name="role"
                    value={option.value}
                    defaultChecked={index === 0}
                  />
                  {option.label}
                </span>
                <span className="block pt-1 text-xs text-muted">{option.hint}</span>
              </label>
            ))}
          </div>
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

      <p className="text-center text-sm text-muted">
        Already have an account?{' '}
        <Link to="/login" className="text-primary underline">
          Log in
        </Link>
      </p>
    </AuthLayout>
  )
}