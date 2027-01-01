import { useEffect, useState } from 'react'
import { apiRequest } from '../api/client'
import { useLiveEvents } from '../live/useLiveEvents'

interface Notification {
  id: number
  message: string
  read_at: string | null
  created_at: string
}

interface NotificationList {
  unread: number
  items: Notification[]
}

export function NotificationMenu() {
  const [data, setData] = useState<NotificationList | null>(null)
  const [open, setOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [version, setVersion] = useState(0)

  useLiveEvents((event) => {
    if (event.type === 'ready' || event.type === 'notification.new') {
      setVersion((current) => current + 1)
    }
  })

  useEffect(() => {
    const controller = new AbortController()
    apiRequest<NotificationList>('/notifications', { signal: controller.signal })
      .then((list) => {
        setData(list)
        setError(null)
      })
      .catch((cause: Error) => {
        if (!controller.signal.aborted) setError(cause.message)
      })
    return () => controller.abort()
  }, [version])

  const toggle = () => {
    const opening = !open
    setOpen(opening)
    if (opening && data?.unread) {
      apiRequest('/notifications/read-all', { method: 'POST' })
        // The list keeps its highlighting until it is loaded again.
        .then(() => setData((current) => current && { ...current, unread: 0 }))
        .catch((cause: Error) => setError(cause.message))
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        aria-label={`Notifications, ${data?.unread ?? 0} unread`}
        className="relative rounded-lg border border-border bg-card px-3 py-1"
      >
        <span aria-hidden="true">🔔</span>
        {Boolean(data?.unread) && (
          <span className="absolute -top-2 -right-2 rounded-full bg-danger px-1.5 text-xs font-bold text-card">
            {data!.unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 z-20 mt-2 max-h-96 w-72 overflow-y-auto rounded-xl border border-border bg-card p-3 shadow-lg">
          {error && (
            <p role="alert" className="text-sm text-danger">
              {error}
            </p>
          )}
          {data?.items.length === 0 && <p className="text-sm text-muted">No notifications yet.</p>}
          <ul className="space-y-3">
            {data?.items.map((item) => (
              <li key={item.id}>
                <p className={`text-sm ${item.read_at ? '' : 'font-semibold'}`}>{item.message}</p>
                <p className="text-xs text-muted">{new Date(item.created_at).toLocaleString()}</p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}