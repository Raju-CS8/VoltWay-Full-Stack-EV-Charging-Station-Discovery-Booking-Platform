import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { apiRequest } from '../api/client'
import type { Charger } from '../api/stations'
import { OwnerReports } from '../components/FaultReports'
import { useLiveEvents } from '../live/useLiveEvents'

interface Tile {
  id: number
  station_name: string
  label: string
  status: Charger['status']
  out_of_service: boolean
}

interface Dashboard {
  bookings_today: number
  chargers_in_use: number
  faulty_chargers: number
  revenue_today_paise: number
  chargers: Tile[]
  bookings: {
    code: string
    station_name: string
    charger_label: string
    start_at: string
    end_at: string
    status: string
  }[]
}

type State = Charger['status'] | 'OUT'

const STATES: Record<State, { label: string; tone: string }> = {
  FREE: { label: 'Available', tone: '#b6ff5c' },
  BUSY: { label: 'Charging', tone: '#3ee7ff' },
  FAULTY: { label: 'Fault', tone: '#ff5f56' },
  OFFLINE: { label: 'Offline', tone: '#6f8099' },
  OUT: { label: 'Out of service', tone: '#ffb020' },
}

const stateOf = (tile: Tile): State => (tile.out_of_service ? 'OUT' : tile.status)
const clock = (value: string) =>
  new Date(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
const hourOfDay = (value: string) => {
  const date = new Date(value)
  return date.getHours() + date.getMinutes() / 60
}

/** Counts smoothly from the previous value to the new one. */
function Counter({ value, format = String }: { value: number; format?: (n: number) => string }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const start = from.current
    const began = performance.now()
    let frame = 0
    const step = (now: number) => {
      const progress = still ? 1 : Math.min(1, (now - began) / 900)
      const next = Math.round(start + (value - start) * (1 - (1 - progress) ** 3))
      from.current = next
      setShown(next)
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [value])

  return <>{format(shown)}</>
}

export function OwnerDashboardPage() {
  const [data, setData] = useState<Dashboard | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const [filter, setFilter] = useState<State | null>(null)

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

  const chargers = data?.chargers ?? []
  const totals = (Object.keys(STATES) as State[]).map((state) => ({
    state,
    count: chargers.filter((tile) => stateOf(tile) === state).length,
  }))
  const shown = chargers.filter((tile) => !filter || stateOf(tile) === filter)
  const stations = [...new Set(shown.map((tile) => tile.station_name))]

  return (
    <main className="od">
      <style>{CSS}</style>

      <header className="od-top">
        <div>
          <Link to="/owner">Back to my stations</Link>
          <h1>Today</h1>
        </div>
        <p role="status" className={connected ? 'od-live is-on' : 'od-live'}>
          {connected ? 'Live' : 'Connecting…'}
        </p>
      </header>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Loading…</p>}

      {data && (
        <>
          <dl className="od-metrics">
            <div className="od-revenue">
              <dt>Revenue (simulated)</dt>
              <dd>
                <Counter value={data.revenue_today_paise} format={(p) => `₹${(p / 100).toFixed(2)}`} />
              </dd>
            </div>
            <div>
              <dt>Bookings</dt>
              <dd><Counter value={data.bookings_today} /></dd>
            </div>
            <div>
              <dt>Chargers in use</dt>
              <dd>
                <Counter value={data.chargers_in_use} />
                <small> of {chargers.length}</small>
              </dd>
            </div>
            <div className={data.faulty_chargers ? 'od-alarm' : ''}>
              <dt>Faults</dt>
              <dd><Counter value={data.faulty_chargers} /></dd>
            </div>
          </dl>

          <section>
            <h2>Chargers</h2>
            <div className="od-spectrum" aria-hidden="true">
              {totals.map(({ state, count }) => (
                <i key={state} style={{ flexGrow: count, background: STATES[state].tone }} />
              ))}
            </div>
            <div className="od-legend" role="group" aria-label="Filter chargers by state">
              {totals.map(({ state, count }) => (
                <button
                  key={state}
                  type="button"
                  aria-pressed={filter === state}
                  onClick={() => setFilter((current) => (current === state ? null : state))}
                  style={{ '--tone': STATES[state].tone } as CSSProperties}
                >
                  {STATES[state].label} <b>{count}</b>
                </button>
              ))}
            </div>

            {chargers.length === 0 && <p className="od-muted">No chargers yet.</p>}
            {chargers.length > 0 && shown.length === 0 && (
              <p className="od-muted">No chargers are in this state right now.</p>
            )}

            {stations.map((station) => (
              <div key={station} className="od-station">
                <h3>{station}</h3>
                <ul>
                  {shown
                    .filter((tile) => tile.station_name === station)
                    .map((tile, index) => {
                      const state = stateOf(tile)
                      return (
                        <li
                          key={`${tile.id}-${state}`}
                          className={`od-bay is-${state}`}
                          style={{ '--tone': STATES[state].tone, '--i': index } as CSSProperties}
                        >
                          <svg viewBox="0 0 40 64" aria-hidden="true">
                            <rect x="5" y="4" width="24" height="56" rx="6" />
                            <rect x="10" y="10" width="14" height="12" rx="2" className="od-screen" />
                            <path d="M29 30q8 0 8 10v8q0 6-6 6" />
                            <path d="M19 29l-7 12h5l-3 11 9-15h-5l3-8z" className="od-bolt" />
                          </svg>
                          <div>
                            <p>{tile.label}</p>
                            <span>{STATES[state].label}</span>
                          </div>
                        </li>
                      )
                    })}
                </ul>
              </div>
            ))}
          </section>

          <section>
            <h2>Today’s bookings</h2>
            <div className="od-day" aria-hidden="true">
              {data.bookings.map((booking) => {
                const start = hourOfDay(booking.start_at)
                const length = (Date.parse(booking.end_at) - Date.parse(booking.start_at)) / 3_600_000
                return (
                  <i
                    key={booking.code}
                    style={{ left: `${(start / 24) * 100}%`, width: `${(Math.min(length, 24 - start) / 24) * 100}%` }}
                  />
                )
              })}
              <b style={{ left: `${(hourOfDay(new Date().toISOString()) / 24) * 100}%` }} />
            </div>
            <div className="od-hours" aria-hidden="true">
              {['00', '06', '12', '18', '24'].map((hour) => (
                <span key={hour}>{hour}</span>
              ))}
            </div>
            {data.bookings.length === 0 && (
              <p className="od-muted">The day is open. New bookings appear on this timeline.</p>
            )}
            <ul className="od-list">
              {data.bookings.map((booking) => (
                <li key={booking.code}>
                  <strong>{clock(booking.start_at)} to {clock(booking.end_at)}</strong>
                  <span>{booking.station_name}, {booking.charger_label}</span>
                  <span>{booking.code}</span>
                  <em>{booking.status}</em>
                </li>
              ))}
            </ul>
          </section>

          <div className="od-reports">
            <OwnerReports />
          </div>
        </>
      )}
    </main>
  )
}

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@500;600;700&family=Manrope:wght@400;600;800&display=swap');
.od{--surface:#04080f;--card:#0a1424;--text:#eaf3ff;--muted:#8ea3c0;--border:#1d304b;--primary:#b6ff5c;--on-primary:#0a1604;--danger:#ff7a72;color-scheme:dark;min-height:100svh;padding:28px clamp(16px,5vw,64px) 80px;display:grid;gap:44px;align-content:start;color:var(--text);font-family:Manrope,system-ui,sans-serif;background:radial-gradient(70% 45% at 80% 0,#3ee7ff1f,transparent),#04080f}
.od h1,.od h2,.od h3,.od dd{font-family:'Chakra Petch',system-ui,sans-serif}
.od section{min-width:0}
.od-top{display:flex;justify-content:space-between;align-items:end}
.od-top a{color:var(--muted);text-decoration:underline}
.od h1{font-size:clamp(2.4rem,6vw,4.2rem);line-height:1}
.od h2{font-size:1.4rem;margin-bottom:16px}
.od-muted,.od-reports .text-muted{color:var(--muted);padding:22px;border:1px dashed var(--border)}
.od-live{display:flex;align-items:center;gap:10px;color:var(--muted)}
.od-live::before{content:'';width:10px;height:10px;border-radius:50%;background:#6f8099}
.od-live.is-on::before{background:#b6ff5c;animation:od-ping 2s infinite}
.od-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:1px;background:var(--border);border-block:1px solid var(--border)}
.od-metrics>div{background:#060d19;padding:22px 20px;animation:od-in .7s both}
.od-metrics dt{color:var(--muted);font-size:.85rem}
.od-metrics dd{font-size:3rem;font-weight:700;font-variant-numeric:tabular-nums}
.od-metrics small{font-size:1rem;color:var(--muted)}
.od-revenue{background:linear-gradient(120deg,#0d2b1c,#060d19)!important}
.od-alarm dd{color:var(--danger)}
.od-spectrum{display:flex;height:8px;gap:2px;background:var(--border)}
.od-spectrum i{transition:flex-grow .8s cubic-bezier(.16,1,.3,1)}
.od-legend{display:flex;flex-wrap:wrap;gap:8px;margin:14px 0 24px}
.od-legend button{padding:6px 14px;border:1px solid var(--border);color:var(--muted);transition:.25s}
.od-legend button::before{content:'';display:inline-block;width:8px;height:8px;margin-right:8px;background:var(--tone)}
.od-legend button[aria-pressed=true]{border-color:var(--tone);color:var(--text);background:#ffffff0d}
.od-station{display:grid;gap:12px;padding:18px 0;border-top:1px solid var(--border)}
.od h3{font-size:1.05rem;color:var(--muted)}
.od-station ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:12px}
.od-bay{display:flex;align-items:center;gap:16px;padding:16px;clip-path:polygon(0 0,calc(100% - 18px) 0,100% 18px,100% 100%,0 100%);background:linear-gradient(160deg,#0f1e35,#081120);box-shadow:inset 0 -3px var(--tone);transition:transform .35s cubic-bezier(.34,1.7,.64,1);animation:od-in .55s both;animation-delay:calc(var(--i) * 70ms)}
.od-bay:hover{transform:translateY(-4px)}
.od-bay svg{width:38px;height:60px;flex:none;fill:none;stroke:var(--tone);stroke-width:2}
.od-bay .od-screen{fill:var(--tone);opacity:.35;stroke:none}
.od-bay .od-bolt{fill:var(--tone);stroke:none}
.od-bay p{font-weight:800}
.od-bay span{color:var(--tone);font-size:.9rem}
.od-bay.is-BUSY .od-bolt,.od-bay.is-BUSY .od-screen{animation:od-blink 1.1s infinite}
.od-bay.is-FAULTY{animation:od-in .55s both,od-alarm 1.6s .6s infinite}
.od-bay.is-OFFLINE svg{stroke-dasharray:4 3}
.od-day{position:relative;height:56px;border:1px solid var(--border);background:repeating-linear-gradient(90deg,var(--border) 0 1px,transparent 1px calc(100% / 24))}
.od-day i{position:absolute;top:10px;bottom:10px;background:#3ee7ff;box-shadow:0 0 16px #3ee7ff88}
.od-day b{position:absolute;top:-4px;bottom:-4px;width:2px;background:#b6ff5c}
.od-hours{display:flex;justify-content:space-between;color:var(--muted);font-size:.75rem;margin:4px 0 16px}
.od-list li{display:flex;flex-wrap:wrap;gap:6px 22px;padding:14px 0;border-bottom:1px solid var(--border)}
.od-list span{color:var(--muted)}
.od-list em{margin-left:auto;font-style:normal;color:#3ee7ff}
@keyframes od-in{from{opacity:0;transform:translateY(18px)}}
@keyframes od-ping{0%{box-shadow:0 0 0 0 #b6ff5c88}100%{box-shadow:0 0 0 12px #b6ff5c00}}
@keyframes od-blink{50%{opacity:.25}}
@keyframes od-alarm{50%{box-shadow:inset 0 -3px var(--tone),inset 0 0 28px #ff5f5655}}
@supports (animation-timeline:view()){.od section,.od-reports{animation:od-in linear both;animation-timeline:view();animation-range:entry 0% entry 30%}}
@media (prefers-reduced-motion:reduce){.od *{animation:none!important;transition:none!important}}
`