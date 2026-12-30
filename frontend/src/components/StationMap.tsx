import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useEffect, useRef } from 'react'
import type { MapArea, StationSummary } from '../api/search'

const TILE_URL: string = import.meta.env.VITE_MAP_TILE_URL
const CENTER = String(import.meta.env.VITE_MAP_CENTER).split(',').map(Number) as [number, number]
const ZOOM = 12

const clamp = (value: number, limit: number) => Math.min(limit, Math.max(-limit, value))

function visibleArea(map: L.Map): MapArea {
  const bounds = map.getBounds()
  return {
    south: clamp(bounds.getSouth(), 90),
    west: clamp(bounds.getWest(), 180),
    north: clamp(bounds.getNorth(), 90),
    east: clamp(bounds.getEast(), 180),
  }
}

interface StationMapProps {
  stations: StationSummary[]
  selectedId: number | null
  onAreaChange: (area: MapArea) => void
  onSelect: (stationId: number) => void
}

export function StationMap({ stations, selectedId, onAreaChange, onSelect }: StationMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const markersRef = useRef<L.LayerGroup | null>(null)

  // Pass stable functions (for example state setters), or the map is rebuilt.
  useEffect(() => {
    const map = L.map(containerRef.current!).setView(CENTER, ZOOM)
    L.tileLayer(TILE_URL, {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map)
    markersRef.current = L.layerGroup().addTo(map)

    const report = () => onAreaChange(visibleArea(map))
    map.on('moveend', report)
    report()

    return () => {
      map.remove()
      markersRef.current = null
    }
  }, [onAreaChange])

  useEffect(() => {
    const layer = markersRef.current
    if (!layer) return
    layer.clearLayers()
    for (const station of stations) {
      const colour = station.free_chargers > 0 ? 'fill-primary' : 'fill-muted'
      const outline = station.id === selectedId ? 'stroke-text' : 'stroke-card'
      // textContent, so a station name is never treated as HTML.
      const label = document.createElement('span')
      label.textContent = station.name

      L.circleMarker([station.latitude, station.longitude], {
        radius: station.id === selectedId ? 13 : 10,
        weight: 3,
        fillOpacity: 1,
        className: `${colour} ${outline}`,
      })
        .bindTooltip(label)
        .on('click', () => onSelect(station.id))
        .addTo(layer)
    }
  }, [stations, selectedId, onSelect])

  return (
    <div
      ref={containerRef}
      role="application"
      aria-label="Map of charging stations"
      className="isolate h-full w-full"
    />
  )
}