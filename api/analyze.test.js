import { Readable } from 'node:stream'
import { Buffer } from 'node:buffer'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { generateContent } = vi.hoisted(() => ({ generateContent: vi.fn() }))
vi.mock('@google/genai', () => ({
  GoogleGenAI: class {
    models = { generateContent }
  },
}))

import handler, { validateAssessment } from './analyze.js'

const validAssessment = {
  detectedObjects: [{
    category: 'people',
    description: 'Person visible on a roof',
    evidence: 'A person is visible above the waterline.',
    confidence: 0.8,
  }],
  visibleDamage: [],
  possibleAffectedAreas: [],
  rescueUrgency: {
    level: 'high',
    explanation: 'A person may need assistance.',
    evidence: 'A person is visible on a roof.',
    confidence: 0.72,
  },
  recommendedActions: [],
  uncertaintyAndLimitations: ['Image-based only.'],
}

function createRequest({
  method = 'POST',
  metadata,
  contentLength,
  imageBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
} = {}) {
  const boundary = 'resq-test-boundary'
  const chunks = []
  if (metadata !== undefined) {
    chunks.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="metadata"\r\n\r\n${metadata}\r\n`))
  }
  chunks.push(
    Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="image"; filename="scene.png"\r\nContent-Type: image/png\r\n\r\n`),
    imageBytes,
    Buffer.from(`\r\n--${boundary}--\r\n`),
  )
  const body = Buffer.concat(chunks)
  const request = Readable.from([body])
  request.method = method
  request.headers = {
    'content-type': `multipart/form-data; boundary=${boundary}`,
    'content-length': String(contentLength ?? body.length),
  }
  return request
}

function createResponse() {
  return {
    headers: {},
    setHeader(name, value) {
      this.headers[name] = value
    },
    end(value) {
      this.body = value
    },
  }
}

async function invoke(request) {
  const response = createResponse()
  await handler(request, response)
  return { ...response, payload: response.body ? JSON.parse(response.body) : null }
}

describe('Gemini analysis API', () => {
  beforeEach(() => {
    vi.stubEnv('GEMINI_API_KEY', 'test-key-not-a-secret')
    generateContent.mockResolvedValue({ text: JSON.stringify(validAssessment) })
  })

  afterEach(() => {
    vi.unstubAllEnvs()
  })

  it('rejects non-POST requests and malformed assessment payloads', async () => {
    const response = await invoke(createRequest({ method: 'GET' }))
    expect(response.statusCode).toBe(405)
    expect(response.headers.Allow).toBe('POST')
  })

  it('validates bounded model confidence and required structured fields', () => {
    expect(validateAssessment(validAssessment).detectedObjects[0].confidence).toBe(0.8)
    expect(() => validateAssessment({
      ...validAssessment,
      rescueUrgency: { ...validAssessment.rescueUrgency, confidence: 1.1 },
    })).toThrow(/confidence/i)
    expect(() => validateAssessment({ ...validAssessment, detectedObjects: 'unknown' })).toThrow()
  })

  it('returns five coordinated agent results and only the supplied capture point', async () => {
    const response = await invoke(createRequest({
      metadata: JSON.stringify({ gnss: { latitude: 13.08, longitude: 80.27 } }),
    }))
    expect(response.statusCode).toBe(200)
    expect(response.payload.source).toBe('gemini')
    expect(response.payload.agents.map(({ name }) => name)).toHaveLength(5)
    expect(response.payload.geospatial.capturePoint.features[0].geometry.coordinates).toEqual([80.27, 13.08])
    expect(response.payload.geospatial.detectionLocations).toBe('unavailable_without_calibrated_projection')
  })

  it('returns a client error for invalid UAV metadata without calling Gemini', async () => {
    const response = await invoke(createRequest({ metadata: '{"gnss":{"latitude":100,"longitude":80}}' }))
    expect(response.statusCode).toBe(400)
    expect(response.payload.error).toMatch(/latitude/i)
    expect(generateContent).not.toHaveBeenCalled()
  })

  it('rejects bytes that do not match the declared image type', async () => {
    const response = await invoke(createRequest({ imageBytes: Buffer.from('not an image') }))
    expect(response.statusCode).toBe(415)
    expect(generateContent).not.toHaveBeenCalled()
  })

  it('rejects requests over the configured size before invoking Gemini', async () => {
    const response = await invoke(createRequest({ contentLength: 4 * 1024 * 1024 + 64 * 1024 + 1 }))
    expect(response.statusCode).toBe(413)
    expect(response.payload.error).toMatch(/too large/i)
    expect(generateContent).not.toHaveBeenCalled()
  })

  it('returns a safe upstream error when Gemini fails or returns invalid JSON', async () => {
    generateContent.mockRejectedValueOnce(new Error('provider failure'))
    const providerError = await invoke(createRequest())
    expect(providerError.statusCode).toBe(502)
    expect(providerError.payload.error).toMatch(/valid image assessment/i)

    generateContent.mockResolvedValueOnce({ text: '{"detectedObjects":[]}' })
    const invalidResponse = await invoke(createRequest())
    expect(invalidResponse.statusCode).toBe(502)
    expect(invalidResponse.payload.error).toMatch(/valid image assessment/i)
  })
})
