import { Link } from 'react-router-dom'

const SECTIONS = [
  {
    heading: 'This is a demonstration',
    body: 'ChargeSlot is under development. It does not control real chargers or take real money, and it must not be relied on to charge a vehicle.',
  },
  {
    heading: 'What is stored',
    body: 'Your name, email address, account type and the time you accepted these terms. Your password is stored only as a one-way hash.',
  },
  {
    heading: 'Keeping you signed in',
    body: 'A cookie keeps you signed in. Login attempts are counted for a limited period to slow down password guessing.',
  },
  {
    heading: 'Before real use',
    body: 'These notes are not legal terms or a full privacy policy. Both need to be written and reviewed before the service is offered to the public.',
  },
]

export function TermsPage() {
  return (
    <main className="mx-auto min-h-screen w-full max-w-xl px-4 py-8">
      <div className="space-y-6 rounded-2xl border border-border bg-card p-6 shadow-sm">
        <h1 className="text-2xl font-bold">Terms of use (demo)</h1>

        {SECTIONS.map((section) => (
          <section key={section.heading} className="space-y-1">
            <h2 className="font-semibold">{section.heading}</h2>
            <p className="text-muted">{section.body}</p>
          </section>
        ))}

        <Link to="/signup" className="block text-primary underline">
          Back to sign up
        </Link>
      </div>
    </main>
  )
}