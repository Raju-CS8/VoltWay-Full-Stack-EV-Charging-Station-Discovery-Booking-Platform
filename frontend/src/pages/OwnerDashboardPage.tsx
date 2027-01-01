import { OwnerReports } from '../components/FaultReports'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../api/client'
import type { Charger } from '../api/stations'
import { useLiveEvents } from '../live/useLiveEvents'

interface Dashboard {
  bookings_today: number
  chargers_in_use: number
  faulty_chargers: number
  revenue_today_paise: number
  chargers: {
    id: number
    station_name: string
    label: string
    status: Charger['status']
    out_of_service: boolean
  }[]
  bookings: {
    code: string
    station_name: string
    charger_label: string
    start_at: string
    end_at: string
    status: string
  }[]
}

// Always an icon and a word, never colour alone.
const STATUS: Record<Charger['status'], { icon: string; label: string; tone: string }> = {
  FREE: { icon: '●', label: 'Free', tone: 'text-primary' },
  BUSY: { icon: '◐', label: 'Busy', tone: 'text-text' },
  FAULTY: { icon: '▲', label: 'Faulty', tone: 'text-danger' },
  OFFLINE: { icon: '○', label: 'Offline', tone: 'text-muted' },
}

const time = (value: string) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

const CARD = 'rounded-2xl border border-border bg-card p-4'

export function OwnerDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  const connected = useLiveEvents((event) => {
    if (event.type === 'ready' || event.type === 'charger.status') {
      setVersion((current) => current + 1)
    }
  })

  // Bookings and revenue are not pushed to owners, so reload every 30 seconds too.
  useEffect(() => {
    const timer = window.setInterval(() => setVersion((current) => current + 1), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<Dashboard>('/owner/dashboard', { signal: controller.signal })
      .then((found) => {
        setData(found)
        setError(null)
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [version])

  return (
    <main className="mx-auto min-h-screen w-full max-w-4xl space-y-6 px-4 py-8">
      <Link to="/owner" className="text-primary underline">
        Back to my stations
      </Link>
      <h1 className="text-2xl font-bold">Today</h1>
      {!connected && <p role="status" className="text-muted">Connecting to live updates…</p>}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading…</p>}

      {data && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Bookings', data.bookings_today],
              ['Chargers in use', data.chargers_in_use],
              ['Faults', data.faulty_chargers],
              ['Revenue (simulated)', `₹${(data.revenue_today_paise / 100).toFixed(2)}`],
            ].map(([label, value]) => (
              <div key={label} className={CARD}>
                <dt className="text-sm text-muted">{label}</dt>
                <dd className="text-2xl font-bold">{value}</dd>
              </div>
            ))}
          </dl>

          <OwnerReports />

          <h2 className="text-xl font-bold">Chargers</h2>
          {data.chargers.length === 0 && <p className="text-muted">No chargers yet.</p>}
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {data.chargers.map((charger) => (
              <li key={charger.id} className={CARD}>
                <p className="font-semibold">{charger.label}</p>
                <p className="text-sm text-muted">{charger.station_name}</p>
                <p className={`font-medium ${STATUS[charger.status].tone}`}>
                  <span aria-hidden="true">{STATUS[charger.status].icon} </span>
                  {charger.out_of_service ? 'Out of service' : STATUS[charger.status].label}
                </p>
              </li>
            ))}
          </ul>

          <h2 className="text-xl font-bold">Today’s bookings</h2>
          {data.bookings.length === 0 && <p className="text-muted">No bookings today.</p>}
          <ul className="space-y-2">
            {data.bookings.map((booking) => (
              <li key={booking.code} className={CARD}>
                <p className="font-semibold">
                  {time(booking.start_at)} to {time(booking.end_at)} · {booking.status}
                </p>
                <p className="text-sm text-muted">
                  {booking.station_name}, {booking.charger_label} · {booking.code}
                </p>
              </li>
            ))}
          </ul>
        </>
      )}
    </main>
  )
}
