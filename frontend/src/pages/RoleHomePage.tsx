import { useState } from 'react'
import type { User } from '../api/client'
import { useAuth } from '../auth/useAuth'

const HOME_CONTENT: Record<User['role'], { title: string; upcoming: string }> = {
  DRIVER: { title: 'Explore stations', upcoming: 'The station map is not built yet.' },
  OWNER: { title: 'My stations', upcoming: 'Station management is not built yet.' },
  ADMIN: { title: 'Administration', upcoming: 'Station approval is not built yet.' },
}

export function RoleHomePage() {
  const { user, logout } = useAuth()
  const [failed, setFailed] = useState(false)

  // The route guard only renders this page for a signed-in user.
  if (!user) return null

  const { title, upcoming } = HOME_CONTENT[user.role]

  const handleLogout = () => {
    setFailed(false)
    logout().catch(() => setFailed(true))
  }

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 px-4 text-center">
      <h1 className="text-2xl font-bold">{title}</h1>
      <p>Signed in as {user.name}</p>
      <p className="text-muted">{upcoming}</p>
      <button type="button" onClick={handleLogout} className="text-primary underline">
        Log out
      </button>
      {failed && (
        <p role="alert" className="text-danger">
          Could not log out. Try again.
        </p>
      )}
    </main>
  )
}