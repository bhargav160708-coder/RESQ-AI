import { useEffect, useState } from 'react'
import L from 'leaflet'
import { LocateFixed } from 'lucide-react'
import { GeoJSON, MapContainer, Marker, Polygon, Popup, TileLayer, useMap } from 'react-leaflet'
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

const simulatedCategories = [
  { id: 'rescue', label: 'People requiring rescue', shortLabel: 'People', color: '#ed6864' },
  { id: 'building', label: 'Damaged buildings', shortLabel: 'Buildings', color: '#e8a34e' },
  { id: 'vehicle', label: 'Vehicles', shortLabel: 'Vehicles', color: '#6e9ff5' },
  { id: 'hospital', label: 'Hospitals', shortLabel: 'Hospitals', color: '#54c99b' },
  { id: 'shelter', label: 'Emergency shelters', shortLabel: 'Shelters', color: '#b28bed' },
]

const categories = [
  ...simulatedCategories,
  { id: 'capture', label: 'UAV capture points', shortLabel: 'UAV capture', color: '#66cbb0' },
  { id: 'reference', label: 'Imported roads and facilities', shortLabel: 'Imported GeoJSON', color: '#e5b55c' },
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

function FitImportedBounds({ datasets }) {
  const map = useMap()
  useEffect(() => {
    if (!datasets.length) return
    const bounds = L.featureGroup(datasets.map(({ featureCollection }) => L.geoJSON(featureCollection))).getBounds()
    if (bounds.isValid()) map.fitBounds(bounds.pad(0.15), { maxZoom: 14 })
  }, [datasets, map])
  return null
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

function ImportedReferenceLayers({ datasets }) {
  return datasets.map(({ missionName, fileName, featureCollection }) => (
    <GeoJSON
      key={`${missionName}:${fileName}`}
      data={featureCollection}
      style={(feature) => ({
        color: feature.properties.resqKind === 'road' ? '#e5b55c' : '#58c8b3',
        weight: feature.properties.resqKind === 'road' ? 3 : 2,
        fillColor: '#58c8b3',
        fillOpacity: 0.4,
      })}
      pointToLayer={(feature, latlng) => L.circleMarker(latlng, {
        radius: 7,
        color: '#164b45',
        fillColor: '#58c8b3',
        fillOpacity: 0.9,
      })}
      onEachFeature={(feature, layer) => {
        const properties = feature.properties
        const name = String(properties.name || properties.amenity || properties.highway || properties.resqKind)
        const safeName = L.Util.escapeHTML(name)
        const safeMission = L.Util.escapeHTML(String(missionName))
        const safeFile = L.Util.escapeHTML(String(fileName))
        layer.bindPopup(`<strong>Imported ${properties.resqKind}</strong><br>${safeName}<br>${safeMission} · ${safeFile}<br><small>USER-PROVIDED REFERENCE · STATUS UNVERIFIED</small>`)
      }}
    />
  ))
}

function DisasterMap({ assessments = [], referenceDatasets = [] }) {
  const [visibleCategories, setVisibleCategories] = useState(() => new Set(categories.map(({ id }) => id)))
  const [tileStatus, setTileStatus] = useState('loading')
  const capturePoints = assessments.flatMap((assessment) => {
    const gnss = assessment.metadata?.gnss
    if (!gnss || !Number.isFinite(gnss.latitude) || !Number.isFinite(gnss.longitude)
      || gnss.latitude < -90 || gnss.latitude > 90 || gnss.longitude < -180 || gnss.longitude > 180) {
      return []
    }
    return [{
      id: assessment.imageId,
      missionName: assessment.missionName,
      imageName: assessment.imageName,
      coordinates: [gnss.latitude, gnss.longitude],
      capturedAt: assessment.metadata.capturedAt,
      altitudeM: gnss.altitudeM,
    }]
  })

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
      <div className="map-canvas" aria-label="Interactive disaster map centered on Chennai, India">
        <MapContainer
          center={initialCenter}
          zoom={13}
          scrollWheelZoom
          zoomControl
          className="leaflet-disaster-map"
          aria-label="Interactive disaster response map"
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
          {referenceDatasets.length > 0 && <FitImportedBounds datasets={referenceDatasets} />}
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
          {visibleCategories.has('capture') && capturePoints.map((point) => (
            <Marker key={point.id} position={point.coordinates} icon={markerIcons.capture}>
              <Popup>
                <div className="map-popup">
                  <strong>UAV capture point</strong>
                  <span><b>Mission:</b> {point.missionName}</span>
                  <span><b>Image:</b> {point.imageName}</span>
                  <span><b>Coordinates:</b> {point.coordinates.map((value) => value.toFixed(6)).join(', ')}</span>
                  {point.capturedAt && <span><b>Captured:</b> {point.capturedAt}</span>}
                  {point.altitudeM !== undefined && <span><b>Reported platform altitude:</b> {point.altitudeM} m (datum unverified)</span>}
                  <small>USER-SUPPLIED GNSS · ACCURACY UNVERIFIED · NOT A DETECTION LOCATION</small>
                </div>
              </Popup>
            </Marker>
          ))}
          {visibleCategories.has('reference') && <ImportedReferenceLayers datasets={referenceDatasets} />}
          <RecenterButton />
        </MapContainer>
        <div className="map-top-label"><span className="map-status-pulse" /> SIMULATED DEMO DATA{referenceDatasets.length > 0 && <> <span className="map-label-divider">·</span> USER-IMPORTED GEOJSON</>} <span className="map-label-divider">·</span> CHENNAI, INDIA</div>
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
