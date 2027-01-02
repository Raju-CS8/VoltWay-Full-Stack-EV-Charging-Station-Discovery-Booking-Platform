import { useEffect, useState, type ComponentProps, type ReactNode } from 'react'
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

type Pending = 'profile' | 'password' | 'sessions'

const SECTIONS = [
  { id: 'profile', label: 'Profile' },
  { id: 'security', label: 'Security' },
  { id: 'appearance', label: 'Appearance' },
]

const THEMES: { value: Theme; label: string }[] = [
  { value: 'system', label: 'Device' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
]

function Section({ id, title, note, children }: { id: string; title: string; note: string; children: ReactNode }) {
  return (
    <section id={id} className="st-row">
      <div>
        <h2>{title}</h2>
        <p>{note}</p>
      </div>
      <div className="st-body">{children}</div>
    </section>
  )
}

export function SettingsPage() {
  const { logout } = useAuth()
  const [profile, setProfile] = useState<Profile | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [pending, setPending] = useState<Pending | null>(null)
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

  const run = async (kind: Pending, action: () => Promise<void>) => {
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
    <main className="st">
      <style>{CSS}</style>

      <header className="st-head">
        <Link to="/">Back</Link>
        <h1>Settings</h1>
        <nav aria-label="Settings sections">
          {SECTIONS.map((section) => (
            <a key={section.id} href={`#${section.id}`}>
              {section.label}
            </a>
          ))}
        </nav>
      </header>

      <div aria-live="polite" className="st-toast">
        {error && <p className="text-danger">{error.message}</p>}
        {message && <p>{message}</p>}
      </div>

      <Section id="profile" title="Profile" note={profile?.email ?? 'Loading your account…'}>
        {profile && (
          <form onSubmit={saveProfile} className="space-y-4">
            <FormField label="Name" name="name" defaultValue={profile.name} maxLength={100} required error={error?.fields.name} />
            <FormField label="Phone" name="phone" type="tel" defaultValue={profile.phone ?? ''} error={error?.fields.phone} />
            <SubmitButton pending={pending === 'profile'} label="Save profile" pendingLabel="Saving…" />
          </form>
        )}
      </Section>

      <Section id="security" title="Security" note="Changing your password ends your other sessions.">
        <details>
          <summary>Change password</summary>
          <form onSubmit={changePassword} className="space-y-4 pt-5">
            <FormField label="Current password" name="current_password" type="password" autoComplete="current-password" required />
            <FormField label="New password" name="password" type="password" autoComplete="new-password" minLength={8} maxLength={128} required error={error?.fields.password} />
            <FormField label="Confirm new password" name="confirm_password" type="password" autoComplete="new-password" required error={error?.fields.confirm_password} />
            <SubmitButton pending={pending === 'password'} label="Change password" pendingLabel="Changing…" />
          </form>
        </details>
        <button type="button" onClick={logoutEverywhere} disabled={pending === 'sessions'} className="st-danger">
          Log out of all devices
        </button>
      </Section>

      <Section id="appearance" title="Appearance" note="Remembered in this browser only.">
        <fieldset className="st-seg">
          <legend className="sr-only">Theme</legend>
          {THEMES.map((option) => (
            <label key={option.value}>
              <input
                type="radio"
                name="theme"
                className="sr-only"
                checked={theme === option.value}
                onChange={() => {
                  setTheme(option.value)
                  setChosenTheme(option.value)
                }}
              />
              {option.label}
            </label>
          ))}
        </fieldset>
      </Section>
    </main>
  )
}

// Uses the theme variables, so the theme switch works on this page.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;500;600;700&display=swap');
html{scroll-behavior:smooth}
.st{max-width:1040px;margin:auto;padding:40px clamp(16px,4vw,40px) 30vh;font-family:'Instrument Sans',system-ui,sans-serif}
.st a{text-underline-offset:4px}
.st h1{font-size:clamp(2.2rem,5vw,3.4rem);font-weight:500;letter-spacing:-.045em;margin:28px 0 20px}
.st-head nav{display:flex;gap:28px;padding:12px 0;border-top:2px solid var(--text)}
.st-head nav a{color:var(--muted);transition:color .2s}
.st-head nav a:hover{color:var(--text)}
.st-row{display:grid;gap:20px;padding:44px 0;border-top:1px solid var(--border);scroll-margin-top:16px;animation:st-in .7s cubic-bezier(.16,1,.3,1) both}
.st-row:nth-of-type(2){animation-delay:.08s}
.st-row:nth-of-type(3){animation-delay:.16s}
.st h2{font-size:1.15rem;font-weight:600}
.st h2+p{color:var(--muted);margin-top:6px;max-width:30ch;overflow-wrap:anywhere}
.st-body{display:grid;gap:24px;max-width:460px}
.st input{border-radius:4px}
.st form button[type=submit]{width:auto;border-radius:4px;transition:transform .35s cubic-bezier(.34,1.8,.64,1)}
.st form button[type=submit]:active{transform:scale(.96)}
.st summary{cursor:pointer;font-weight:600;padding-bottom:10px;border-bottom:1px solid var(--border)}
.st-danger{justify-self:start;color:var(--danger);font-weight:600;border-bottom:2px solid currentColor;padding-bottom:2px}
.st-seg{display:inline-flex;justify-self:start;border:1px solid var(--text);border-radius:4px;overflow:hidden}
.st-seg label{cursor:pointer;padding:10px 24px;transition:background .25s,color .25s}
.st-seg label:has(:checked){background:var(--text);color:var(--surface)}
.st-seg label:has(:focus-visible){outline:3px solid var(--primary);outline-offset:-4px}
.st-toast{position:fixed;right:16px;bottom:16px;z-index:10}
.st-toast p{background:var(--card);border-left:4px solid currentColor;box-shadow:0 10px 30px #0003;padding:14px 20px;animation:st-in .4s both}
@media (min-width:760px){.st-row{grid-template-columns:4fr 8fr}}
@keyframes st-in{from{opacity:0;transform:translateY(14px)}}
@media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.st *{animation:none!important;transition:none!important}}
`