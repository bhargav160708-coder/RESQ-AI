import { GoogleGenAI } from '@google/genai'
import Busboy from 'busboy'
import { Buffer } from 'node:buffer'
import process from 'node:process'
import { Transform } from 'node:stream'
import { orchestrateAssessment } from './agent-orchestration.js'
import { parseUavMetadata } from '../src/lib/disaster-response.js'

const MAX_IMAGE_SIZE = 4 * 1024 * 1024
const MAX_REQUEST_SIZE = MAX_IMAGE_SIZE + 64 * 1024
const ALLOWED_MIME_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp'])

const assessmentSchema = {
  type: 'object',
  properties: {
    detectedObjects: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          category: { type: 'string', enum: ['people', 'vehicles', 'buildings', 'infrastructure', 'other'] },
          description: { type: 'string' },
          evidence: { type: 'string' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['category', 'description', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
    visibleDamage: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          severity: { type: 'string', enum: ['none', 'low', 'moderate', 'high', 'critical', 'uncertain'] },
          evidence: { type: 'string' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['description', 'severity', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
    possibleAffectedAreas: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          description: { type: 'string' },
          evidence: { type: 'string' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['description', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
    rescueUrgency: {
      type: 'object',
      properties: {
        level: { type: 'string', enum: ['low', 'moderate', 'high', 'critical', 'undetermined'] },
        explanation: { type: 'string' },
        evidence: { type: 'string' },
        confidence: { type: 'number', minimum: 0, maximum: 1 },
      },
      required: ['level', 'explanation', 'evidence', 'confidence'],
      additionalProperties: false,
    },
    recommendedActions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          action: { type: 'string' },
          rationale: { type: 'string' },
          evidence: { type: 'string' },
          confidence: { type: 'number', minimum: 0, maximum: 1 },
        },
        required: ['action', 'rationale', 'evidence', 'confidence'],
        additionalProperties: false,
      },
    },
    uncertaintyAndLimitations: {
      type: 'array',
      items: { type: 'string' },
    },
  },
  required: [
    'detectedObjects',
    'visibleDamage',
    'possibleAffectedAreas',
    'rescueUrgency',
    'recommendedActions',
    'uncertaintyAndLimitations',
  ],
  additionalProperties: false,
}

class RequestError extends Error {
  constructor(statusCode, message) {
    super(message)
    this.statusCode = statusCode
  }
}

function sendJson(response, statusCode, payload) {
  response.statusCode = statusCode
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', 'no-store')
  response.end(JSON.stringify(payload))
}

function readImage(request) {
  return new Promise((resolve, reject) => {
    let parser
    try {
      parser = Busboy({
        headers: request.headers,
        limits: { fileSize: MAX_IMAGE_SIZE, files: 1, fields: 1, fieldSize: 4096, parts: 3 },
      })
    } catch {
      reject(new RequestError(400, 'Send one image using multipart form data.'))
      request.resume()
      return
    }

    let fileCount = 0
    let image = null
    let metadataText = null
    let requestError = null
    let totalBytes = 0
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        totalBytes += chunk.length
        if (totalBytes > MAX_REQUEST_SIZE) {
          callback(new RequestError(413, 'The image request is too large. Maximum image size is 4 MB.'))
          return
        }
        callback(null, chunk)
      },
    })

    parser.on('file', (fieldName, stream, info) => {
      fileCount += 1
      if (fieldName !== 'image' || fileCount > 1) {
        requestError = new RequestError(400, 'Send exactly one file in the image field.')
        stream.resume()
        return
      }

      const declaredMimeType = (info.mimeType || '').toLowerCase()
      if (!ALLOWED_MIME_TYPES.has(declaredMimeType) && declaredMimeType !== 'application/octet-stream') {
        requestError = new RequestError(415, 'Use a JPEG, PNG, or WEBP image.')
        stream.resume()
        return
      }

      const chunks = []
      stream.on('data', (chunk) => chunks.push(chunk))
      stream.on('limit', () => {
        requestError = new RequestError(413, 'The image is too large. Maximum image size is 4 MB.')
      })
      stream.on('end', () => {
        if (!stream.truncated) {
          image = { data: Buffer.concat(chunks), declaredMimeType }
        }
      })
    })

    parser.on('field', (fieldName, value, info) => {
      if (fieldName !== 'metadata' || metadataText !== null) {
        requestError = new RequestError(400, 'Only one optional metadata field is accepted.')
      } else if (info.valueTruncated) {
        requestError = new RequestError(413, 'UAV metadata must be 4 KB or smaller.')
      } else {
        metadataText = value
      }
    })
    parser.on('filesLimit', () => {
      requestError = new RequestError(400, 'Send exactly one image.')
    })
    parser.on('fieldsLimit', () => {
      requestError = new RequestError(400, 'Only the image file is accepted.')
    })
    parser.on('partsLimit', () => {
      requestError = new RequestError(400, 'Send exactly one image.')
    })
    parser.on('error', () => {
      reject(new RequestError(400, 'The image upload could not be read.'))
    })
    limiter.on('error', (error) => {
      reject(error instanceof RequestError
        ? error
        : new RequestError(400, 'The image upload could not be read.'))
    })
    parser.on('finish', () => {
      if (requestError) {
        reject(requestError)
      } else if (fileCount !== 1 || !image) {
        reject(new RequestError(400, 'Add one image in the image field.'))
      } else if (!image.data.length) {
        reject(new RequestError(400, 'The uploaded image is empty.'))
      } else {
        resolve({ ...image, metadataText })
      }
    })

    request.pipe(limiter).pipe(parser)
  })
}

function identifyImageMimeType(data) {
  if (data.length >= 3 && data[0] === 0xff && data[1] === 0xd8 && data[2] === 0xff) {
    return 'image/jpeg'
  }
  if (data.length >= 8 && data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png'
  }
  if (data.length >= 12 && data.toString('ascii', 0, 4) === 'RIFF' && data.toString('ascii', 8, 12) === 'WEBP') {
    return 'image/webp'
  }
  return null
}

function boundedText(value, maxLength = 1000) {
  if (typeof value !== 'string' || !value.trim() || value.length > maxLength) {
    throw new Error('Invalid assessment text')
  }
  return value.trim()
}

function boundedConfidence(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0 || value > 1) {
    throw new Error('Invalid model-reported confidence')
  }
  return value
}

function boundedList(value, maxLength, validateItem) {
  if (!Array.isArray(value) || value.length > maxLength) {
    throw new Error('Invalid assessment list')
  }
  return value.map(validateItem)
}

export function validateAssessment(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Invalid assessment')
  }

  const enumValue = (candidate, values) => {
    if (!values.includes(candidate)) throw new Error('Invalid assessment category')
    return candidate
  }
  const evidenceItem = (item) => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('Invalid assessment item')
    return item
  }
  const validated = {
    detectedObjects: boundedList(value.detectedObjects, 30, (rawItem) => {
      const item = evidenceItem(rawItem)
      return {
        category: enumValue(item.category, ['people', 'vehicles', 'buildings', 'infrastructure', 'other']),
        description: boundedText(item.description, 500),
        evidence: boundedText(item.evidence, 500),
        confidence: boundedConfidence(item.confidence),
      }
    }),
    visibleDamage: boundedList(value.visibleDamage, 30, (rawItem) => {
      const item = evidenceItem(rawItem)
      return {
        description: boundedText(item.description, 500),
        severity: enumValue(item.severity, ['none', 'low', 'moderate', 'high', 'critical', 'uncertain']),
        evidence: boundedText(item.evidence, 500),
        confidence: boundedConfidence(item.confidence),
      }
    }),
    possibleAffectedAreas: boundedList(value.possibleAffectedAreas, 30, (rawItem) => {
      const item = evidenceItem(rawItem)
      return {
        description: boundedText(item.description, 500),
        evidence: boundedText(item.evidence, 500),
        confidence: boundedConfidence(item.confidence),
      }
    }),
    rescueUrgency: (() => {
      const item = evidenceItem(value.rescueUrgency)
      return {
        level: enumValue(item.level, ['low', 'moderate', 'high', 'critical', 'undetermined']),
        explanation: boundedText(item.explanation, 1000),
        evidence: boundedText(item.evidence, 500),
        confidence: boundedConfidence(item.confidence),
      }
    })(),
    recommendedActions: boundedList(value.recommendedActions, 30, (rawItem) => {
      const item = evidenceItem(rawItem)
      return {
        action: boundedText(item.action, 500),
        rationale: boundedText(item.rationale, 500),
        evidence: boundedText(item.evidence, 500),
        confidence: boundedConfidence(item.confidence),
      }
    }),
    uncertaintyAndLimitations: boundedList(value.uncertaintyAndLimitations, 20, (item) => boundedText(item, 500)),
  }
  return validated
}

export default async function handler(request, response) {
  if (request.method !== 'POST') {
    response.setHeader('Allow', 'POST')
    sendJson(response, 405, { error: 'Use POST to analyze an image.' })
    return
  }

  const contentLength = Number(request.headers['content-length'])
  if (Number.isFinite(contentLength) && contentLength > MAX_REQUEST_SIZE) {
    request.resume()
    sendJson(response, 413, { error: 'The image request is too large. Maximum image size is 4 MB.' })
    return
  }

  let uploadedImage
  try {
    uploadedImage = await readImage(request)
  } catch (error) {
    const statusCode = error instanceof RequestError ? error.statusCode : 400
    const message = error instanceof RequestError ? error.message : 'The image upload could not be read.'
    sendJson(response, statusCode, { error: message })
    return
  }

  const actualMimeType = identifyImageMimeType(uploadedImage.data)
  if (!actualMimeType || (uploadedImage.declaredMimeType !== 'application/octet-stream'
    && uploadedImage.declaredMimeType !== actualMimeType)) {
    sendJson(response, 415, { error: 'The uploaded file is not a valid JPEG, PNG, or WEBP image.' })
    return
  }

  let metadata
  try {
    metadata = parseUavMetadata(uploadedImage.metadataText)
  } catch (error) {
    sendJson(response, 400, { error: error instanceof Error ? error.message : 'UAV metadata is invalid.' })
    return
  }

  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    sendJson(response, 503, { error: 'Gemini analysis is not configured on the server.' })
    return
  }

  const model = process.env.GEMINI_MODEL?.trim() || 'gemini-2.5-flash'
  const prompt = [
    'Act as the Vision Agent in a disaster-response workflow. Assess this image for visible evidence only and return only the requested structured JSON.',
    'Identify people, vehicles, buildings, roads, bridges, utilities, and other visible infrastructure. Describe visible building, road, and infrastructure damage; do not claim hidden structural conditions.',
    'Describe possible affected areas using image-relative language only, rescue urgency, and practical emergency response actions.',
    'Give specific visual evidence and a model self-assessed confidence from 0 to 1 for every object, damage finding, affected area, urgency assessment, and action. Confidence is uncalibrated and must not be presented as a probability.',
    'If evidence is unclear, say so and use uncertain or undetermined; if no evidence supports a finding, return an empty list rather than guessing.',
    'Do not infer or invent GPS coordinates, geographic locations, casualty counts, identities, damage measurements, hidden conditions, or facts not established by the image.',
    'Include meaningful uncertainty and limitations. Do not treat this image assessment as field verification. UAV or camera metadata is not evidence that locates an object in the image.',
  ].join(' ')

  try {
    const client = new GoogleGenAI({ apiKey })
    const responseFromGemini = await client.models.generateContent({
      model,
      contents: [{
        role: 'user',
        parts: [
          { text: prompt },
          {
            inlineData: {
              mimeType: actualMimeType,
              data: uploadedImage.data.toString('base64'),
            },
          },
        ],
      }],
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: assessmentSchema,
      },
    })
    const generatedText = responseFromGemini.text
    if (typeof generatedText !== 'string' || !generatedText.trim()) {
      throw new Error('Empty Gemini response')
    }
    const analysis = validateAssessment(JSON.parse(generatedText))
    sendJson(response, 200, { source: 'gemini', ...orchestrateAssessment(analysis, metadata) })
  } catch {
    sendJson(response, 502, { error: 'Gemini could not complete a valid image assessment. Please try again.' })
  }
}
