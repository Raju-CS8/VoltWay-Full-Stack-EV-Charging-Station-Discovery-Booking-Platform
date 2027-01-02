import { useEffect, useState, type CSSProperties } from 'react'
import { Link } from 'react-router-dom'
import { createStation, listMyStations, type Station, type StationInput } from '../api/stations'
import { useAuth } from '../auth/useAuth'
import { NotificationMenu } from '../components/NotificationMenu'
import { StationForm } from '../components/StationForm'

const APPROVAL: Record<Station['approval'], { label: string; tone: string }> = {
  PENDING: { label: 'Waiting for approval', tone: '#ffb020' },
  APPROVED: { label: 'Approved', tone: '#c8f549' },
  REJECTED: { label: 'Rejected', tone: '#ff6b5e' },
}

const FILTERS = ['ALL', 'APPROVED', 'PENDING', 'REJECTED'] as const
type Filter = (typeof FILTERS)[number]

const hours = (s: Station) =>
  s.opens_at === s.closes_at ? '24 hours' : `${s.opens_at.slice(0, 5)} to ${s.closes_at.slice(0, 5)}`

/** Places a coordinate inside the plot, keeping a margin around the edges. */
function scale(value: number, values: number[]): number {
  const min = Math.min(...values)
  const span = Math.max(...values) - min
  return span === 0 ? 50 : 12 + ((value - min) / span) * 76
}

export function OwnerStationsPage() {
  const { logout } = useAuth()
  const [stations, setStations] = useState<Station[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [adding, setAdding] = useState(false)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [activeId, setActiveId] = useState<number | null>(null)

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
    setFilter('ALL')
  }

  const handleLogout = () => {
    logout().catch(() => setError('Could not log out. Try again.'))
  }

  const all = stations ?? []
  const shown = all.filter((s) => filter === 'ALL' || s.approval === filter)
  const latitudes = all.map((s) => s.latitude)
  const longitudes = all.map((s) => s.longitude)
  const count = (value: Filter) => (value === 'ALL' ? all.length : all.filter((s) => s.approval === value).length)

  return (
    <main className="os">
      <style>{CSS}</style>

      <nav className="os-nav">
        <strong>ChargeSlot</strong>
        <Link to="/owner/dashboard">Dashboard</Link>
        <NotificationMenu />
        <Link to="/settings">Settings</Link>
        <button type="button" onClick={handleLogout}>
          Log out
        </button>
      </nav>

      <div className="os-grid">
        <aside className="os-side">
          <h1>My stations</h1>
          <div className="os-plot" aria-hidden="true">
            {all.map((s) => (
              <i
                key={s.id}
                className={s.id === activeId ? 'is-active' : ''}
                style={{
                  left: `${scale(s.longitude, longitudes)}%`,
                  bottom: `${scale(s.latitude, latitudes)}%`,
                  '--tone': APPROVAL[s.approval].tone,
                } as CSSProperties}
              />
            ))}
          </div>
          <p>Each point is placed by its real coordinates, relative to your other stations.</p>
          <button type="button" className="os-add" aria-expanded={adding} onClick={() => setAdding((open) => !open)}>
            {adding ? 'Cancel' : 'Add station'}
          </button>
        </aside>

        <section className="os-main">
          <div className="os-filters" role="group" aria-label="Filter by approval">
            {FILTERS.map((value) => (
              <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>
                {value === 'ALL' ? 'All' : value === 'PENDING' ? 'Pending' : APPROVAL[value].label}
                <b>{count(value)}</b>
              </button>
            ))}
          </div>

          {adding && (
            <div className="os-form">
              <StationForm onSave={handleCreate} />
            </div>
          )}
          {error && (
            <p role="alert" className="text-danger">
              {error}
            </p>
          )}
          {!stations && !error && <p role="status">Loading your stations…</p>}
          {stations && shown.length === 0 && (
            <p className="os-empty">
              {all.length === 0 ? 'No stations yet. Add your first one.' : 'No stations with this status.'}
            </p>
          )}

          <ul key={filter}>
            {shown.map((station, index) => (
              <li key={station.id} style={{ '--i': index, '--tone': APPROVAL[station.approval].tone } as CSSProperties}>
                <Link
                  to={`/owner/stations/${station.id}`}
                  onMouseEnter={() => setActiveId(station.id)}
                  onFocus={() => setActiveId(station.id)}
                  onMouseLeave={() => setActiveId(null)}
                  onBlur={() => setActiveId(null)}
                >
                  <span className="os-name">{station.name}</span>
                  <span className="os-state">{APPROVAL[station.approval].label}</span>
                  <span className="os-meta">{station.address}</span>
                  <span className="os-meta">{hours(station)}</span>
                  {station.rejection_reason && <span className="os-reason">Reason: {station.rejection_reason}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </main>
  )
}

// Variables are redefined so the shared form and notification menu match.
const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..800&display=swap');
.os{--surface:#101316;--card:#171b1f;--text:#eef0ea;--muted:#969d96;--border:#30363b;--primary:#c8f549;--on-primary:#121705;--danger:#ff6b5e;color-scheme:dark;min-height:100svh;background:var(--surface);color:var(--text);font-family:Archivo,system-ui,sans-serif}
.os-nav{display:flex;flex-wrap:wrap;align-items:center;gap:24px;padding:14px clamp(16px,4vw,48px);border-bottom:1px solid var(--border)}
.os-nav strong{margin-right:auto;font-stretch:125%}
.os-nav a:hover,.os-nav button:hover{color:var(--primary)}
.os-grid{display:grid}
.os-side{padding:32px clamp(16px,4vw,48px);display:grid;gap:18px;align-content:start}
.os h1{font-size:clamp(2.6rem,6vw,5rem);font-stretch:68%;font-weight:800;line-height:.95}
.os-plot{position:relative;aspect-ratio:1;max-height:340px;border:1px solid var(--border);background:linear-gradient(var(--border) 1px,transparent 1px) 0 0/100% 25%,linear-gradient(90deg,var(--border) 1px,transparent 1px) 0 0/25% 100%}
.os-plot i{position:absolute;width:12px;height:12px;margin:0 0 -6px -6px;background:var(--tone);transform:rotate(45deg);transition:transform .45s cubic-bezier(.34,1.8,.64,1),box-shadow .3s}
.os-plot i.is-active{transform:rotate(225deg) scale(2);box-shadow:0 0 0 5px #ffffff18}
.os-side p{color:var(--muted);font-size:.85rem}
.os-add{justify-self:start;background:var(--primary);color:var(--on-primary);font-weight:700;padding:14px 28px;transition:transform .35s cubic-bezier(.34,1.8,.64,1)}
.os-add:hover{transform:translateY(-3px)}
.os-main{padding:32px clamp(16px,4vw,48px) 80px;min-width:0}
.os-filters{display:flex;flex-wrap:wrap;gap:28px;border-bottom:1px solid var(--border)}
.os-filters button{padding:0 0 12px;color:var(--muted);border-bottom:3px solid transparent;transition:color .2s,border-color .2s}
.os-filters button[aria-pressed=true]{color:var(--text);border-color:var(--primary)}
.os-filters b{margin-left:8px;font-variant-numeric:tabular-nums}
.os-form{padding:28px 0;border-bottom:1px solid var(--primary);max-width:560px;animation:os-in .5s both}
.os-empty{padding:48px 0;color:var(--muted)}
.os li{border-bottom:1px solid var(--border);animation:os-in .65s cubic-bezier(.16,1,.3,1) both;animation-delay:calc(var(--i) * 70ms)}
.os li a{position:relative;display:grid;grid-template-columns:1fr auto;gap:6px 20px;padding:26px 0 26px 22px;transition:padding .4s cubic-bezier(.16,1,.3,1),background .3s}
.os li a::before{content:'';position:absolute;left:0;top:26px;bottom:26px;width:4px;background:var(--tone);transition:inset .35s}
.os li a:hover,.os li a:focus-visible{padding-left:34px;background:#ffffff08}
.os li a:hover::before,.os li a:focus-visible::before{top:0;bottom:0}
.os-name{font-size:clamp(1.3rem,3vw,2rem);font-stretch:80%;font-weight:700}
.os-state{color:var(--tone);font-size:.85rem;align-self:center;text-align:right}
.os-meta{color:var(--muted);font-size:.9rem}
.os-meta+.os-meta{text-align:right;font-variant-numeric:tabular-nums}
.os-reason{grid-column:1/-1;color:var(--danger)}
@media (min-width:900px){.os-grid{grid-template-columns:minmax(280px,5fr) 7fr}.os-side{border-right:1px solid var(--border);position:sticky;top:0;align-self:start}}
@keyframes os-in{from{opacity:0;transform:translateX(28px)}}
@media (prefers-reduced-motion:reduce){.os *{animation:none!important;transition:none!important}}
`