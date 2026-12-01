import {
  buildAgentResults,
  buildCaptureGeoJSON,
  calculateResponsePlan,
  recommendResources,
} from '../src/lib/disaster-response.js'

export function orchestrateAssessment(analysis, metadata, missionName = 'Mission image') {
  return {
    analysis,
    agents: buildAgentResults(analysis, metadata),
    priority: calculateResponsePlan(analysis),
    resourceRecommendations: recommendResources(analysis),
    geospatial: {
      capturePoint: buildCaptureGeoJSON(metadata, missionName),
      detectionLocations: 'unavailable_without_calibrated_projection',
      roadsAndFacilities: 'unavailable_without_reference_dataset',
    },
  }
}
