import { useEffect, useState, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../api/client'

interface ManagedUser {
  id: number
  name: string
  email: string
  role: 'DRIVER' | 'OWNER' | 'ADMIN'
  verified: boolean
  suspended: boolean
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

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 py-8">
      <Link to="/admin" className="text-primary underline">
        Back to station review
      </Link>
      <h1 className="text-2xl font-bold">Users</h1>

      <form onSubmit={handleSearch} className="flex gap-2">
        <input
          name="q"
          type="search"
          maxLength={100}
          placeholder="Name or email"
          aria-label="Name or email"
          className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2"
        />
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary">
          Search
        </button>
      </form>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!users && !error && <p role="status">Loading…</p>}
      {users?.length === 0 && <p className="text-muted">No users match.</p>}

      <ul className="space-y-2">
        {users?.map((user) => (
          <li
            key={user.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card p-4"
          >
            <div>
              <p className="font-semibold">{user.name}</p>
              <p className="text-sm text-muted">
                {user.email} · {user.role}
                {!user.verified && ' · Not verified'}
                {user.suspended && ' · Suspended'}
              </p>
            </div>
            {user.role !== 'ADMIN' && (
              <button
                type="button"
                disabled={busyId === user.id}
                onClick={() => toggle(user)}
                className="rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
              >
                {user.suspended ? 'Restore' : 'Suspend'}
              </button>
            )}
          </li>
        ))}
      </ul>
    </main>
  )
}