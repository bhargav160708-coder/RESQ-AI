export const MAX_ANALYSIS_IMAGE_SIZE = 4 * 1024 * 1024
export const MAX_GEOJSON_SIZE = 2 * 1024 * 1024

const fileTypes = {
  jpg: { kind: 'image', label: 'JPEG' },
  jpeg: { kind: 'image', label: 'JPEG' },
  png: { kind: 'image', label: 'PNG' },
  webp: { kind: 'image', label: 'WEBP' },
  mp4: { kind: 'video', label: 'MP4' },
  mov: { kind: 'video', label: 'MOV' },
  geojson: { kind: 'geojson', label: 'GeoJSON' },
}

const urgencyPoints = { critical: 40, high: 30, moderate: 20, low: 8, undetermined: 0 }
const damagePoints = { critical: 25, high: 20, moderate: 12, low: 4, none: 0, uncertain: 0 }

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function boundedNumber(value, minimum, maximum, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < minimum || value > maximum) {
    throw new Error(`${label} must be a number from ${minimum} to ${maximum}.`)
  }
  return value
}

function rejectUnknownKeys(value, allowedKeys, label) {
  const unexpected = Object.keys(value).find((key) => !allowedKeys.includes(key))
  if (unexpected) throw new Error(`${label} contains an unsupported field: ${unexpected}.`)
}

export function getSupportedFileType(file) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension && Object.hasOwn(fileTypes, extension)) return fileTypes[extension]

  if (extension === file.name.toLowerCase()) {
    const typeByMime = {
      'image/jpeg': fileTypes.jpeg,
      'image/png': fileTypes.png,
      'image/webp': fileTypes.webp,
      'video/mp4': fileTypes.mp4,
      'video/quicktime': fileTypes.mov,
    }
    return typeByMime[file.type] || null
  }

  return null
}

function validPosition(value) {
  return Array.isArray(value) && value.length >= 2
    && typeof value[0] === 'number' && Number.isFinite(value[0]) && value[0] >= -180 && value[0] <= 180
    && typeof value[1] === 'number' && Number.isFinite(value[1]) && value[1] >= -90 && value[1] <= 90
}

function validateCoordinates(value, count) {
  if (validPosition(value)) {
    count.value += 1
    return count.value <= 10000 && value.slice(2).every((coordinate) => typeof coordinate === 'number' && Number.isFinite(coordinate))
  }
  if (!Array.isArray(value) || value.length === 0) return false
  return value.every((part) => validateCoordinates(part, count))
}

function validLinearRing(ring, count) {
  if (!Array.isArray(ring) || ring.length < 4 || !validateCoordinates(ring, count)) return false
  const first = ring[0]
  const last = ring[ring.length - 1]
  return first[0] === last[0] && first[1] === last[1]
}

function isValidGeometry(geometry, count) {
  if (!isObject(geometry)) return false
  const { type, coordinates } = geometry
  if (type === 'Point') return validPosition(coordinates) && validateCoordinates(coordinates, count)
  if (type === 'MultiPoint') return Array.isArray(coordinates) && coordinates.length > 0 && coordinates.every((point) => validPosition(point) && validateCoordinates(point, count))
  if (type === 'LineString') return Array.isArray(coordinates) && coordinates.length >= 2 && validateCoordinates(coordinates, count)
  if (type === 'MultiLineString') return Array.isArray(coordinates) && coordinates.length > 0
    && coordinates.every((line) => Array.isArray(line) && line.length >= 2 && validateCoordinates(line, count))
  if (type === 'Polygon') return Array.isArray(coordinates) && coordinates.length > 0
    && coordinates.every((ring) => validLinearRing(ring, count))
  if (type === 'MultiPolygon') return Array.isArray(coordinates) && coordinates.length > 0
    && coordinates.every((polygon) => Array.isArray(polygon) && polygon.length > 0
      && polygon.every((ring) => validLinearRing(ring, count)))
  return false
}

function referenceFeatureKind(properties) {
  const values = ['kind', 'category', 'type', 'highway', 'amenity', 'emergency', 'healthcare']
    .map((key) => String(properties[key] ?? '').toLowerCase().replaceAll('-', '_'))
  if (properties.highway || values.some((value) => ['road', 'street', 'highway'].includes(value))) return 'road'
  const facilityTypes = ['hospital', 'clinic', 'fire_station', 'police', 'shelter', 'ambulance_station', 'healthcare']
  return values.some((value) => facilityTypes.includes(value)) ? 'facility' : null
}

export function parseReferenceGeoJSON(rawValue) {
  if (typeof rawValue !== 'string' || rawValue.length > MAX_GEOJSON_SIZE) {
    throw new Error('GeoJSON file must be 2 MB or smaller.')
  }
  let value
  try {
    value = JSON.parse(rawValue)
  } catch {
    throw new Error('GeoJSON file is not valid JSON.')
  }
  if (!isObject(value) || value.type !== 'FeatureCollection' || !Array.isArray(value.features) || value.features.length > 2000 || value.crs) {
    throw new Error('Import a WGS84 GeoJSON FeatureCollection with no more than 2,000 features.')
  }

  const features = value.features.map((feature) => {
    if (!isObject(feature) || feature.type !== 'Feature' || !isObject(feature.properties) || !isValidGeometry(feature.geometry, { value: 0 })) {
      throw new Error('GeoJSON contains an invalid feature or out-of-range coordinate.')
    }
    const kind = referenceFeatureKind(feature.properties)
    if (kind === 'road' && !['LineString', 'MultiLineString'].includes(feature.geometry.type)) {
      throw new Error('Road features must use LineString or MultiLineString geometry.')
    }
    if (kind === 'facility' && !['Point', 'MultiPoint'].includes(feature.geometry.type)) {
      throw new Error('Facility features must use Point or MultiPoint geometry.')
    }
    return kind ? { ...feature, properties: { ...feature.properties, resqKind: kind } } : null
  }).filter(Boolean)

  if (!features.length) throw new Error('GeoJSON must contain at least one road or supported critical facility.')
  return { type: 'FeatureCollection', features }
}

function haversineKm(from, to) {
  const radians = (degrees) => degrees * Math.PI / 180
  const latitudeDelta = radians(to[1] - from[1])
  const longitudeDelta = radians(to[0] - from[0])
  const a = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(from[1])) * Math.cos(radians(to[1])) * Math.sin(longitudeDelta / 2) ** 2
  return 6371.0088 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

export function findNearbyFacilities(capturePoint, featureCollection) {
  if (!capturePoint || !Number.isFinite(capturePoint.latitude) || !Number.isFinite(capturePoint.longitude)
    || capturePoint.latitude < -90 || capturePoint.latitude > 90
    || capturePoint.longitude < -180 || capturePoint.longitude > 180) {
    return { status: 'missing_capture_coordinates', facilities: [] }
  }
  const facilities = featureCollection?.features?.filter((feature) => feature.properties?.resqKind === 'facility') || []
  if (!facilities.length) return { status: 'missing_facility_data', facilities: [] }
  return {
    status: 'available',
    facilities: facilities.flatMap((feature) => {
      const positions = feature.geometry.type === 'Point'
        ? [feature.geometry.coordinates]
        : feature.geometry.type === 'MultiPoint' ? feature.geometry.coordinates : []
      return positions.map((coordinates) => ({
        name: String(feature.properties.name || feature.properties.amenity || 'Unnamed imported facility'),
        coordinates,
        distanceKm: haversineKm([capturePoint.longitude, capturePoint.latitude], coordinates),
        source: 'user-imported GeoJSON',
      }))
    }).sort((left, right) => left.distanceKm - right.distanceKm).slice(0, 5),
  }
}

export function parseUavMetadata(rawValue) {
  if (rawValue == null || rawValue === '') return null
  if (typeof rawValue !== 'string' || rawValue.length > 4096) {
    throw new Error('UAV metadata must be valid JSON under 4 KB.')
  }

  let value
  try {
    value = JSON.parse(rawValue)
  } catch {
    throw new Error('UAV metadata must be valid JSON.')
  }
  if (!isObject(value)) throw new Error('UAV metadata must be a JSON object.')
  rejectUnknownKeys(value, ['capturedAt', 'gnss', 'camera'], 'UAV metadata')

  const metadata = {}
  if (value.capturedAt !== undefined) {
    if (typeof value.capturedAt !== 'string' || value.capturedAt.length > 80 || Number.isNaN(Date.parse(value.capturedAt))) {
      throw new Error('capturedAt must be a valid date or timestamp.')
    }
    metadata.capturedAt = value.capturedAt
  }

  if (value.gnss !== undefined) {
    if (!isObject(value.gnss)) throw new Error('gnss must be an object.')
    rejectUnknownKeys(value.gnss, ['latitude', 'longitude', 'altitudeM'], 'gnss')
    if (value.gnss.latitude === undefined || value.gnss.longitude === undefined) {
      throw new Error('gnss requires latitude and longitude.')
    }
    metadata.gnss = {
      latitude: boundedNumber(value.gnss.latitude, -90, 90, 'GNSS latitude'),
      longitude: boundedNumber(value.gnss.longitude, -180, 180, 'GNSS longitude'),
    }
    if (value.gnss.altitudeM !== undefined) {
      metadata.gnss.altitudeM = boundedNumber(value.gnss.altitudeM, -1000, 30000, 'GNSS altitude')
    }
  }

  if (value.camera !== undefined) {
    if (!isObject(value.camera)) throw new Error('camera must be an object.')
    if (Object.keys(value.camera).length === 0) throw new Error('camera must include orientation or complete intrinsics.')
    rejectUnknownKeys(value.camera, [
      'yawDeg', 'pitchDeg', 'rollDeg', 'fx', 'fy', 'cx', 'cy', 'imageWidthPx', 'imageHeightPx',
    ], 'camera')
    const camera = {}
    const angleFields = [
      ['yawDeg', -360, 360],
      ['pitchDeg', -90, 90],
      ['rollDeg', -180, 180],
    ]
    for (const [field, minimum, maximum] of angleFields) {
      if (value.camera[field] !== undefined) {
        camera[field] = boundedNumber(value.camera[field], minimum, maximum, field)
      }
    }

    const intrinsicFields = ['fx', 'fy', 'cx', 'cy', 'imageWidthPx', 'imageHeightPx']
    const hasIntrinsics = intrinsicFields.some((field) => value.camera[field] !== undefined)
    if (hasIntrinsics && !intrinsicFields.every((field) => value.camera[field] !== undefined)) {
      throw new Error('Camera intrinsics require fx, fy, cx, cy, imageWidthPx, and imageHeightPx.')
    }
    if (hasIntrinsics) {
      camera.fx = boundedNumber(value.camera.fx, Number.EPSILON, 100000, 'fx')
      camera.fy = boundedNumber(value.camera.fy, Number.EPSILON, 100000, 'fy')
      camera.imageWidthPx = boundedNumber(value.camera.imageWidthPx, 1, 100000, 'imageWidthPx')
      camera.imageHeightPx = boundedNumber(value.camera.imageHeightPx, 1, 100000, 'imageHeightPx')
      if (!Number.isInteger(camera.imageWidthPx) || !Number.isInteger(camera.imageHeightPx)) {
        throw new Error('Camera image dimensions must be whole pixels.')
      }
      camera.cx = boundedNumber(value.camera.cx, 0, camera.imageWidthPx, 'cx')
      camera.cy = boundedNumber(value.camera.cy, 0, camera.imageHeightPx, 'cy')
    }
    metadata.camera = camera
  }

  if (!metadata.capturedAt && !metadata.gnss && !metadata.camera) {
    throw new Error('Provide at least one capture timestamp, GNSS position, or camera value.')
  }

  return metadata
}

export function calculateResponsePlan(analysis) {
  const reasons = []
  const urgency = analysis.rescueUrgency
  const urgencyScore = urgencyPoints[urgency.level] ?? 0
  if (urgencyScore > 0) {
    reasons.push({
      factor: `Rescue urgency: ${urgency.level}`,
      points: urgencyScore,
      evidence: urgency.evidence,
      source: 'AI visual assessment',
    })
  }

  const highestDamage = analysis.visibleDamage.reduce((highest, item) => {
    return (damagePoints[item.severity] ?? 0) > (damagePoints[highest] ?? 0) ? item.severity : highest
  }, 'none')
  const damageScore = damagePoints[highestDamage] ?? 0
  if (damageScore > 0) {
    const evidence = analysis.visibleDamage.find((item) => item.severity === highestDamage)
    reasons.push({
      factor: `Visible damage: ${highestDamage}`,
      points: damageScore,
      evidence: evidence.evidence,
      source: 'AI visual assessment',
    })
  }

  const peopleFinding = analysis.detectedObjects.find((item) => item.category === 'people')
  if (peopleFinding) {
    reasons.push({
      factor: 'People visible in imagery',
      points: 20,
      evidence: peopleFinding.evidence,
      source: 'AI visual assessment',
    })
  }

  const infrastructureFinding = analysis.detectedObjects.find((item) => item.category === 'infrastructure')
  if (infrastructureFinding) {
    reasons.push({
      factor: 'Infrastructure visible in imagery',
      points: 10,
      evidence: infrastructureFinding.evidence,
      source: 'AI visual assessment',
    })
  }

  const affectedArea = analysis.possibleAffectedAreas[0]
  if (affectedArea) {
    reasons.push({
      factor: 'Possible affected area reported',
      points: 5,
      evidence: affectedArea.evidence,
      source: 'AI visual assessment',
    })
  }

  if (!reasons.length) {
    return {
      priority: 'Unscored',
      score: null,
      reasons: [],
      scoringNote: 'No positive, evidence-backed priority factors were reported.',
    }
  }

  const score = Math.min(100, reasons.reduce((total, reason) => total + reason.points, 0))
  const priority = score >= 70 ? 'P1' : score >= 45 ? 'P2' : score >= 20 ? 'P3' : 'P4'
  return {
    priority,
    score,
    reasons,
    scoringNote: 'Rule-based triage aid, not a probability or field-verified severity. Human review is required.',
  }
}

export function recommendResources(analysis) {
  const recommendations = []
  const peopleFinding = analysis.detectedObjects.find((item) => item.category === 'people')
  if (peopleFinding || ['high', 'critical'].includes(analysis.rescueUrgency.level)) {
    recommendations.push({
      resource: 'Search-and-rescue team',
      rationale: 'Assess and assist people at the scene; the image does not establish a people count.',
      evidence: peopleFinding?.evidence || analysis.rescueUrgency.evidence,
    })
  }

  const severeDamage = analysis.visibleDamage.find((item) => ['high', 'critical'].includes(item.severity))
  if (severeDamage) {
    recommendations.push({
      resource: 'Structural assessment team',
      rationale: 'Verify the reported visible damage before entry or repair decisions.',
      evidence: severeDamage.evidence,
    })
  }

  const infrastructureFinding = analysis.detectedObjects.find((item) => item.category === 'infrastructure')
  if (infrastructureFinding) {
    recommendations.push({
      resource: 'Infrastructure inspection team',
      rationale: 'Field-check the visible infrastructure and identify access constraints.',
      evidence: infrastructureFinding.evidence,
    })
  }

  const medicalAction = analysis.recommendedActions.find((item) => /\b(medical|triage|first aid|injur)\b/i.test(`${item.action} ${item.rationale}`))
  if (medicalAction) {
    recommendations.push({
      resource: 'Medical assessment team',
      rationale: 'A medical action was recommended by the visual assessment; no injury count is inferred.',
      evidence: medicalAction.evidence,
    })
  }

  return recommendations
}

export function buildAgentResults(analysis, metadata) {
  const priority = calculateResponsePlan(analysis)
  const resources = recommendResources(analysis)
  const geospatialStatus = metadata?.gnss ? 'partial' : 'unavailable'
  return [
    {
      name: 'Vision Agent',
      status: 'completed',
      source: 'Gemini visual assessment',
      summary: `${analysis.detectedObjects.length} object finding(s), ${analysis.visibleDamage.length} damage finding(s), ${analysis.possibleAffectedAreas.length} affected-area finding(s).`,
    },
    {
      name: 'Damage Assessment Agent',
      status: 'completed',
      source: 'Vision findings',
      summary: analysis.visibleDamage.length
        ? `Highest reported visible damage: ${analysis.visibleDamage.reduce((highest, item) => (damagePoints[item.severity] > damagePoints[highest] ? item.severity : highest), 'none')}. Not a structural safety certification.`
        : 'No visible damage was confidently identified.',
    },
    {
      name: 'Geospatial Agent',
      status: geospatialStatus,
      source: metadata?.gnss ? 'User-supplied UAV metadata' : 'No usable location metadata',
      summary: metadata?.gnss
        ? 'UAV capture point is available; detections are not projected to ground coordinates. Roads/facilities context is unavailable.'
        : 'No capture coordinates supplied. Roads/facilities context and detection locations are unavailable.',
    },
    {
      name: 'Prioritisation Agent',
      status: priority.score === null ? 'unscored' : 'completed',
      source: 'Transparent evidence-weighted rules',
      summary: priority.score === null ? priority.scoringNote : `${priority.priority} · ${priority.score}/100 heuristic score from ${priority.reasons.length} evidence-backed factor(s).`,
    },
    {
      name: 'Emergency Response Agent',
      status: 'completed',
      source: 'Evidence-linked resource rules',
      summary: resources.length
        ? `${resources.length} resource type(s) recommended; quantities and ETAs are not inferred.`
        : 'No specific resource recommendation is supported by current findings.',
    },
  ]
}

export function buildReportRows(analysis) {
  const rows = []
  analysis.detectedObjects.forEach((finding) => rows.push({
    type: 'object',
    category: finding.category,
    severity: '',
    description: finding.description,
    evidence: finding.evidence,
    locationStatus: 'unavailable',
  }))
  analysis.visibleDamage.forEach((finding) => rows.push({
    type: 'damage',
    category: '',
    severity: finding.severity,
    description: finding.description,
    evidence: finding.evidence,
    locationStatus: 'unavailable',
  }))
  analysis.possibleAffectedAreas.forEach((finding) => rows.push({
    type: 'affected_area',
    category: '',
    severity: '',
    description: finding.description,
    evidence: finding.evidence,
    locationStatus: 'unavailable',
  }))
  analysis.recommendedActions.forEach((finding) => rows.push({
    type: 'recommended_action',
    category: '',
    severity: '',
    description: finding.action,
    evidence: `${finding.rationale} Evidence: ${finding.evidence}`,
    locationStatus: 'unavailable',
  }))
  return rows
}

export function toCSV(rows) {
  const columns = ['type', 'category', 'severity', 'description', 'evidence', 'locationStatus']
  const escapeValue = (value) => {
    let text = String(value ?? '')
    if (/^[\t\r\n ]*[=+\-@]/.test(text)) text = `'${text}`
    return `"${text.replaceAll('"', '""')}"`
  }
  return [
    columns.map(escapeValue).join(','),
    ...rows.map((row) => columns.map((column) => escapeValue(row[column])).join(',')),
  ].join('\r\n')
}

export function buildCaptureGeoJSON(metadata, missionName) {
  const latitude = metadata?.gnss?.latitude
  const longitude = metadata?.gnss?.longitude
  const hasValidCoordinates = Number.isFinite(latitude) && Number.isFinite(longitude)
    && latitude >= -90 && latitude <= 90 && longitude >= -180 && longitude <= 180
  const coordinates = hasValidCoordinates ? [longitude, latitude] : null
  const features = coordinates ? [{
    type: 'Feature',
    geometry: { type: 'Point', coordinates },
    properties: {
      featureType: 'uav_capture_point',
      missionName: String(missionName ?? 'Mission image'),
      provenance: 'user_supplied_uav_gnss',
      locationStatus: 'reported_capture_location',
      altitudeM: metadata.gnss.altitudeM ?? null,
      capturedAt: metadata.capturedAt ?? null,
      positionalAccuracy: 'unverified',
      note: 'This is the UAV capture point, not a georeferenced detection.',
    },
  }] : []

  return { type: 'FeatureCollection', features }
}
