import { useEffect, useState, type ComponentProps, type CSSProperties } from 'react'
import { approveStation, listPendingStations, rejectStation, type Station } from '../api/stations'
import { AdminLayout } from '../components/AdminLayout'

export function AdminStationsPage() {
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

  const status = !stations
    ? 'Scanning for new stations…'
    : stations.length === 0
      ? 'Nothing is waiting for review.'
      : `${stations.length} waiting for your decision.`

  return (
    <AdminLayout title="Stations to review" status={status}>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      {stations?.length === 0 && (
        <section className="ad-panel py-14 text-center">
          <h2 className="text-xl">All clear</h2>
          <p className="pt-2 text-muted">
            New stations appear here when an owner submits them. Reload to check again.
          </p>
        </section>
      )}

      <ul className="grid gap-5">
        {stations?.map((station, index) => (
          <li key={station.id} className="ad-panel space-y-4" style={{ '--i': index } as CSSProperties}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg">{station.name}</h2>
                <p className="pt-1 text-muted">{station.address}</p>
              </div>
              <span className="rounded-full border border-border px-3 py-1 text-sm">
                {station.opens_at === station.closes_at
                  ? 'Open 24 hours'
                  : `${station.opens_at.slice(0, 5)} to ${station.closes_at.slice(0, 5)}`}
              </span>
            </div>

            <a
              href={`https://www.openstreetmap.org/?mlat=${station.latitude}&mlon=${station.longitude}#map=17/${station.latitude}/${station.longitude}`}
              target="_blank"
              rel="noreferrer"
              className="inline-block text-sm text-primary underline"
            >
              Check location at {station.latitude}, {station.longitude}
            </a>

            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                disabled={busyId === station.id}
                onClick={() => decide(station.id, () => approveStation(station.id))}
                className="rounded-xl bg-primary px-6 py-2 font-semibold text-on-primary disabled:opacity-60"
              >
                Approve
              </button>
              <form onSubmit={handleReject(station.id)} className="flex min-w-0 flex-1 flex-wrap gap-2">
                <input
                  name="reason"
                  aria-label={`Reason for rejecting ${station.name}`}
                  placeholder="Reason for rejection"
                  maxLength={500}
                  required
                  className="min-w-0 flex-1 rounded-xl border border-border px-3 py-2"
                />
                <button
                  type="submit"
                  disabled={busyId === station.id}
                  className="rounded-xl border border-danger px-5 py-2 font-semibold text-danger disabled:opacity-60"
                >
                  Reject
                </button>
              </form>
            </div>
          </li>
        ))}
      </ul>
    </AdminLayout>
  )
}