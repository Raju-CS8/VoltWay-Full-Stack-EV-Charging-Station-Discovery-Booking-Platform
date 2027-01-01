import { useEffect, useState, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { ApiError, apiRequest } from '../api/client'
import { useAuth } from '../auth/useAuth'
import { FormField } from '../components/FormField'
import { SubmitButton } from '../components/SubmitButton'
import { getTheme, setTheme, type Theme } from '../theme'

interface Profile {
  name: string
  email: string
  phone: string | null
}

const CARD = 'space-y-4 rounded-2xl border border-border bg-card p-6'

export function SettingsPage() {
  const { logout } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState<'profile' | 'password' | 'sessions' | null>(null)
  const [theme, setChosenTheme] = useState<Theme>(getTheme)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<Profile>('/account', { signal: controller.signal })
      .then(setProfile)
      .catch((cause) => {
        if (!controller.signal.aborted) setError(cause as ApiError)
      })
    return () => controller.abort()
  }, [])

  const run = async (kind: 'profile' | 'password' | 'sessions', action: () => Promise<void>) => {
    setPending(kind)
    setError(null)
    setMessage(null)
    try {
      await action()
    } catch (cause) {
      setError(cause instanceof ApiError ? cause : new ApiError(0))
    } finally {
      setPending(null)
    }
  }

  const saveProfile: ComponentProps<'form'>['onSubmit'] = (event) => {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    void run('profile', async () => {
      const saved = await apiRequest<Profile>('/account', {
        method: 'PUT',
        body: { name: form.get('name'), phone: String(form.get('phone')).trim() || null },
      })
      setProfile(saved)
      setMessage('Profile saved.')
    })
  }

  const changePassword: ComponentProps<'form'>['onSubmit'] = (event) => {
    event.preventDefault()
    const body = Object.fromEntries(new FormData(event.currentTarget))
    void run('password', async () => {
      await apiRequest('/account/password', { method: 'POST', body })
      window.alert('Password changed. Log in again.')
      await logout()
    })
  }

  const logoutEverywhere = () => {
    if (!window.confirm('Log out of all devices, including this one?')) return
    void run('sessions', async () => {
      await apiRequest('/account/logout-all', { method: 'POST' })
      await logout()
    })
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-md space-y-4 px-4 py-8">
      <Link to="/" className="text-primary underline">
        Back
      </Link>
      <h1 className="text-2xl font-bold">Settings</h1>
      {error && (
        <p role="alert" className="text-danger">
          {error.message}
        </p>
      )}
      {message && <p role="status">{message}</p>}

      {profile && (
        <form onSubmit={saveProfile} className={CARD}>
          <h2 className="font-semibold">Profile</h2>
          <p className="text-sm text-muted">{profile.email}</p>
          <FormField label="Name" name="name" defaultValue={profile.name} maxLength={100} required error={error?.fields.name} />
          <FormField label="Phone" name="phone" type="tel" defaultValue={profile.phone ?? ''} error={error?.fields.phone} />
          <SubmitButton pending={pending === 'profile'} label="Save profile" pendingLabel="Saving…" />
        </form>
      )}

      <form onSubmit={changePassword} className={CARD}>
        <h2 className="font-semibold">Change password</h2>
        <FormField label="Current password" name="current_password" type="password" autoComplete="current-password" required />
        <FormField label="New password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required error={error?.fields.password} />
        <FormField label="Confirm new password" name="confirm_password" type="password" autoComplete="new-password" required error={error?.fields.confirm_password} />
        <SubmitButton pending={pending === 'password'} label="Change password" pendingLabel="Changing…" />
      </form>

      <section className={CARD}>
        <h2 className="font-semibold">Theme</h2>
        <select
          aria-label="Theme"
          value={theme}
          onChange={(event) => {
            const chosen = event.target.value as Theme
            setTheme(chosen)
            setChosenTheme(chosen)
          }}
          className="w-full rounded-lg border border-border bg-card px-3 py-2"
        >
          <option value="system">Same as device</option>
          <option value="light">Light</option>
          <option value="dark">Dark</option>
        </select>
      </section>

      <button
        type="button"
        onClick={logoutEverywhere}
        disabled={pending === 'sessions'}
        className="w-full rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
      >
        Log out of all devices
      </button>
    </main>
  )
}