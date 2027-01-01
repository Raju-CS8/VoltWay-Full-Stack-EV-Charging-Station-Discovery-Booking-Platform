import { Link } from 'react-router-dom'
import { useEffect, useState, type ComponentProps } from 'react'
import {
  approveStation,
  listPendingStations,
  rejectStation,
  type Station,
} from '../api/stations'
import { useAuth } from '../auth/useAuth'

export function AdminStationsPage() {
  const { logout } = useAuth()
  const [stations, setStations] = useState<Station[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listPendingStations(controller.signal)
      .then(setStations)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [])

  const decide = async (id: number, action: () => Promise<Station>) => {
    setBusyId(id)
    setError(null)
    try {
      await action()
      setStations((current) => current?.filter((s) => s.id !== id) ?? null)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const handleReject = (id: number): ComponentProps<'form'>['onSubmit'] => (event) => {
    event.preventDefault()
    const reason = String(new FormData(event.currentTarget).get('reason'))
    void decide(id, () => rejectStation(id, reason))
  }

  const handleLogout = () => {
    logout().catch(() => setError('Could not log out. Try again.'))
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-6 px-4 py-8">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Stations to review</h1>
        <Link to="/admin/users" className="ml-auto text-primary underline">Users</Link>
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
      {stations?.length === 0 && <p className="text-muted">Nothing is waiting for review.</p>}

      <ul className="space-y-4">
        {stations?.map((station) => (
          <li key={station.id} className="space-y-3 rounded-2xl border border-border bg-card p-6">
            <h2 className="font-semibold">{station.name}</h2>
            <p>{station.address}</p>
            <p className="text-sm text-muted">
              Hours: {station.opens_at.slice(0, 5)} to {station.closes_at.slice(0, 5)}
            </p>
            <a
              href={`https://www.openstreetmap.org/?mlat=${station.latitude}&mlon=${station.longitude}#map=17/${station.latitude}/${station.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="text-sm text-primary underline"
            >
              Check location on the map
            </a>

            <button
              type="button"
              disabled={busyId === station.id}
              onClick={() => decide(station.id, () => approveStation(station.id))}
              className="block rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary disabled:opacity-60"
            >
              Approve
            </button>

            <form onSubmit={handleReject(station.id)} className="flex flex-wrap gap-2">
              <input
                name="reason"
                aria-label={`Reason for rejecting ${station.name}`}
                placeholder="Reason for rejection"
                maxLength={500}
                required
                className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2"
              />
              <button
                type="submit"
                disabled={busyId === station.id}
                className="rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
              >
                Reject
              </button>
            </form>
          </li>
        ))}
      </ul>
    </main>
  )
}

