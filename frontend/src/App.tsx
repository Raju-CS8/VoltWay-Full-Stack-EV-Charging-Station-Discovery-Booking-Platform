import type { ReactNode } from 'react'
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider } from './auth/AuthProvider'
import { RequireRole } from './auth/RequireRole'
import { useAuth } from './auth/useAuth'
import { AdminStationsPage } from './pages/AdminStationsPage'
import { AdminUsersPage } from './pages/AdminUsersPage'
import { BookingPage } from './pages/BookingPage'
import { MyBookingsPage } from './pages/MyBookingsPage'
import { ExplorePage } from './pages/ExplorePage'
import { ForgotPasswordPage } from './pages/ForgotPasswordPage'
import { LoginPage } from './pages/LoginPage'
import { OwnerDashboardPage } from './pages/OwnerDashboardPage'
import { OwnerStationPage } from './pages/OwnerStationPage'
import { OwnerStationsPage } from './pages/OwnerStationsPage'
import { ResetPasswordPage } from './pages/ResetPasswordPage'
import { SessionPage } from './pages/SessionPage'
import { SettingsPage } from './pages/SettingsPage'
import { SignupPage } from './pages/SignupPage'
import { StationPage } from './pages/StationPage'
import { TermsPage } from './pages/TermsPage'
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
  return (
    <Notice>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className="text-primary underline">
        Go to the start page
      </Link>
    </Notice>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <SessionGate>
          <Routes>
            {/* LoginPage forwards signed-in users to their own home. */}
            <Route path="/" element={<Navigate to="/login" replace />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/terms" element={<TermsPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />

            <Route element={<RequireRole roles={['DRIVER']} />}>
              <Route path="/explore" element={<ExplorePage />} />
              <Route path="/stations/:stationId" element={<StationPage />} />
              <Route path="/stations/:stationId/book/:chargerId" element={<BookingPage />} />
              <Route path="/bookings" element={<MyBookingsPage />} />
              <Route path="/sessions/:bookingId" element={<SessionPage />} />
            </Route>
            <Route element={<RequireRole roles={['OWNER']} />}>
              <Route path="/owner" element={<OwnerStationsPage />} />
              <Route path="/owner/dashboard" element={<OwnerDashboardPage />} />
              <Route path="/owner/stations/:stationId" element={<OwnerStationPage />} />
            </Route>
            <Route element={<RequireRole roles={['ADMIN']} />}>
              <Route path="/admin" element={<AdminStationsPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
            </Route>

            <Route element={<RequireRole roles={['DRIVER', 'OWNER', 'ADMIN']} />}>
              <Route path="/settings" element={<SettingsPage />} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </SessionGate>
      </AuthProvider>
    </BrowserRouter>
  )
}





