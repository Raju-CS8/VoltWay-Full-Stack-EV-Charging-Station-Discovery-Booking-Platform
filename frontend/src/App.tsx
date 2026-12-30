import { useState, type ReactNode } from 'react'
import { BrowserRouter, Link, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { useAuth } from './auth/useAuth'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { LoginPage } from './pages/LoginPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SignupPage } from './pages/SignupPage'
import { VerifyEmailPage } from './pages/VerifyEmailPage'

function Notice({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      {children}
    </main>
  )
}

/** Holds the pages back until we know whether the visitor is signed in. */
function SessionGate({ children }: { children: ReactNode }) {
  const { status, retry } = useAuth()

  if (status === 'loading') {
    return (
      <Notice>
        <p role="status">Loading…</p>
      </Notice>
    )
  }

  if (status === 'unavailable') {
    return (
      <Notice>
        <p role="alert">Cannot reach the server.</p>
        <button type="button" onClick={retry} className="font-semibold text-primary underline">
          Retry
        </button>
      </Notice>
    )
  }

  return children
}

function NotFoundPage() {
  const { user, logout } = useAuth()
  const [failed, setFailed] = useState(false)

  const handleLogout = () => {
    setFailed(false)
    logout().catch(() => setFailed(true))
  }

  return (
    <Notice>
      <h1 className="text-2xl font-bold">Page not found</h1>
      {user ? (
        <>
          <p className="text-muted">
            Signed in as {user.name} ({user.role})
          </p>
          <button type="button" onClick={handleLogout} className="text-primary underline">
            Log out
          </button>
          {failed && (
            <p role="alert" className="text-danger">
              Could not log out. Try again.
            </p>
          )}
        </>
      ) : (
        <Link to="/login" className="text-primary underline">
          Go to log in
        </Link>
      )}
    </Notice>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SessionGate>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </SessionGate>
      </AuthProvider>
    </BrowserRouter>
  )
}