/** Booking types and calls. */

import { apiRequest } from './client'

export type BookingStatus =
  | 'CONFIRMED'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED'
  | 'FAILED'

export interface Booking {
  id: number
  code: string
  status: BookingStatus
  start_at: string
  end_at: string
  price_paise_per_kwh: number
  charger_id: number
  charger_label: string
  station_id: number
  station_name: string
}

export interface Availability {
  slot_minutes: number
  max_slots: number
  advance_days: number
  utc_offset_minutes: number
  busy: { start_at: string; end_at: string }[]
}

export interface BookingRequest {
  charger_id: number
  start_at: string
  slots: number
  idempotency_key: string
}

export function getAvailability(
  chargerId: number,
  from: Date,
  to: Date,
  signal?: AbortSignal,
): Promise<Availability> {
  const params = new URLSearchParams({
    start_at: from.toISOString(),
    end_at: to.toISOString(),
  })
  return apiRequest<Availability>(`/chargers/${chargerId}/availability?${params}`, { signal })
}

export const createBooking = (body: BookingRequest) =>
  apiRequest<Booking>('/bookings', { method: 'POST', body })

export const listBookings = (signal?: AbortSignal) =>
  apiRequest<Booking[]>('/bookings', { signal })

export const cancelBooking = (id: number) =>
  apiRequest<Booking>(`/bookings/${id}/cancel`, { method: 'POST' })

export const checkIn = (id: number) =>
  apiRequest<Booking>(`/bookings/${id}/check-in`, { method: 'POST' })
