import { describe, expect, it } from 'vitest'
import {
  buildAgentResults,
  buildCaptureGeoJSON,
  buildReportRows,
  calculateResponsePlan,
  findNearbyFacilities,
  getSupportedFileType,
  parseReferenceGeoJSON,
  parseUavMetadata,
  recommendResources,
  toCSV,
} from './disaster-response.js'

const assessment = {
  detectedObjects: [
    { category: 'people', description: 'Person visible on a roof', evidence: 'A person is visible above the waterline.', confidence: 0.82 },
    { category: 'infrastructure', description: 'Road surface obscured', evidence: 'Water covers the visible road surface.', confidence: 0.74 },
  ],
  visibleDamage: [
    { description: 'Possible wall damage', severity: 'high', evidence: 'A section of the exterior wall appears displaced.', confidence: 0.67 },
  ],
  possibleAffectedAreas: [
    { description: 'Water covers the foreground area.', evidence: 'Standing water is visible across the foreground.', confidence: 0.79 },
  ],
  rescueUrgency: {
    level: 'high',
    explanation: 'A person appears isolated by visible floodwater.',
    evidence: 'A person is visible on a roof with water surrounding the structure.',
    confidence: 0.77,
  },
  recommendedActions: [
    { action: 'Verify access and conduct a welfare check.', rationale: 'The visible person may need assistance.', evidence: 'A person is visible on a roof.', confidence: 0.71 },
  ],
  uncertaintyAndLimitations: ['Image alone cannot confirm the person count or structural safety.'],
}

describe('mission input validation', () => {
  it('accepts supported extensions and rejects unsupported file types', () => {
    expect(getSupportedFileType({ name: 'scene.JPG', type: '' })).toEqual({ kind: 'image', label: 'JPEG' })
    expect(getSupportedFileType({ name: 'clip.mov', type: '' })).toEqual({ kind: 'video', label: 'MOV' })
    expect(getSupportedFileType({ name: 'scene.exe', type: 'image/png' })).toBeNull()
    expect(getSupportedFileType({ name: 'response.geojson', type: 'application/geo+json' })).toEqual({ kind: 'geojson', label: 'GeoJSON' })
  })

  describe('imported geospatial references', () => {
    const rawReference = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        {
          type: 'Feature',
          properties: { highway: 'primary', name: 'Main Road' },
          geometry: { type: 'LineString', coordinates: [[0, 0], [0.02, 0]] },
        },
        {
          type: 'Feature',
          properties: { amenity: 'hospital', name: 'Community Hospital' },
          geometry: { type: 'Point', coordinates: [0.01, 0] },
        },
      ],
    })

    it('accepts WGS84 roads and supported critical facilities, tagging their imported source type', () => {
      const collection = parseReferenceGeoJSON(rawReference)
      expect(collection.features.map(({ properties }) => properties.resqKind)).toEqual(['road', 'facility'])
    })

    it.each([
      ['invalid JSON', '{'],
      ['out-of-range coordinates', JSON.stringify({
        type: 'FeatureCollection',
        features: [{
          type: 'Feature',
          properties: { amenity: 'hospital' },
          geometry: { type: 'Point', coordinates: [181, 0] },
        }],
      })],
      ['unknown feature types', JSON.stringify({ type: 'FeatureCollection', features: [] })],
    ])('rejects %s', (_label, value) => {
      expect(() => parseReferenceGeoJSON(value)).toThrow()
    })

    it('calculates straight-line facility distance and clearly handles missing spatial inputs', () => {
      const collection = parseReferenceGeoJSON(rawReference)
      const result = findNearbyFacilities({ latitude: 0, longitude: 0 }, collection)
      expect(result.status).toBe('available')
      expect(result.facilities[0].name).toBe('Community Hospital')
      expect(result.facilities[0].distanceKm).toBeGreaterThan(1.1)
      expect(result.facilities[0].distanceKm).toBeLessThan(1.12)
      expect(result.facilities[0].source).toBe('user-imported GeoJSON')
      expect(findNearbyFacilities(null, collection)).toEqual({ status: 'missing_capture_coordinates', facilities: [] })
      expect(findNearbyFacilities({ latitude: 0, longitude: 0 }, { features: [] })).toEqual({ status: 'missing_facility_data', facilities: [] })
    })
  })

  it('parses valid UAV GNSS, capture time, orientation, and camera intrinsics', () => {
    const metadata = parseUavMetadata(JSON.stringify({
      capturedAt: '2026-12-01T09:42:18Z',
      gnss: { latitude: 13.08, longitude: 80.27, altitudeM: 120 },
      camera: {
        yawDeg: 90,
        pitchDeg: -90,
        rollDeg: 0,
        fx: 1200,
        fy: 1200,
        cx: 960,
        cy: 540,
        imageWidthPx: 1920,
        imageHeightPx: 1080,
      },
    }))
    expect(metadata.gnss).toEqual({ latitude: 13.08, longitude: 80.27, altitudeM: 120 })
    expect(metadata.camera.fx).toBe(1200)
    expect(metadata.capturedAt).toBe('2026-12-01T09:42:18Z')
  })

  it.each([
    ['malformed JSON', '{'],
    ['out-of-range latitude', '{"gnss":{"latitude":91,"longitude":80}}'],
    ['partial intrinsics', '{"camera":{"fx":10,"fy":10}}'],
    ['empty camera metadata', '{"camera":{}}'],
    ['unknown fields', '{"gnss":{"latitude":0,"longitude":0,"casualties":4}}'],
  ])('rejects %s', (_name, value) => {
    expect(() => parseUavMetadata(value)).toThrow()
  })

  it('treats omitted metadata as unavailable', () => {
    expect(parseUavMetadata('')).toBeNull()
  })
})

describe('evidence-based planning', () => {
  it('scores urgency, severity, people, infrastructure, and affected-area evidence transparently', () => {
    const plan = calculateResponsePlan(assessment)
    expect(plan.priority).toBe('P1')
    expect(plan.score).toBe(85)
    expect(plan.reasons.reduce((total, reason) => total + reason.points, 0)).toBe(plan.score)
    expect(plan.reasons.map(({ factor }) => factor)).toEqual([
      'Rescue urgency: high',
      'Visible damage: high',
      'People visible in imagery',
      'Infrastructure visible in imagery',
      'Possible affected area reported',
    ])
    expect(plan.reasons.every(({ evidence }) => Boolean(evidence))).toBe(true)
    expect(plan.scoringNote).toMatch(/not a probability/i)
  })

  it('leaves a report unscored when no positive evidence factors exist', () => {
    const emptyAssessment = {
      ...assessment,
      detectedObjects: [],
      visibleDamage: [],
      possibleAffectedAreas: [],
      rescueUrgency: { ...assessment.rescueUrgency, level: 'undetermined' },
    }
    expect(calculateResponsePlan(emptyAssessment)).toMatchObject({ priority: 'Unscored', score: null, reasons: [] })
  })

  it('recommends resource types only when findings support them, without quantities', () => {
    const recommendations = recommendResources(assessment)
    expect(recommendations.map(({ resource }) => resource)).toEqual([
      'Search-and-rescue team',
      'Structural assessment team',
      'Infrastructure inspection team',
    ])
    expect(recommendations.every(({ evidence, rationale }) => evidence && rationale)).toBe(true)
    expect(JSON.stringify(recommendations)).not.toMatch(/\b\d+\s*(people|personnel|minutes|beds)\b/i)
  })

  it('reports the five distinct agent roles and marks geospatial analysis partial without inventing detection locations', () => {
    const agents = buildAgentResults(assessment, { gnss: { latitude: 13.08, longitude: 80.27 } })
    expect(agents.map(({ name }) => name)).toEqual([
      'Vision Agent',
      'Damage Assessment Agent',
      'Geospatial Agent',
      'Prioritisation Agent',
      'Emergency Response Agent',
    ])
    expect(agents.find(({ name }) => name === 'Geospatial Agent').status).toBe('partial')
    expect(agents.find(({ name }) => name === 'Geospatial Agent').summary).toMatch(/not projected/i)
  })
})

describe('assessment exports', () => {
  it('builds a properly escaped CSV from findings without fabricating coordinates', () => {
    const rows = buildReportRows(assessment)
    const csv = toCSV(rows)
    expect(rows).toHaveLength(5)
    expect(csv.startsWith('"type","category","severity"')).toBe(true)
    expect(csv).toContain('"unavailable"')
    const escaped = toCSV([{
      type: 'object',
      category: 'infrastructure',
      severity: '',
      description: 'Bridge, "west" gate',
      evidence: 'Observed',
      locationStatus: 'unavailable',
    }])
    expect(escaped).toContain('"Bridge, ""west"" gate"')
    const formulaSafe = toCSV([{
      type: 'object',
      description: '=HYPERLINK("https://example.invalid")',
    }])
    expect(formulaSafe).toContain('\'=HYPERLINK')
    expect(csv).not.toContain('latitude')
  })

  it('exports only the reported UAV capture point as a valid GeoJSON feature', () => {
    const output = buildCaptureGeoJSON({
      gnss: { latitude: 13.08, longitude: 80.27, altitudeM: 120 },
      capturedAt: '2026-12-01T09:42:18Z',
    }, 'Flood survey')
    expect(output.type).toBe('FeatureCollection')
    expect(output.features[0]).toMatchObject({
      type: 'Feature',
      geometry: { type: 'Point', coordinates: [80.27, 13.08] },
      properties: {
        featureType: 'uav_capture_point',
        missionName: 'Flood survey',
        positionalAccuracy: 'unverified',
      },
    })
    expect(buildCaptureGeoJSON(null, 'No GNSS').features).toEqual([])
    expect(buildCaptureGeoJSON({ gnss: { latitude: 91, longitude: 80 } }, 'Invalid GNSS').features).toEqual([])
  })
})
