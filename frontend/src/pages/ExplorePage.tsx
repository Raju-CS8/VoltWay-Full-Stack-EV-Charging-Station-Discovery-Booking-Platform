import { useEffect, useState, type ComponentProps } from 'react'
import { Link } from 'react-router-dom'
import { searchStations, type MapArea, type SearchFilters, type StationSummary } from '../api/search'
import type { ConnectorType } from '../api/stations'
import { useAuth } from '../auth/useAuth'
import { NotificationMenu } from '../components/NotificationMenu'
import { StationMap } from '../components/StationMap'

const FIELD = 'w-full rounded-lg border border-border bg-card px-3 py-2'

function readFilters(form: FormData): SearchFilters {
  const text = (name: string) => String(form.get(name) ?? '').trim()
  const number = (name: string) => (text(name) ? Number(text(name)) : undefined)
  const price = number('max_price')
  return {
    q: text('q') || undefined,
    connector: (text('connector') || undefined) as ConnectorType | undefined,
    min_power_kw: number('min_power'),
    max_price_paise: price === undefined ? undefined : Math.round(price * 100),
    available_only: form.has('available_only'),
  }
}

export function ExplorePage() {
  const { logout } = useAuth()
  const [area, setArea] = useState<MapArea | null>(null)
  const [filters, setFilters] = useState<SearchFilters>({})
  const [stations, setStations] = useState<StationSummary[] | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Runs when the map moves or the filters change; older requests are cancelled.
  useEffect(() => {
    if (!area) return
    const controller = new AbortController()
    searchStations(area, filters, controller.signal)
      .then((found) => {
        setStations(found)
        setError(null)
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [area, filters])

  const handleSearch: ComponentProps<'form'>['onSubmit'] = (event) => {
    event.preventDefault()
    setFilters(readFilters(new FormData(event.currentTarget)))
  }

  const handleLogout = () => {
    logout().catch(() => setError('Could not log out. Try again.'))
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-6xl space-y-4 px-4 py-4">
      <header className="flex items-center justify-between gap-4">
        <h1 className="text-2xl font-bold">Explore stations</h1>
        <Link to="/bookings" className="ml-auto text-primary underline">My bookings</Link>
        <NotificationMenu />
        <Link to="/settings" className="text-primary underline">Settings</Link>
        <button type="button" onClick={handleLogout} className="text-primary underline">
          Log out
        </button>
      </header>

      <form onSubmit={handleSearch} className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
        <input name="q" type="search" maxLength={100} placeholder="Name or address" aria-label="Name or address" className={FIELD} />
        <select name="connector" aria-label="Connector" className={FIELD}>
          <option value="">Any connector</option>
          <option value="TYPE2">Type 2</option>
          <option value="CCS2">CCS2</option>
          <option value="CHADEMO">CHAdeMO</option>
        </select>
        <input name="min_power" type="number" min={1} placeholder="Min kW" aria-label="Minimum power in kW" className={FIELD} />
        <input name="max_price" type="number" min={0} step="0.01" placeholder="Max ₹/kWh" aria-label="Maximum price per kWh in rupees" className={FIELD} />
        <label className="flex items-center gap-2">
          <input type="checkbox" name="available_only" />
          Available now
        </label>
        <button type="submit" className="rounded-lg bg-primary px-4 py-2 font-semibold text-on-primary">
          Search
        </button>
      </form>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[1fr_20rem]">
        <div className="h-[60vh] overflow-hidden rounded-2xl border border-border lg:h-[75vh]">
          <StationMap
            stations={stations ?? []}
            selectedId={selectedId}
            onAreaChange={setArea}
            onSelect={setSelectedId}
          />
        </div>

        <section aria-label="Stations in view" className="space-y-2 lg:max-h-[75vh] lg:overflow-y-auto">
          {!stations && !error && <p role="status">Loading…</p>}
          {stations?.some((s) => s.id === selectedId) && (<Link to={`/stations/${selectedId}`} className="block font-semibold text-primary underline">View details</Link>)}
          {stations?.length === 0 && (
            <p className="text-muted">No stations match in this area. Move the map or change the filters.</p>
          )}
          {stations?.map((station) => (
            <button
              key={station.id}
              type="button"
              onClick={() => setSelectedId(station.id)}
              aria-pressed={station.id === selectedId}
              className={`w-full rounded-xl border bg-card p-3 text-left ${
                station.id === selectedId ? 'border-primary' : 'border-border'
              }`}
            >
              <span className="block font-semibold">{station.name}</span>
              <span className="block text-sm text-muted">{station.address}</span>
              <span className="block text-sm">
                {station.free_chargers} of {station.total_chargers} free
                {station.max_power_kw !== null && ` · up to ${station.max_power_kw} kW`}
                {station.min_price_paise_per_kwh !== null &&
                  ` · from ₹${(station.min_price_paise_per_kwh / 100).toFixed(2)}/kWh`}
              </span>
            </button>
          ))}
        </section>
      </div>
    </main>
  )
}



