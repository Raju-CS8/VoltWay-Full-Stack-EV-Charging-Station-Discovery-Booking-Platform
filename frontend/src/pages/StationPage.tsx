import { ReportFault } from '../components/FaultReports'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { getStation, type Charger, type ConnectorType, type StationDetail } from '../api/stations'

const CONNECTOR_LABEL: Record<ConnectorType, string> = {
  TYPE2: 'Type 2',
  CCS2: 'CCS2',
  CHADEMO: 'CHAdeMO',
}

const STATUS_LABEL: Record<Charger['status'], string> = {
  FREE: 'Free',
  BUSY: 'Busy',
  FAULTY: 'Faulty',
  OFFLINE: 'Offline',
}

function hours(station: StationDetail): string {
  if (station.opens_at === station.closes_at) return 'Open 24 hours'
  return `${station.opens_at.slice(0, 5)} to ${station.closes_at.slice(0, 5)}`
}

export function StationPage() {
  const stationId = Number(useParams().stationId)
  const [station, setStation] = useState<StationDetail | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getStation(stationId, controller.signal)
      .then(setStation)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [stationId])

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-4 px-4 py-8">
      <Link to="/explore" className="text-primary underline">
        Back to the map
      </Link>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!station && !error && <p role="status">Loading…</p>}

      {station && (
        <>
          <h1 className="text-2xl font-bold">{station.name}</h1>
          <p>{station.address}</p>
          <p className="text-muted">{hours(station)}</p>
          <a
            href={`https://www.openstreetmap.org/directions?to=${station.latitude}%2C${station.longitude}`}
            target="_blank"
            rel="noreferrer"
            className="text-primary underline"
          >
            Get directions
          </a>

          <h2 className="pt-2 text-xl font-bold">Chargers</h2>
          {station.chargers.length === 0 && <p className="text-muted">No chargers listed yet.</p>}
          <ul className="space-y-3">
            {station.chargers.map((charger) => (
              <li key={charger.id} className="rounded-2xl border border-border bg-card p-4">
                <p className="font-semibold">{charger.label}</p>
                <p className="text-sm text-muted">
                  {CONNECTOR_LABEL[charger.connector]} · {charger.power_kw} kW · ₹
                  {(charger.price_paise_per_kwh / 100).toFixed(2)}/kWh
                </p>
                <p className="text-sm font-medium">
                  {charger.out_of_service ? 'Out of service' : STATUS_LABEL[charger.status]}
                </p>
              {!charger.out_of_service && charger.status !== 'FAULTY' && (<Link to={`/stations/${station.id}/book/${charger.id}`} className="font-semibold text-primary underline">Book</Link>)}
                <ReportFault chargerId={charger.id} />
              </li>
            ))}
          </ul>
          
        </>
      )}
    </main>
  )
}

