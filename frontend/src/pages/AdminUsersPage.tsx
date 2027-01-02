import { useEffect, useState, type ComponentProps, type CSSProperties } from 'react'
import { apiRequest } from '../api/client'
import { AdminLayout } from '../components/AdminLayout'

interface ManagedUser {
  id: number
  name: string
  email: string
  role: 'DRIVER' | 'OWNER' | 'ADMIN'
  verified: boolean
  suspended: boolean
}

const ROLE_TONE: Record<ManagedUser['role'], string> = {
  DRIVER: '#3ee7ff',
  OWNER: '#b6ff5c',
  ADMIN: '#c9a7ff',
}

export function AdminUsersPage() {
  const [users, setUsers] = useState<ManagedUser[] | null>(null)
  const [query, setQuery] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<ManagedUser[]>(`/admin/users?${new URLSearchParams({ q: query })}`, {
      signal: controller.signal,
    })
      .then((found) => {
        setUsers(found)
        setError(null)
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [query])

  const handleSearch: ComponentProps<'form'>['onSubmit'] = (event) => {
    event.preventDefault()
    setQuery(String(new FormData(event.currentTarget).get('q')))
  }

  const toggle = async (user: ManagedUser) => {
    const action = user.suspended ? 'restore' : 'suspend'
    if (!window.confirm(`${user.suspended ? 'Restore' : 'Suspend'} ${user.email}?`)) return
    setBusyId(user.id)
    setError(null)
    try {
      const saved = await apiRequest<ManagedUser>(`/admin/users/${user.id}/${action}`, {
        method: 'POST',
      })
      setUsers((current) => current?.map((u) => (u.id === saved.id ? saved : u)) ?? null)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const suspended = users?.filter((user) => user.suspended).length ?? 0
  const status = users
    ? `${users.length} shown, ${suspended} suspended.`
    : 'Loading accounts…'

  return (
    <AdminLayout title="Users" status={status}>
      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          name="q"
          type="search"
          maxLength={100}
          placeholder="Name or email"
          aria-label="Name or email"
          className="min-w-0 flex-1 rounded-xl border border-border px-4 py-3"
        />
        <button type="submit" className="rounded-xl bg-primary px-6 font-semibold text-on-primary">
          Search
        </button>
      </form>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {users?.length === 0 && <p className="text-muted">No users match. Try another name.</p>}

      <ul className="grid gap-4 sm:grid-cols-2">
        {users?.map((user, index) => (
          <li
            key={user.id}
            className="ad-panel flex flex-col gap-4"
            style={{ '--i': index % 10, '--tone': ROLE_TONE[user.role] } as CSSProperties}
          >
            <div className="flex items-center gap-4">
              <span className="ad-avatar" aria-hidden="true">
                {user.name.charAt(0).toUpperCase()}
              </span>
              <div className="min-w-0">
                <p className="truncate font-semibold">{user.name}</p>
                <p className="truncate text-sm text-muted">{user.email}</p>
              </div>
            </div>
            <div className="mt-auto flex items-center justify-between gap-3">
              <p className="text-sm">
                <span style={{ color: ROLE_TONE[user.role] }}>{user.role}</span>
                {!user.verified && <span className="text-muted">, not verified</span>}
                {user.suspended && <span className="text-danger">, suspended</span>}
              </p>
              {user.role !== 'ADMIN' && (
                <button
                  type="button"
                  disabled={busyId === user.id}
                  onClick={() => toggle(user)}
                  className={`rounded-xl border px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
                    user.suspended ? 'border-primary text-primary' : 'border-danger text-danger'
                  }`}
                >
                  {user.suspended ? 'Restore' : 'Suspend'}
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </AdminLayout>
  )
}