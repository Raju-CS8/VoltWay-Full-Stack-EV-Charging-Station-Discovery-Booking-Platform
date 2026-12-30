/** Station and charger types, and the calls that use them. */

import { apiRequest } from './client'

export type ConnectorType = 'TYPE2' | 'CCS2' | 'CHADEMO'

export interface StationInput {
  name: string
  address: string
  latitude: number
  longitude: number
  opens_at: string
  closes_at: string
}

export interface Station extends StationInput {
  id: number
  approval: 'PENDING' | 'APPROVED' | 'REJECTED'
  rejection_reason: string | null
}

export interface ChargerInput {
  label: string
  connector: ConnectorType
  power_kw: number
  price_paise_per_kwh: number
  out_of_service: boolean
}

export interface Charger extends ChargerInput {
  id: number
  station_id: number
  status: 'FREE' | 'BUSY' | 'FAULTY' | 'OFFLINE'
}

export interface StationDetail extends Station {
  chargers: Charger[]
}

export const getStation = (id: number, signal?: AbortSignal) =>
  apiRequest<StationDetail>(`/stations/${id}`, { signal })

export const listMyStations = (signal?: AbortSignal) =>
  apiRequest<Station[]>('/owner/stations', { signal })

export const createStation = (body: StationInput) =>
  apiRequest<Station>('/owner/stations', { method: 'POST', body })

export const updateStation = (id: number, body: StationInput) =>
  apiRequest<Station>(`/owner/stations/${id}`, { method: 'PUT', body })

export const addCharger = (stationId: number, body: ChargerInput) =>
  apiRequest<Charger>(`/owner/stations/${stationId}/chargers`, {
    method: 'POST',
    body,
  })

export const updateCharger = (stationId: number, chargerId: number, body: ChargerInput) =>
  apiRequest<Charger>(`/owner/stations/${stationId}/chargers/${chargerId}`, {
    method: 'PUT',
    body,
  })

export const listPendingStations = (signal?: AbortSignal) =>
  apiRequest<Station[]>('/admin/stations/pending', { signal })

export const approveStation = (id: number) =>
  apiRequest<Station>(`/admin/stations/${id}/approve`, { method: 'POST' })

export const rejectStation = (id: number, reason: string) =>
  apiRequest<Station>(`/admin/stations/${id}/reject`, {
    method: 'POST',
    body: { reason },
  })