import { useEffect, useRef, useState } from 'react'
import { getAccessToken, refreshSession } from '../api/client'

export interface LiveEvent {
  /** "ready" means connected: reload, because events may have been missed. */
  type: 'ready' | 'charger.status' | 'booking.updated' | 'session.reading' | 'notification.new'
  booking_id?: number
  charger_id?: number
  station_id?: number
}

const UNAUTHORIZED = 4401
const FIRST_DELAY_MS = 1000
const MAX_DELAY_MS = 30_000

/** Calls onEvent for each server event. Returns whether the connection is up. */
export function useLiveEvents(onEvent: (event: LiveEvent) => void): boolean {
  const handler = useRef(onEvent)
  const [connected, setConnected] = useState(false)

  useEffect(() => {
    handler.current = onEvent
  }, [onEvent])

  useEffect(() => {
    let socket: WebSocket | null = null
    let timer: number | undefined
    let delay = FIRST_DELAY_MS
    let stopped = false

    const connect = () => {
      const scheme = window.location.protocol === 'https:' ? 'wss' : 'ws'
      const current = new WebSocket(import.meta.env.VITE_WS_URL || `${scheme}://${window.location.host}/api/v1/ws`)
      socket = current

      current.onopen = () => current.send(JSON.stringify({ token: getAccessToken() }))
      current.onmessage = (message) => {
        const event = JSON.parse(message.data) as LiveEvent
        if (event.type === 'ready') {
          delay = FIRST_DELAY_MS
          setConnected(true)
        }
        handler.current(event)
      }
      current.onclose = (closed) => {
        if (stopped) return
        setConnected(false)
        timer = window.setTimeout(async () => {
          // An expired token is renewed before trying again.
          if (closed.code === UNAUTHORIZED) await refreshSession().catch(() => null)
          if (!stopped) connect()
        }, delay)
        delay = Math.min(delay * 2, MAX_DELAY_MS)
      }
    }

    connect()
    return () => {
      stopped = true
      window.clearTimeout(timer)
      socket?.close()
    }
  }, [])

  return connected
}

