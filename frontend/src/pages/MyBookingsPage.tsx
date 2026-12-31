import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  cancelBooking,
  checkIn,
  listBookings,
  type Booking,
  type BookingStatus,
} from '../api/bookings'

type Tab = 'Upcoming' | 'Active' | 'Past'

const TABS: Tab[] = ['Upcoming', 'Active', 'Past']

const TAB_FOR: Record<BookingStatus, Tab> = {
  CONFIRMED: 'Upcoming',
  ACTIVE: 'Active',
  COMPLETED: 'Past',
  CANCELLED: 'Past',
  EXPIRED: 'Past',
  FAILED: 'Past',
}

const when = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  timeZoneName: 'short',
})

export function MyBookingsPage() {
  const [bookings, setBookings] = useState<Booking[] | null>(null)
  const [tab, setTab] = useState<Tab>('Upcoming')
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<number | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    listBookings(controller.signal)
      .then(setBookings)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [])

  const act = async (id: number, action: (id: number) => Promise<Booking>) => {
    setBusyId(id)
    setError(null)
    try {
      const updated = await action(id)
      setBookings((current) => current?.map((b) => (b.id === id ? updated : b)) ?? null)
    } catch (cause) {
      setError((cause as Error).message)
    } finally {
      setBusyId(null)
    }
  }

  const shown = bookings?.filter((booking) => TAB_FOR[booking.status] === tab)

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 py-8">
      <Link to="/explore" className="text-primary underline">
        Back to the map
      </Link>
      <h1 className="text-2xl font-bold">My bookings</h1>

      <div className="flex gap-2">
        {TABS.map((name) => (
          <button
            key={name}
            type="button"
            aria-pressed={tab === name}
            onClick={() => setTab(name)}
            className={`rounded-lg border px-4 py-2 ${
              tab === name ? 'border-primary bg-primary text-on-primary' : 'border-border bg-card'
            }`}
          >
            {name}
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!bookings && !error && <p role="status">Loading…</p>}
      {shown?.length === 0 && (
        <p className="text-muted">
          No {tab.toLowerCase()} bookings.{' '}
          <Link to="/explore" className="text-primary underline">
            Find a charger
          </Link>
        </p>
      )}

      <ul className="space-y-3">
        {shown?.map((booking) => (
          <li key={booking.id} className="space-y-1 rounded-2xl border border-border bg-card p-4">
            <p className="font-semibold">
              {booking.station_name}: {booking.charger_label}
            </p>
            <p>
              {when.format(new Date(booking.start_at))} to {when.format(new Date(booking.end_at))}
            </p>
            <p className="text-sm text-muted">
              Code {booking.code} · {booking.status}
            </p>
            {booking.status === 'CONFIRMED' && (
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  disabled={busyId === booking.id}
                  onClick={() => act(booking.id, checkIn)}
                  className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary disabled:opacity-60"
                >
                  Check in
                </button>
                <button
                  type="button"
                  disabled={busyId === booking.id}
                  onClick={() => {
                    if (window.confirm('Cancel this booking?')) void act(booking.id, cancelBooking)
                  }}
                  className="rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
                >
                  Cancel
                </button>
              </div>
            )}
            {booking.status === 'ACTIVE' && (
              <p className="text-sm">
                Checked in.
              </p>
            )}
          {['ACTIVE', 'COMPLETED', 'FAILED'].includes(booking.status) && (<Link to={`/sessions/${booking.id}`} className="font-semibold text-primary underline">{booking.status === 'ACTIVE' ? 'View session' : 'View receipt'}</Link>)}
          </li>
        ))}
      </ul>
    </main>
  )
}
