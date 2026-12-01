import { useEffect, useState } from 'react'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { MapContainer, Marker, Polygon, Popup, TileLayer, useMap } from 'react-leaflet'
import 'leaflet/dist/leaflet.css'

const initialCenter = [13.0827, 80.2707]
const floodZone = [
  [13.095, 80.251],
  [13.103, 80.277],
  [13.092, 80.297],
  [13.074, 80.302],
  [13.063, 80.28],
  [13.071, 80.258],
]

const categories = [
  { id: 'rescue', label: 'People requiring rescue', shortLabel: 'People', color: '#ed6864' },
  { id: 'building', label: 'Damaged buildings', shortLabel: 'Buildings', color: '#e8a34e' },
  { id: 'vehicle', label: 'Vehicles', shortLabel: 'Vehicles', color: '#6e9ff5' },
  { id: 'hospital', label: 'Hospitals', shortLabel: 'Hospitals', color: '#54c99b' },
  { id: 'shelter', label: 'Emergency shelters', shortLabel: 'Shelters', color: '#b28bed' },
]

const simulatedMarkers = [
  { id: 'rescue-1', category: 'rescue', objectClass: 'People requiring rescue', severity: 'Critical', coordinates: [13.0916, 80.2725], timestamp: '2026-12-01 09:42:18 UTC' },
  { id: 'rescue-2', category: 'rescue', objectClass: 'People requiring rescue', severity: 'High', coordinates: [13.0764, 80.2881], timestamp: '2026-12-01 09:38:51 UTC' },
  { id: 'building-1', category: 'building', objectClass: 'Damaged building', severity: 'High', coordinates: [13.0863, 80.2584], timestamp: '2026-12-01 09:34:06 UTC' },
  { id: 'building-2', category: 'building', objectClass: 'Damaged building', severity: 'Moderate', coordinates: [13.0678, 80.2746], timestamp: '2026-12-01 09:27:33 UTC' },
  { id: 'vehicle-1', category: 'vehicle', objectClass: 'Response vehicle', severity: 'Moderate', coordinates: [13.0801, 80.2632], timestamp: '2026-12-01 09:24:09 UTC' },
  { id: 'vehicle-2', category: 'vehicle', objectClass: 'Vehicle', severity: 'Low', coordinates: [13.0973, 80.2892], timestamp: '2026-12-01 09:18:42 UTC' },
  { id: 'hospital-1', category: 'hospital', objectClass: 'Hospital', severity: 'Operational', coordinates: [13.0859, 80.2962], timestamp: '2026-12-01 09:12:07 UTC' },
  { id: 'shelter-1', category: 'shelter', objectClass: 'Emergency shelter', severity: 'Operational', coordinates: [13.0629, 80.2912], timestamp: '2026-12-01 09:08:54 UTC' },
]

const categoryById = Object.fromEntries(categories.map((category) => [category.id, category]))

const markerIcons = Object.fromEntries(categories.map(({ id, color }) => [
  id,
  L.divIcon({
    className: 'incident-marker-icon',
    html: `<span class="incident-marker incident-marker-${id}" style="--marker-color:${color}"><span>${id[0].toUpperCase()}</span></span>`,
    iconSize: [30, 36],
    iconAnchor: [15, 32],
    popupAnchor: [0, -30],
  }),
]))

function RecenterButton() {
  const map = useMap()

  return (
    <button
      className="map-recenter"
      type="button"
      aria-label="Center map on Chennai"
      title="Center map on Chennai"
      onClick={() => map.setView(initialCenter, 13)}
    >
      <LocateFixed size={16} aria-hidden="true" />
    </button>
  )
}

function MapFilters({ visibleCategories, onToggle }) {
  return (
    <div className="map-filters" aria-label="Map marker filters">
      {categories.map(({ id, label, shortLabel, color }) => (
        <label className="map-filter" key={id}>
          <input
            type="checkbox"
            aria-label={label}
            checked={visibleCategories.has(id)}
            onChange={() => onToggle(id)}
          />
          <span className="map-filter-dot" style={{ '--marker-color': color }} />
          <span>{shortLabel}</span>
        </label>
      ))}
    </div>
  )
}

function MapLegend() {
  return (
    <div className="map-legend" aria-label="Map legend">
      {categories.map(({ id, label, color }) => (
        <span key={id}><i style={{ '--marker-color': color }} />{label}</span>
      ))}
      <span><i className="legend-flood" />Simulated flood zone</span>
    </div>
  )
}

function DisasterMap() {
  const [visibleCategories, setVisibleCategories] = useState(() => new Set(categories.map(({ id }) => id)))
  const [tileStatus, setTileStatus] = useState('loading')

  useEffect(() => {
    if (tileStatus !== 'loading') return undefined

    const timeout = window.setTimeout(() => {
      setTileStatus((current) => current === 'loading' ? 'error' : current)
    }, 10000)

    return () => window.clearTimeout(timeout)
  }, [tileStatus])

  const toggleCategory = (categoryId) => {
    setVisibleCategories((current) => {
      const next = new Set(current)
      if (next.has(categoryId)) next.delete(categoryId)
      else next.add(categoryId)
      return next
    })
  }

  return (
    <>
      <MapFilters visibleCategories={visibleCategories} onToggle={toggleCategory} />
      <div className="map-canvas" aria-label="Interactive simulated disaster map centered on Chennai, India">
        <MapContainer
          center={initialCenter}
          zoom={13}
          scrollWheelZoom
          zoomControl
          className="leaflet-disaster-map"
        >
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            eventHandlers={{
              load: () => setTileStatus('ready'),
              tileload: () => setTileStatus('ready'),
              tileerror: () => setTileStatus((current) => current === 'ready' ? current : 'error'),
            }}
          />
          <Polygon
            positions={floodZone}
            pathOptions={{
              color: '#45a9d8',
              fillColor: '#3eaddb',
              fillOpacity: 0.22,
              weight: 2,
              dashArray: '6 5',
            }}
          />
          {simulatedMarkers
            .filter(({ category }) => visibleCategories.has(category))
            .map((marker) => (
              <Marker
                key={marker.id}
                position={marker.coordinates}
                icon={markerIcons[marker.category]}
              >
                <Popup>
                  <div className="map-popup">
                    <strong>{marker.objectClass}</strong>
                    <span><b>Class:</b> {categoryById[marker.category].label}</span>
                    <span><b>Severity:</b> {marker.severity}</span>
                    <span><b>Coordinates:</b> {marker.coordinates.map((value) => value.toFixed(5)).join(', ')}</span>
                    <span><b>Timestamp:</b> {marker.timestamp}</span>
                    <small>SIMULATED DEMO DATA</small>
                  </div>
                </Popup>
              </Marker>
            ))}
          <RecenterButton />
        </MapContainer>
        <div className="map-top-label"><span className="map-status-pulse" /> SIMULATED DEMO DATA <span className="map-label-divider">·</span> CHENNAI, INDIA</div>
        <MapLegend />
        {tileStatus === 'loading' && (
          <div className="map-message" role="status">Loading OpenStreetMap tiles…</div>
        )}
        {tileStatus === 'error' && (
          <div className="map-message map-message-error" role="status">
            Map tiles are unavailable. Check your connection; demo markers remain available.
          </div>
        )}
      </div>
    </>
  )
}

export default DisasterMap
