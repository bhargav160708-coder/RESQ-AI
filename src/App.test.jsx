import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App.jsx'

vi.mock('./DisasterMap.jsx', () => ({
  default: () => <div data-testid="disaster-map">Map</div>,
}))

const apiResult = {
  source: 'gemini',
  analysis: {
    detectedObjects: [{
      category: 'people',
      description: 'Person on a roof',
      evidence: 'A person is visible above the waterline.',
      confidence: 0.8,
    }],
    visibleDamage: [],
    possibleAffectedAreas: [],
    rescueUrgency: {
      level: 'high',
      explanation: 'A person may need assistance.',
      evidence: 'A person is visible on a roof.',
      confidence: 0.75,
    },
    recommendedActions: [],
    uncertaintyAndLimitations: ['Image-based only.'],
  },
  agents: [
    { name: 'Vision Agent', status: 'completed', summary: '1 object finding.' },
    { name: 'Damage Assessment Agent', status: 'completed', summary: 'No visible damage.' },
    { name: 'Geospatial Agent', status: 'partial', summary: 'Capture point only.' },
    { name: 'Prioritisation Agent', status: 'completed', summary: 'P1 · evidence-based.' },
    { name: 'Emergency Response Agent', status: 'completed', summary: 'One resource type.' },
  ],
  priority: {
    priority: 'P1',
    score: 50,
    reasons: [{ factor: 'Rescue urgency: high', points: 30, evidence: 'A person is visible on a roof.' }],
    scoringNote: 'Rule-based triage aid, not a probability.',
  },
  resourceRecommendations: [{
    resource: 'Search-and-rescue team',
    rationale: 'Assess and assist people at the scene.',
    evidence: 'A person is visible on a roof.',
  }],
  geospatial: {
    capturePoint: { type: 'FeatureCollection', features: [] },
    detectionLocations: 'unavailable_without_calibrated_projection',
    roadsAndFacilities: 'unavailable_without_reference_dataset',
  },
}

function openNavigation(label) {
  return screen.getByRole('button', { name: label === 'AI Analysis' ? /^AI Analysis/ : label, exact: label !== 'AI Analysis' })
}

async function createMission(user, { metadata = '', additionalImages = [], referenceGeoJSON = '' } = {}) {
  await user.click(openNavigation('Mission Upload'))
  await user.type(screen.getByLabelText(/Mission name/), 'Flood survey')
  await user.selectOptions(screen.getByLabelText(/Disaster type/), 'Flood')
  await user.type(screen.getByLabelText(/Location/), 'Chennai')
  fireEvent.change(screen.getByLabelText(/Mission date/), { target: { value: '2026-12-01' } })
  const images = [
    new File(['image bytes'], 'roof.png', { type: 'image/png' }),
    ...additionalImages.map(({ name }) => new File(['image bytes'], name, { type: 'image/png' })),
  ]
  fireEvent.change(document.querySelector('.mission-file-input'), { target: { files: images } })
  const metadataValues = [metadata, ...additionalImages.map(({ metadata: value }) => value)]
  screen.getAllByLabelText(/Capture metadata/).forEach((input, index) => {
    if (metadataValues[index]) fireEvent.change(input, { target: { value: metadataValues[index] } })
  })
  if (referenceGeoJSON) {
    const dataFile = new File([referenceGeoJSON], 'roads.geojson', { type: 'application/geo+json' })
    Object.defineProperty(dataFile, 'text', { value: async () => referenceGeoJSON })
    fireEvent.change(screen.getByLabelText(/Road & critical-facility reference GeoJSON/), { target: { files: [dataFile] } })
    await screen.findByText(/Imported 2 road\/facility feature/)
  }
  await user.click(screen.getByRole('button', { name: /Submit Mission/ }))
}

describe('existing RESQ AI workflows', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
    vi.stubGlobal('scrollTo', vi.fn())
    vi.stubGlobal('requestAnimationFrame', (callback) => callback())
    vi.stubGlobal('URL', {
      ...URL,
      createObjectURL: vi.fn(() => 'blob:resq-test'),
      revokeObjectURL: vi.fn(),
    })
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('shows required-field errors and rejects unsupported and oversized image files', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(openNavigation('Mission Upload'))
    await user.click(screen.getByRole('button', { name: /Submit Mission/ }))
    expect(screen.getByText('Enter a mission name.')).toBeTruthy()

    const input = document.querySelector('.mission-file-input')
    fireEvent.change(input, { target: { files: [new File(['x'], 'script.exe', { type: 'image/png' })] } })
    expect(screen.getByRole('alert').textContent).toMatch(/unsupported or oversized/i)
    fireEvent.change(input, { target: { files: [new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.png', { type: 'image/png' })] } })
    expect(screen.getByRole('alert').textContent).toMatch(/4 MB or smaller/i)
  })

  it('releases local preview URLs when a selected file is removed', async () => {
    const user = userEvent.setup()
    render(<App />)
    await user.click(openNavigation('Mission Upload'))
    fireEvent.change(document.querySelector('.mission-file-input'), {
      target: { files: [new File(['image bytes'], 'roof.png', { type: 'image/png' })] },
    })
    await user.click(screen.getByRole('button', { name: 'Remove roof.png' }))
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:resq-test')
    expect(screen.queryByText('roof.png')).toBeNull()
  })

  it('submits a mission and renders real analysis, specialist results, planning, and exports', async () => {
    const user = userEvent.setup()
    const downloads = []
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function recordDownload() {
      downloads.push(this.download)
    })
    fetch.mockResolvedValue({ ok: true, json: async () => apiResult })
    render(<App />)
    await createMission(user, {
      metadata: '{"capturedAt":"2026-12-01T09:42:18Z","gnss":{"latitude":13.08,"longitude":80.27}}',
      additionalImages: [{
        name: 'roof-later.png',
        metadata: '{"capturedAt":"2026-12-01T10:42:18Z","gnss":{"latitude":13.09,"longitude":80.28}}',
      }],
      referenceGeoJSON: JSON.stringify({
        type: 'FeatureCollection',
        features: [
          { type: 'Feature', properties: { highway: 'primary', name: 'Main Road' }, geometry: { type: 'LineString', coordinates: [[80.26, 13.08], [80.28, 13.08]] } },
          { type: 'Feature', properties: { amenity: 'hospital', name: 'Community Hospital' }, geometry: { type: 'Point', coordinates: [80.28, 13.08] } },
        ],
      }),
    })
    expect(screen.getByText('Mission saved locally. Images are sent for analysis only when you start Gemini analysis.')).toBeTruthy()
    expect(screen.getByText('Flood survey')).toBeTruthy()

    await user.click(openNavigation('AI Analysis'))
    expect(screen.getByRole('combobox', { name: 'Mission image' }).querySelectorAll('option')).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Start Analysis' }))
    expect(await screen.findByRole('heading', { name: 'Image assessment' })).toBeTruthy()
    expect(screen.getByText(/Model-reported confidence: 80%/)).toBeTruthy()
    expect(screen.getByText('Geospatial Agent')).toBeTruthy()
    expect(screen.getByText('Search-and-rescue team')).toBeTruthy()
    expect(screen.getAllByText(/Community Hospital/).length).toBeGreaterThan(0)
    expect(screen.getAllByText(/km straight-line from the UAV capture point/).length).toBeGreaterThan(0)
    expect(screen.getByText(/route safety\/accessibility is unknown/i)).toBeTruthy()
    expect(screen.getByText(/UAV capture point: 13\.08, 80\.27/)).toBeTruthy()
    expect(fetch).toHaveBeenCalledWith('/api/analyze', expect.objectContaining({ method: 'POST' }))
    expect(screen.getByRole('button', { name: 'Export findings CSV' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Export capture GeoJSON' })).toBeTruthy()
    const requestBody = fetch.mock.calls[0][1].body
    expect(requestBody.get('metadata')).toContain('"latitude":13.08')
    URL.createObjectURL.mockClear()
    await user.click(screen.getByRole('button', { name: 'Export findings CSV' }))
    await user.click(screen.getByRole('button', { name: 'Export capture GeoJSON' }))
    expect(downloads).toEqual(['roof.png-findings.csv', 'roof.png-capture.geojson'])
    expect(URL.createObjectURL).toHaveBeenCalledTimes(2)
    expect(URL.createObjectURL.mock.calls[0][0].type).toBe('text/csv;charset=utf-8')
    const geoJsonBlob = URL.createObjectURL.mock.calls[1][0]
    expect(geoJsonBlob.type).toBe('application/geo+json')
    expect(geoJsonBlob.size).toBeGreaterThan(0)

    const imagePicker = screen.getByRole('combobox', { name: 'Mission image' })
    await user.selectOptions(imagePicker, imagePicker.querySelectorAll('option')[1].value)
    await user.click(screen.getByRole('button', { name: 'Start Analysis' }))
    await screen.findByText('roof-later.png')
    expect(fetch).toHaveBeenCalledTimes(2)
    expect(fetch.mock.calls[1][1].body.get('metadata')).toContain('"latitude":13.09')
  })

  it('blocks mission submission when per-image UAV metadata is malformed', async () => {
    const user = userEvent.setup()
    render(<App />)
    await createMission(user, { metadata: '{not-json' })
    expect(screen.getByText('UAV metadata must be valid JSON.')).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toMatch(/review the required fields/i)
    expect(screen.queryByText('Mission saved locally. Images are sent for analysis only when you start Gemini analysis.')).toBeNull()
  })

  it('imports a validated GeoJSON reference file into the mission without treating it as imagery', async () => {
    const user = userEvent.setup()
    const referenceGeoJSON = JSON.stringify({
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { highway: 'primary', name: 'Main Road' }, geometry: { type: 'LineString', coordinates: [[80, 13], [80.01, 13]] } },
        { type: 'Feature', properties: { amenity: 'hospital', name: 'Community Hospital' }, geometry: { type: 'Point', coordinates: [80.005, 13] } },
      ],
    })
    render(<App />)
    await createMission(user, { referenceGeoJSON })
    expect(screen.getByText(/Mission saved locally/)).toBeTruthy()
    expect(screen.getByText(/local only · roads\.geojson/)).toBeTruthy()
  })

  it('surfaces network and API failures without showing a success-shaped result', async () => {
    const user = userEvent.setup()
    fetch.mockRejectedValue(new Error('Network unavailable'))
    render(<App />)
    await createMission(user)
    await user.click(openNavigation('AI Analysis'))
    await user.click(screen.getByRole('button', { name: 'Start Analysis' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Network unavailable')
    expect(screen.queryByRole('heading', { name: 'Image assessment' })).toBeNull()
  })
})
