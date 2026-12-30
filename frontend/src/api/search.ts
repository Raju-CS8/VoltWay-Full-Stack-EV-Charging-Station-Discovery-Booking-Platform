/** Map search call and its types. */

import { apiRequest } from './client'
import type { ConnectorType } from './stations'

export interface MapArea {
  south: number
  west: number
  north: number
  east: number
}

export interface SearchFilters {
  q?: string
  connector?: ConnectorType
  min_power_kw?: number
  max_price_paise?: number
  available_only?: boolean
}

export interface StationSummary {
  id: number
  name: string
  address: string
  latitude: number
  longitude: number
  opens_at: string
  closes_at: string
  total_chargers: number
  free_chargers: number
  min_price_paise_per_kwh: number | null
  max_power_kw: number | null
}

export function searchStations(
  area: MapArea,
  filters: SearchFilters,
  signal?: AbortSignal,
): Promise<StationSummary[]> {
  const params = new URLSearchParams()
  // Unset filters are left out, so the server applies no limit for them.
  for (const [key, value] of Object.entries({ ...area, ...filters })) {
    if (value !== undefined && value !== '' && value !== false) {
      params.set(key, String(value))
    }
  }
  return apiRequest<StationSummary[]>(`/stations?${params}`, { signal })
}