import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.mock('react-leaflet', () => ({
  GeoJSON: ({ data }) => <div data-testid="imported-layer">{data.features.length} imported features</div>,
  MapContainer: ({ children }) => <div data-testid="leaflet-map">{children}</div>,
  Marker: ({ children, position }) => <div data-testid="map-marker" data-position={position.join(',')}>{children}</div>,
  Polygon: () => <div data-testid="map-polygon" />,
  Popup: ({ children }) => <div>{children}</div>,
  TileLayer: () => null,
  useMap: () => ({ setView() {}, fitBounds() {} }),
}))

import DisasterMap from './DisasterMap.jsx'

afterEach(cleanup)

describe('disaster map', () => {
  it('filters simulated markers and keeps the supplied UAV capture point distinguishable', () => {
    render(<DisasterMap assessments={[{
      imageId: 'mission-1:image-1',
      missionName: 'Flood survey',
      imageName: 'roof.png',
      metadata: { gnss: { latitude: 13.08, longitude: 80.27 } },
    }]} />)

    expect(screen.getAllByTestId('map-marker')).toHaveLength(9)
    expect(screen.getByText('USER-SUPPLIED GNSS · ACCURACY UNVERIFIED · NOT A DETECTION LOCATION')).toBeTruthy()
    expect(screen.getAllByTestId('map-marker')[0].getAttribute('data-position')).toBe('13.0916,80.2725')

    fireEvent.click(screen.getByRole('checkbox', { name: 'People requiring rescue' }))
    expect(screen.getAllByTestId('map-marker')).toHaveLength(7)
    expect(screen.getByText('UAV capture point')).toBeTruthy()

    fireEvent.click(screen.getByRole('checkbox', { name: 'UAV capture points' }))
    expect(screen.getAllByTestId('map-marker')).toHaveLength(6)
  })

  it('never draws an invalid or unavailable GNSS location', () => {
    render(<DisasterMap assessments={[{
      imageId: 'invalid',
      missionName: 'Invalid metadata',
      imageName: 'scene.png',
      metadata: { gnss: { latitude: 91, longitude: 20 } },
    }]} />)
    expect(screen.getAllByTestId('map-marker')).toHaveLength(8)
  })

  it('renders imported GeoJSON in a separately filterable map layer', () => {
    const featureCollection = {
      type: 'FeatureCollection',
      features: [{ type: 'Feature', properties: { resqKind: 'facility' }, geometry: { type: 'Point', coordinates: [80, 13] } }],
    }
    render(<DisasterMap referenceDatasets={[{
      missionName: 'Imported mission',
      fileName: 'roads.geojson',
      featureCollection,
    }]} />)
    expect(screen.getByTestId('imported-layer').textContent).toBe('1 imported features')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Imported roads and facilities' }))
    expect(screen.queryByTestId('imported-layer')).toBeNull()
  })
})
