import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { BookingStatus } from '../api/bookings'
import { apiRequest } from '../api/client'
import { useLiveEvents } from '../live/useLiveEvents'

interface Session {
  booking_id: number
  status: BookingStatus
  station_name: string
  charger_label: string
  started_at: string
  ended_at: string | null
  booked_start_at: string
  booked_end_at: string
  energy_wh: number
  cost_paise: number
  price_paise_per_kwh: number
}

const rupees = (paise: number) => `₹${(paise / 100).toFixed(2)}`
const dateTime = (value: string) => new Date(value).toLocaleString()

export function SessionPage() {
  const bookingId = Number(useParams().bookingId)
  const [session, setSession] = useState<Session | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [stopping, setStopping] = useState(false)
  const [version, setVersion] = useState(0)
  const [now, setNow] = useState(() => Date.now())

  const connected = useLiveEvents((event) => {
    if (event.type === 'ready' || event.booking_id === bookingId) {
      setVersion((current) => current + 1)
    }
  })

  // The API is the source of truth; events only say when to read it again.
  useEffect(() => {
    const controller = new AbortController()
    apiRequest<Session>(`/sessions/${bookingId}`, { signal: controller.signal })
      .then(setSession)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [bookingId, version])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const stop = async () => {
    if (!window.confirm('Stop charging now?')) return
    setStopping(true)
    setError(null)
    try {
      setSession(await apiRequest<Session>(`/sessions/${bookingId}/stop`, { method: 'POST' }))
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setStopping(false)
    }
  }

  const running = session !== null && session.ended_at === null
  const start = session ? Date.parse(session.booked_start_at) : 0
  const end = session ? Date.parse(session.booked_end_at) : 0
  const percent = end > start ? Math.min(100, Math.max(0, ((now - start) / (end - start)) * 100)) : 0
  const secondsLeft = Math.max(0, Math.round((end - now) / 1000))

  return (
    <main className="mx-auto min-h-screen w-full max-w-md space-y-4 px-4 py-8">
      <Link to="/bookings" className="text-primary underline print:hidden">
        Back to my bookings
      </Link>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!session && !error && <p role="status">Loading…</p>}

      {session && (
        <>
          <h1 className="text-2xl font-bold">{running ? 'Charging' : 'Receipt'}</h1>
          <p>
            {session.station_name}: {session.charger_label}
          </p>

          {running && (
            <>
              {!connected && (
                <p role="status" className="text-danger">
                  Reconnecting…
                </p>
              )}
              <div
                role="progressbar"
                aria-label="Booked time used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(percent)}
                className="h-6 overflow-hidden rounded-full border border-border bg-card"
              >
                <div className="h-full bg-primary transition-all" style={{ width: `${percent}%` }} />
              </div>
              <p className="text-muted">
                {Math.floor(secondsLeft / 60)} min {secondsLeft % 60} s left
              </p>
            </>
          )}

          <dl className="space-y-2 rounded-2xl border border-border bg-card p-4">
            {[
              ['Energy', `${(session.energy_wh / 1000).toFixed(2)} kWh`],
              ['Rate', `${rupees(session.price_paise_per_kwh)}/kWh`],
              [running ? 'Cost so far' : 'Total', rupees(session.cost_paise)],
              ['Started', dateTime(session.started_at)],
              ...(session.ended_at ? [['Ended', dateTime(session.ended_at)]] : []),
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-muted">Demo: simulated charger and simulated payment.</p>

          {running ? (
            <button
              type="button"
              disabled={stopping}
              onClick={stop}
              className="w-full rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
            >
              {stopping ? 'Stopping…' : 'Stop charging'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary print:hidden"
            >
              Print or save as PDF
            </button>
          )}
        </>
      )}
    </main>
  )
}