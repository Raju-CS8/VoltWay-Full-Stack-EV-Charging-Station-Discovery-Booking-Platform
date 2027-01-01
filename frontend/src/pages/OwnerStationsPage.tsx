import { NotificationMenu } from '../components/NotificationMenu'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { createStation, listMyStations, type Station, type StationInput } from '../api/stations'
import { useAuth } from '../auth/useAuth'
import { StationForm } from '../components/StationForm'

const APPROVAL_LABEL: Record<Station['approval'], string> = {
  PENDING: 'Waiting for approval',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

export function OwnerStationsPage() {
  const { logout } = useAuth()
  const [stations, setStations] = useState<Station[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    listMyStations(controller.signal)
      .then(setStations)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [])

  const handleCreate = async (input: StationInput) => {
    const created = await createStation(input)
    setStations((current) => [...(current ?? []), created])
    setAdding(false)
  }

  const handleLogout = () => {
    logout().catch(() => setError('Could not log out. Try again.'))
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-6 px-4 py-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">My stations</h1>
        <Link to="/owner/dashboard" className="ml-auto text-primary underline">Dashboard</Link>
        <NotificationMenu />
        <Link to="/settings" className="text-primary underline">Settings</Link>
        <button type="button" onClick={handleLogout} className="text-primary underline">
          Log out
        </button>
      </header>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!stations && !error && <p role="status">Loading…</p>}
      {stations?.length === 0 && <p className="text-muted">You have no stations yet.</p>}

      <ul className="space-y-3">
        {stations?.map((station) => (
          <li key={station.id} className="rounded-2xl border border-border bg-card p-4">
            <Link to={`/owner/stations/${station.id}`} className="font-semibold text-primary underline">
              {station.name}
            </Link>
            <p className="text-sm text-muted">{station.address}</p>
            <p className="text-sm font-medium">{APPROVAL_LABEL[station.approval]}</p>
            {station.rejection_reason && (
              <p className="text-sm text-danger">Reason: {station.rejection_reason}</p>
            )}
          </li>
        ))}
      </ul>

      <button
        type="button"
        onClick={() => setAdding((open) => !open)}
        aria-expanded={adding}
        className="rounded-lg border border-primary px-4 py-2 font-semibold text-primary"
      >
        {adding ? 'Cancel' : 'Add station'}
      </button>

      {adding && (
        <section className="rounded-2xl border border-border bg-card p-6">
          <StationForm onSave={handleCreate} />
        </section>
      )}
    </main>
  )
}


