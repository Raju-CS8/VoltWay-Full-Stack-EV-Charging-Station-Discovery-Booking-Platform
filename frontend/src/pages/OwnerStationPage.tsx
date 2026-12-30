import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  addCharger,
  getStation,
  updateCharger,
  updateStation,
  type ChargerInput,
  type StationDetail,
  type StationInput,
} from '../api/stations'
import { ChargerForm } from '../components/ChargerForm'
import { StationForm } from '../components/StationForm'

const CARD = 'rounded-2xl border border-border bg-card p-6'

export function OwnerStationPage() {
  const stationId = Number(useParams().stationId)
  const [station, setStation] = useState<StationDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    getStation(stationId, controller.signal)
      .then(setStation)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [stationId])

  const saveStation = async (input: StationInput) => {
    setMessage(null)
    const saved = await updateStation(stationId, input)
    setStation((current) => current && { ...current, ...saved })
    setMessage(
      saved.approval === 'PENDING'
        ? 'Saved. Waiting for admin approval.'
        : 'Saved.',
    )
  }

  const createCharger = async (input: ChargerInput) => {
    const created = await addCharger(stationId, input)
    setStation(
      (current) => current && { ...current, chargers: [...current.chargers, created] },
    )
  }

  const saveCharger = async (chargerId: number, input: ChargerInput) => {
    setMessage(null)
    const saved = await updateCharger(stationId, chargerId, input)
    setStation(
      (current) =>
        current && {
          ...current,
          chargers: current.chargers.map((c) => (c.id === saved.id ? saved : c)),
        },
    )
    setMessage(`${saved.label} saved.`)
  }

  return (
    <main className="mx-auto min-h-screen w-full max-w-2xl space-y-6 px-4 py-8">
      <Link to="/owner" className="text-primary underline">
        Back to my stations
      </Link>

      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!station && !error && <p role="status">Loading…</p>}
      {message && <p role="status">{message}</p>}

      {station && (
        <>
          <h1 className="text-2xl font-bold">{station.name}</h1>
          {station.rejection_reason && (
            <p className="text-danger">Rejected: {station.rejection_reason}</p>
          )}

          <section className={CARD}>
            <StationForm station={station} onSave={saveStation} />
          </section>

          <h2 className="text-xl font-bold">Chargers</h2>
          {station.chargers.map((charger) => (
            <details key={charger.id} className={CARD}>
              <summary className="cursor-pointer font-semibold">
                {charger.label} · {charger.power_kw} kW ·{' '}
                {charger.out_of_service ? 'Out of service' : charger.status}
              </summary>
              <div className="pt-4">
                <ChargerForm
                  charger={charger}
                  onSave={(input) => saveCharger(charger.id, input)}
                />
              </div>
            </details>
          ))}

          <section className={CARD}>
            <h3 className="pb-4 font-semibold">Add a charger</h3>
            <ChargerForm onSave={createCharger} />
          </section>
        </>
      )}
    </main>
  )
}