import { useEffect, useState, type ComponentProps } from 'react'
import { apiRequest } from '../api/client'

interface Report {
  id: number
  station_name: string
  charger_label: string
  description: string
  created_at: string
}

export function ReportFault({ chargerId }: { chargerId: number }) {
  const [message, setMessage] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const submit: ComponentProps<'form'>['onSubmit'] = async (event) => {
    event.preventDefault()
    const form = event.currentTarget
    setSending(true)
    try {
      await apiRequest(`/chargers/${chargerId}/reports`, {
        method: 'POST',
        body: { description: new FormData(form).get('description') },
      })
      form.reset()
      setMessage('Report sent to the station owner.')
    } catch (cause) {
      setMessage((cause as Error).message)
    } finally {
      setSending(false)
    }
  }

  return (
    <details className="pt-2">
      <summary className="cursor-pointer text-sm text-muted">Report a problem</summary>
      <form onSubmit={submit} className="flex flex-wrap gap-2 pt-2">
        <input
          name="description"
          aria-label="What is wrong?"
          placeholder="What is wrong?"
          minLength={5}
          maxLength={500}
          required
          className="min-w-0 flex-1 rounded-lg border border-border bg-card px-3 py-2"
        />
        <button
          type="submit"
          disabled={sending}
          className="rounded-lg border border-danger px-4 py-2 font-semibold text-danger disabled:opacity-60"
        >
          Send
        </button>
      </form>
      {message && (
        <p role="status" className="pt-1 text-sm">
          {message}
        </p>
      )}
    </details>
  )
}

export function OwnerReports() {
  const [reports, setReports] = useState<Report[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<Report[]>('/owner/reports', { signal: controller.signal })
      .then(setReports)
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [])

  const resolve = async (id: number) => {
    try {
      await apiRequest(`/owner/reports/${id}/resolve`, { method: 'POST' })
      setReports((current) => current.filter((report) => report.id !== id))
    } catch (cause) {
      setError((cause as Error).message)
    }
  }

  return (
    <section className="space-y-2">
      <h2 className="text-xl font-bold">Open problem reports</h2>
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {!error && reports.length === 0 && <p className="text-muted">No open reports.</p>}
      {reports.map((report) => (
        <div key={report.id} className="rounded-2xl border border-danger bg-card p-4">
          <p className="font-semibold">
            {report.station_name}, {report.charger_label}
          </p>
          <p>{report.description}</p>
          <button
            type="button"
            onClick={() => resolve(report.id)}
            className="pt-2 font-semibold text-primary underline"
          >
            Mark resolved
          </button>
        </div>
      ))}
    </section>
  )
}