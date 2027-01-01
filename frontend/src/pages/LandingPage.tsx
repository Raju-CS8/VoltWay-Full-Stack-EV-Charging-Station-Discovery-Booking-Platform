import { Link, Navigate } from 'react-router-dom'
import { useAuth } from '../auth/useAuth'

const FEATURES = [
  {
    title: 'Find a charger',
    text: 'Search stations on a map and filter by connector, power and price.',
  },
  {
    title: 'Book your slot',
    text: 'Reserve a time in advance. Two drivers cannot book the same slot.',
  },
  {
    title: 'Watch it charge',
    text: 'Follow energy and cost live, then get a receipt.',
  },
]

export function LandingPage() {
  const { user } = useAuth()

  // The login page forwards a signed-in user to the home page for their role.
  if (user) return <Navigate to="/login" replace />

  return (
    <main className="mx-auto flex min-h-screen w-full max-w-4xl flex-col justify-center gap-8 px-4 py-12">
      <header className="space-y-4 text-center">
        <p className="font-semibold text-primary">ChargeSlot</p>
        <h1 className="text-4xl font-bold sm:text-5xl">Know your charger is free before you go</h1>
        <p className="mx-auto max-w-xl text-lg text-muted">
          Find EV charging stations, book a time slot and track your charge in one place.
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link
            to="/signup"
            className="rounded-lg bg-primary px-6 py-3 font-semibold text-on-primary"
          >
            Create account
          </Link>
          <Link
            to="/login"
            className="rounded-lg border border-primary px-6 py-3 font-semibold text-primary"
          >
            Log in
          </Link>
        </div>
      </header>

      <ul className="grid gap-4 sm:grid-cols-3">
        {FEATURES.map((feature) => (
          <li key={feature.title} className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-semibold">{feature.title}</h2>
            <p className="pt-1 text-sm text-muted">{feature.text}</p>
          </li>
        ))}
      </ul>

      <footer className="text-center text-sm text-muted">
        <p>Demonstration project: chargers and payments are simulated.</p>
        <Link to="/terms" className="text-primary underline">
          Terms
        </Link>
      </footer>
    </main>
  )
}