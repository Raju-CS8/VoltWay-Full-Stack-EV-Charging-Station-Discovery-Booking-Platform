import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { createBooking, getAvailability, type Availability, type Booking } from '../api/bookings'
import { ApiError } from '../api/client'
import { getStation, type StationDetail } from '../api/stations'

const MINUTE = 60_000
const DAY_MINUTES = 1440

const toMinutes = (value: string) => Number(value.slice(0, 2)) * 60 + Number(value.slice(3, 5))
const clock = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

/** The calendar date at the station, a number of days from today. */
const stationDate = (offset: number, daysAhead: number) =>
  new Date(Date.now() + offset * MINUTE + daysAhead * DAY_MINUTES * MINUTE)
    .toISOString()
    .slice(0, 10)

function isOpen(station: StationDetail, start: number, length: number): boolean {
  const opens = toMinutes(station.opens_at)
  const closes = toMinutes(station.closes_at)
  if (opens === closes) return true
  const openFor = (closes - opens + DAY_MINUTES) % DAY_MINUTES
  const sinceOpening = (start - opens + DAY_MINUTES) % DAY_MINUTES
  return sinceOpening + length <= openFor
}

export function BookingPage() {
  const params = useParams()
  const stationId = Number(params.stationId)
  const chargerId = Number(params.chargerId)

  const [station, setStation] = useState<StationDetail | null>(null)
  const [rules, setRules] = useState<Availability | null>(null)
  const [daysAhead, setDaysAhead] = useState(0)
  const [loaded, setLoaded] = useState<{ date: string; busy: Availability['busy'] } | null>(null)
  const [refresh, setRefresh] = useState(0)
  const [slots, setSlots] = useState(1)
  const [selected, setSelected] = useState<{ start: number; key: string } | null>(null)
  const [booking, setBooking] = useState<Booking | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    const now = new Date()
    const tomorrow = new Date(now.getTime() + DAY_MINUTES * MINUTE)
    Promise.all([
      getStation(stationId, controller.signal),
      getAvailability(chargerId, now, tomorrow, controller.signal),
    ])
      .then(([found, info]) => {
        setStation(found)
        setRules(info)
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [stationId, chargerId])

  const offset = rules?.utc_offset_minutes
  const date = offset === undefined ? null : stationDate(offset, daysAhead)

  useEffect(() => {
    if (date === null || offset === undefined) return
    const controller = new AbortController()
    const dayStart = Date.parse(`${date}T00:00:00Z`) - offset * MINUTE
    // A few hours past midnight, for bookings that run into the next day.
    const dayEnd = dayStart + (DAY_MINUTES + 240) * MINUTE
    getAvailability(chargerId, new Date(dayStart), new Date(dayEnd), controller.signal)
      .then((info) => setLoaded({ date, busy: info.busy }))
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [chargerId, date, offset, refresh])

  const charger = station?.chargers.find((item) => item.id === chargerId)

  const slotList = () => {
    if (!station || !rules || !date || loaded?.date !== date) return []
    const length = slots * rules.slot_minutes
    const now = Date.now()
    const latest = now + rules.advance_days * DAY_MINUTES * MINUTE
    const dayStart = Date.parse(`${date}T00:00:00Z`) - rules.utc_offset_minutes * MINUTE
    return Array.from({ length: DAY_MINUTES / rules.slot_minutes }, (_, i) => i * rules.slot_minutes)
      .filter((minute) => isOpen(station, minute, length))
      .map((minute) => {
        const start = dayStart + minute * MINUTE
        const end = start + length * MINUTE
        const taken = loaded.busy.some(
          (range) => Date.parse(range.start_at) < end && Date.parse(range.end_at) > start,
        )
        return { start, label: clock(minute), disabled: taken || start <= now || start > latest }
      })
  }

  const confirm = async () => {
    if (!selected) return
    setSaving(true)
    setError(null)
    try {
      setBooking(
        await createBooking({
          charger_id: chargerId,
          start_at: new Date(selected.start).toISOString(),
          slots,
          idempotency_key: selected.key,
        }),
      )
    } catch (cause) {
      setError((cause as Error).message)
      if (cause instanceof ApiError && cause.code === 'SLOT_TAKEN') {
        setSelected(null)
        setRefresh((count) => count + 1)
      }
    } finally {
      setSaving(false)
    }
  }

  if (booking) {
    return (
      <main className="mx-auto max-w-md space-y-4 px-4 py-8 text-center">
        <h1 className="text-2xl font-bold">Booking confirmed</h1>
        <p>Your booking code</p>
        <p className="text-3xl font-bold tracking-widest">{booking.code}</p>
        <Link to="/bookings" className="block text-primary underline">
          View my bookings
        </Link>
      </main>
    )
  }

  const hours = rules ? (slots * rules.slot_minutes) / 60 : 0

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 py-8">
      <Link to={`/stations/${stationId}`} className="text-primary underline">
        Back to the station
      </Link>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!rules && !error && <p role="status">Loading…</p>}

      {station && charger && rules && (
        <>
          <h1 className="text-2xl font-bold">
            {station.name}: {charger.label}
          </h1>

          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-1">
              <span className="block font-medium">Date</span>
              <select
                value={daysAhead}
                onChange={(event) => {
                  setDaysAhead(Number(event.target.value))
                  setSelected(null)
                }}
                className="w-full rounded-lg border border-border bg-card px-3 py-2"
              >
                {Array.from({ length: rules.advance_days }, (_, i) => (
                  <option key={i} value={i}>
                    {stationDate(rules.utc_offset_minutes, i)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="block font-medium">Length</span>
              <select
                value={slots}
                onChange={(event) => {
                  setSlots(Number(event.target.value))
                  setSelected(null)
                }}
                className="w-full rounded-lg border border-border bg-card px-3 py-2"
              >
                {Array.from({ length: rules.max_slots }, (_, i) => i + 1).map((count) => (
                  <option key={count} value={count}>
                    {count * rules.slot_minutes} minutes
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {slotList().map((slot) => (
              <button
                key={slot.start}
                type="button"
                disabled={slot.disabled}
                aria-pressed={selected?.start === slot.start}
                // A new key for each choice; retries of the same choice reuse it.
                onClick={() => setSelected({ start: slot.start, key: crypto.randomUUID() })}
                className={`rounded-lg border px-2 py-2 disabled:line-through disabled:opacity-40 ${
                  selected?.start === slot.start
                    ? 'border-primary bg-primary text-on-primary'
                    : 'border-border bg-card'
                }`}
              >
                {slot.label}
              </button>
            ))}
          </div>

          <p className="text-sm text-muted">
            ₹{(charger.price_paise_per_kwh / 100).toFixed(2)} per kWh, up to about ₹
            {((charger.price_paise_per_kwh / 100) * charger.power_kw * hours).toFixed(0)} at full
            power. Free cancellation before the start time.
          </p>

          <button
            type="button"
            disabled={!selected || saving}
            onClick={confirm}
            className="w-full rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary disabled:opacity-60"
          >
            {saving ? 'Booking…' : 'Confirm booking'}
          </button>
        </>
      )}
    </main>
  )
}