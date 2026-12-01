import { useEffect, useRef, useState } from 'react'
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  Building2,
  CheckCircle2,
  Check,
  ChevronDown,
  Clock3,
  Compass,
  FileImage,
  FileText,
  FileVideo,
  HeartPulse,
  Layers3,
  MapPin,
  Menu,
  MoreHorizontal,
  Plus,
  Radio,
  Route,
  ScanLine,
  Search,
  Shield,
  ShieldCheck,
  Siren,
  Trash2,
  Truck,
  UploadCloud,
  Users,
  X,
  Zap,
} from 'lucide-react'
import DisasterMap from './DisasterMap.jsx'
import './App.css'

const navigation = [
  { label: 'Command Center', icon: Activity, target: 'overview' },
  { label: 'Mission Upload', icon: UploadCloud, target: 'mission-upload' },
  { label: 'AI Analysis', icon: ScanLine, target: 'ai-analysis' },
  { label: 'Disaster Map', icon: MapPin, target: 'disaster-map' },
  { label: 'Response Planner', icon: Route, target: 'response-planner' },
  { label: 'Reports', icon: FileText, target: 'reports' },
]

const stats = [
  { label: 'People detected', value: '1,284', delta: '+12.8%', icon: Users, tone: 'blue', note: 'vs. previous scan' },
  { label: 'Vehicles detected', value: '346', delta: '+8.2%', icon: Truck, tone: 'violet', note: 'vs. previous scan' },
  { label: 'Buildings detected', value: '2,091', delta: '+3.4%', icon: Building2, tone: 'cyan', note: 'vs. previous scan' },
  { label: 'Damaged infrastructure', value: '28', delta: '−2.1%', icon: AlertTriangle, tone: 'orange', note: 'vs. previous scan', down: true },
  { label: 'Critical zones', value: '07', delta: '2 new', icon: Siren, tone: 'red', note: 'require attention', alert: true },
]

const detections = [
  { time: '09:42:18', type: 'Person cluster', location: 'North Riverside · Sector 04', confidence: '98.4%', severity: 'Critical', color: 'red', icon: Users },
  { time: '09:38:51', type: 'Structural damage', location: 'Old Town · Block 12', confidence: '94.1%', severity: 'High', color: 'orange', icon: Building2 },
  { time: '09:34:06', type: 'Flooded roadway', location: 'East Bridge · Route 7', confidence: '91.7%', severity: 'High', color: 'orange', icon: AlertTriangle },
  { time: '09:27:33', type: 'Emergency vehicle', location: 'Central District · Zone 02', confidence: '99.2%', severity: 'Moderate', color: 'blue', icon: Truck },
]

const agents = [
  { name: 'Vision Agent', detail: 'Object detection & scene parsing', status: 'Analyzing', icon: ScanLine, progress: 82, color: 'blue' },
  { name: 'Damage Assessment Agent', detail: 'Structural integrity evaluation', status: 'Processing', icon: Building2, progress: 64, color: 'orange' },
  { name: 'Geospatial Agent', detail: 'Terrain & location intelligence', status: 'Active', icon: Compass, progress: 100, color: 'cyan' },
  { name: 'Priority Agent', detail: 'Triage & urgency classification', status: 'Active', icon: Zap, progress: 100, color: 'violet' },
  { name: 'Response Planning Agent', detail: 'Resource allocation & routing', status: 'Queued', icon: Route, progress: 28, color: 'green' },
]

function Sidebar({ active, onNavigate, open, onClose }) {
  return (
    <>
      {open && <button className="sidebar-backdrop" aria-label="Close navigation" onClick={onClose} />}
      <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
        <div className="brand">
          <div className="brand-mark"><Shield aria-hidden="true" size={22} strokeWidth={2.2} /><span /></div>
          <div className="brand-copy"><strong>RESQ<span> AI</span></strong><small>CRISIS RESPONSE</small></div>
          <button className="icon-button sidebar-close" aria-label="Close navigation" onClick={onClose}><X size={19} /></button>
        </div>

        <div className="workspace-switcher">
          <div className="workspace-icon"><Radio size={16} /></div>
          <div><small>ACTIVE WORKSPACE</small><strong>Field Operations</strong></div>
          <ChevronDown size={15} className="workspace-chevron" />
        </div>

        <div className="nav-caption">OPERATIONS</div>
        <nav className="side-nav" aria-label="Main navigation">
          {navigation.map(({ label, icon: Icon, target }) => (
            <button
              className={`nav-item ${active === label ? 'nav-item-active' : ''}`}
              key={label}
              onClick={() => onNavigate(label, target)}
              aria-current={active === label ? 'page' : undefined}
            >
              <Icon size={18} strokeWidth={1.8} />
              <span>{label}</span>
              {label === 'AI Analysis' && <span className="nav-count">5</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="sidebar-status"><span className="pulse-dot" /><span>All systems operational</span></div>
          <div className="profile">
            <div className="avatar">JM</div>
            <div className="profile-copy"><strong>Jordan Miller</strong><small>Incident Commander</small></div>
            <MoreHorizontal size={19} className="profile-more" />
          </div>
        </div>
      </aside>
    </>
  )
}

function SectionHeading({ eyebrow, title, action, children }) {
  return (
    <div className="section-heading">
      <div>
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <h2>{title}</h2>
        {children}
      </div>
      {action}
    </div>
  )
}

function StatCard({ stat }) {
  const Icon = stat.icon
  const ChangeIcon = stat.down ? ArrowDownRight : ArrowUpRight
  return (
    <article className="stat-card">
      <div className={`stat-icon icon-${stat.tone}`}><Icon size={18} strokeWidth={1.9} /></div>
      {stat.alert && <span className="stat-alert"><span /> ACTIVE</span>}
      <p>{stat.label}</p>
      <div className="stat-value-row">
        <strong>{stat.value}</strong>
        <span className={`stat-change ${stat.alert ? 'change-alert' : stat.down ? 'change-down' : ''}`}>
          {!stat.alert && <ChangeIcon size={13} />}{stat.delta}
        </span>
      </div>
      <small>{stat.note}</small>
    </article>
  )
}

function MapPanel() {
  return (
    <section className="panel map-panel" id="disaster-map">
      <SectionHeading
        eyebrow="SIMULATED SITUATIONAL AWARENESS"
        title="Disaster map"
      >
        <span className="panel-subtitle">SIMULATED DEMO DATA <span className="separator-dot">·</span> Chennai, India</span>
      </SectionHeading>
      <DisasterMap />
      <div className="map-footer">
        <div><span className="map-footer-icon"><MapPin size={15} /></span><span><strong>8 simulated locations</strong><small>Across 5 categories</small></span></div>
        <div><span className="map-footer-icon map-footer-orange"><Layers3 size={15} /></span><span><strong>1 simulated flood zone</strong><small>Illustrative overlay</small></span></div>
        <span className="map-expand-label">SIMULATED DEMO DATA</span>
      </div>
    </section>
  )
}

function AgentsPanel() {
  return (
    <section className="panel agents-panel" id="ai-analysis">
      <SectionHeading
        eyebrow="SIMULATED AGENT WORKFLOW"
        title="Demo agent status"
        action={<button className="icon-button more-button" aria-label="More agent options"><MoreHorizontal size={20} /></button>}
      >
        <span className="panel-subtitle">5 simulated agents · not Gemini results</span>
      </SectionHeading>
      <div className="agent-list">
        {agents.map(({ name, detail, status, icon: Icon, progress, color }) => (
          <div className="agent-row" key={name}>
            <div className={`agent-icon agent-${color}`}><Icon size={16} /></div>
            <div className="agent-main">
              <div className="agent-name-row"><strong>{name}</strong><span className={`agent-status status-${status.toLowerCase()}`}><i />{status}</span></div>
              <small>{detail}</small>
              <div className="progress-track"><span className={`progress-${color}`} style={{ width: `${progress}%` }} /></div>
            </div>
          </div>
        ))}
      </div>
      <div className="agent-footnote"><Bot size={14} /> Simulated statuses only; no agent workflow is running.</div>
    </section>
  )
}

function ActivityTable() {
  return (
    <section className="panel activity-panel" id="reports">
      <SectionHeading
        eyebrow="LATEST INTELLIGENCE"
        title="Recent detections"
        action={<button className="text-button"><span className="filter-mark">☷</span> Filter <ChevronDown size={14} /></button>}
      >
        <span className="panel-subtitle">AI-verified events from active mission</span>
      </SectionHeading>
      <div className="table-scroll">
        <table>
          <thead><tr><th>DETECTION</th><th>LOCATION</th><th>CONFIDENCE</th><th>SEVERITY</th><th>TIME</th></tr></thead>
          <tbody>
            {detections.map(({ time, type, location, confidence, severity, color, icon: Icon }) => (
              <tr key={time}>
                <td><span className={`detection-icon detection-${color}`}><Icon size={15} /></span><strong>{type}</strong></td>
                <td className="location-cell"><MapPin size={13} />{location}</td>
                <td><span className="confidence"><span />{confidence}</span></td>
                <td><span className={`severity severity-${color}`}>{severity}</span></td>
                <td className="time-cell">{time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <button className="view-all">View all detections <ArrowUpRight size={14} /></button>
    </section>
  )
}

function MissionUploadWidget({ onNavigate }) {
  return (
    <section className="panel upload-panel" id="mission-upload">
      <SectionHeading eyebrow="MISSION INTAKE" title="Start a mission" />
      <button className="upload-drop upload-drop-action" type="button" onClick={onNavigate}>
        <span className="upload-icon"><UploadCloud size={18} /></span>
        <strong>Create a mission and add imagery</strong>
        <small>Images and video are previewed locally</small>
        <span className="upload-formats">JPG · JPEG · PNG · WEBP · MP4 · MOV</span>
      </button>
      <div className="upload-meta"><span><ShieldCheck size={13} /> Files stay on this device</span><span>LOCAL</span></div>
    </section>
  )
}

const initialMissionDetails = {
  name: '',
  disasterType: '',
  location: '',
  date: '',
  description: '',
}

const supportedFileTypes = {
  jpg: { kind: 'image', label: 'JPEG' },
  jpeg: { kind: 'image', label: 'JPEG' },
  png: { kind: 'image', label: 'PNG' },
  webp: { kind: 'image', label: 'WEBP' },
  mp4: { kind: 'video', label: 'MP4' },
  mov: { kind: 'video', label: 'MOV' },
}

function getSupportedFileType(file) {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (extension && Object.hasOwn(supportedFileTypes, extension)) {
    return supportedFileTypes[extension]
  }

  if (extension === file.name.toLowerCase()) {
    const typeByMime = {
      'image/jpeg': supportedFileTypes.jpeg,
      'image/png': supportedFileTypes.png,
      'image/webp': supportedFileTypes.webp,
      'video/mp4': supportedFileTypes.mp4,
      'video/quicktime': supportedFileTypes.mov,
    }
    return typeByMime[file.type] || null
  }

  return null
}

function formatFileSize(size) {
  if (size < 1024) return `${size} B`
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(size < 10 * 1024 ? 1 : 0)} KB`
  return `${(size / (1024 * 1024)).toFixed(1)} MB`
}

function AnalysisPage({ missions, onNavigate }) {
  const imageOptions = missions.flatMap((mission) => mission.files
    .filter((item) => item.kind === 'image' && item.file)
    .map((item) => ({
      id: `${mission.id}:${item.id}`,
      missionName: mission.name,
      file: item.file,
      name: item.name,
      mimeType: item.file.type || ({
        JPEG: 'image/jpeg',
        PNG: 'image/png',
        WEBP: 'image/webp',
      }[item.type] || ''),
    })))
  const [selectedImageId, setSelectedImageId] = useState('')
  const [analysis, setAnalysis] = useState(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [error, setError] = useState('')
  const selectedImage = imageOptions.find(({ id }) => id === selectedImageId) || imageOptions[0]

  const startAnalysis = async () => {
    if (!selectedImage) {
      setError('Submit a mission with at least one image before starting analysis.')
      return
    }

    setError('')
    setAnalysis(null)
    setIsAnalyzing(true)
    try {
      const formData = new FormData()
      const image = selectedImage.mimeType
        ? new File([selectedImage.file], selectedImage.name, { type: selectedImage.mimeType })
        : selectedImage.file
      formData.append('image', image, selectedImage.name)
      const response = await fetch('/api/analyze', { method: 'POST', body: formData })
      const body = await response.json().catch(() => null)
      if (!response.ok) {
        throw new Error(body?.error || 'The image analysis request failed. Please try again.')
      }
      if (body?.source !== 'gemini' || !body.analysis) {
        throw new Error('The server returned an invalid analysis response.')
      }
      setAnalysis(body.analysis)
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to analyze this image. Please try again.')
    } finally {
      setIsAnalyzing(false)
    }
  }

  return (
    <div className="analysis-page">
      <div className="mission-page-intro">
        <div>
          <div className="page-kicker"><span className="local-tag">GEMINI-POWERED</span><span className="kicker-divider" /><span>IMAGE ASSESSMENT</span></div>
          <h1>AI analysis<span className="title-period">.</span></h1>
          <p>Request a visual assessment of a submitted mission image.</p>
        </div>
        <div className="local-data-note"><ShieldCheck size={16} /><span><strong>Server-side analysis</strong><small>Only the selected image is sent when you start</small></span></div>
      </div>

      <div className="analysis-layout">
        <section className="panel analysis-request-panel" aria-labelledby="analysis-request-heading">
          <div className="mission-section-heading">
            <div className="mission-step">01</div>
            <div><h2 id="analysis-request-heading">Choose mission imagery</h2><p>Your image is sent securely to the server for Gemini analysis.</p></div>
          </div>
          {imageOptions.length ? (
            <label className="analysis-image-picker" htmlFor="analysis-image">
              <span>Mission image</span>
              <select
                id="analysis-image"
                value={selectedImage?.id || ''}
                onChange={(event) => {
                  setSelectedImageId(event.target.value)
                  setAnalysis(null)
                  setError('')
                }}
                disabled={isAnalyzing}
              >
                {imageOptions.map(({ id, missionName, name }) => (
                  <option value={id} key={id}>{missionName} · {name}</option>
                ))}
              </select>
            </label>
          ) : (
            <div className="analysis-empty">
              <FileImage size={23} />
              <strong>No submitted mission images</strong>
              <span>Upload and submit an image in Mission Upload to make it available here.</span>
              <button type="button" className="text-button" onClick={() => onNavigate('Mission Upload', 'mission-upload')}>
                Go to Mission Upload <ArrowUpRight size={14} />
              </button>
            </div>
          )}
          {selectedImage && (
            <div className="analysis-selected-image">
              <FileImage size={15} />
              <span><strong>{selectedImage.name}</strong><small>{selectedImage.missionName} · image only</small></span>
            </div>
          )}
          {error && <div className="analysis-message analysis-error" role="alert"><AlertCircle size={16} />{error}</div>}
          {isAnalyzing && <div className="analysis-message analysis-loading" role="status"><span className="analysis-spinner" /> Sending image to Gemini for assessment…</div>}
          <button
            type="button"
            className="submit-mission-button analysis-start-button"
            onClick={startAnalysis}
            disabled={!selectedImage || isAnalyzing}
          >
            <ScanLine size={16} /> {isAnalyzing ? 'Analyzing image…' : 'Start Analysis'}
          </button>
        </section>

        <AgentsPanel />
      </div>

      {analysis && (
        <section className="panel analysis-results-panel" aria-labelledby="analysis-results-heading">
          <div className="analysis-results-heading">
            <div>
              <div className="page-kicker"><span className="real-result-tag"><CheckCircle2 size={12} /> ACTUAL GEMINI RESULT</span></div>
              <h2 id="analysis-results-heading">Image assessment</h2>
              <p>{selectedImage?.name} · This assessment is based only on the submitted image.</p>
            </div>
            <span className="analysis-source-badge">Gemini vision</span>
          </div>

          <div className="analysis-urgency">
            <span>RESCUE URGENCY</span>
            <strong>{analysis.rescueUrgency.level}</strong>
            <p>{analysis.rescueUrgency.explanation}</p>
            <small>Evidence: {analysis.rescueUrgency.evidence}</small>
          </div>

          <div className="analysis-result-grid">
            <section>
              <h3>Detected objects</h3>
              {analysis.detectedObjects.length
                ? <ul>{analysis.detectedObjects.map((item, index) => <li key={`object-${index}`}><strong>{item.category}</strong><span>{item.description}</span><small>Evidence: {item.evidence}</small></li>)}</ul>
                : <p className="analysis-no-items">No relevant objects confidently identified.</p>}
            </section>
            <section>
              <h3>Visible damage</h3>
              {analysis.visibleDamage.length
                ? <ul>{analysis.visibleDamage.map((item, index) => <li key={`damage-${index}`}><strong>{item.severity} severity</strong><span>{item.description}</span><small>Evidence: {item.evidence}</small></li>)}</ul>
                : <p className="analysis-no-items">No visible damage was confidently identified.</p>}
            </section>
            <section>
              <h3>Possible affected areas</h3>
              {analysis.possibleAffectedAreas.length
                ? <ul>{analysis.possibleAffectedAreas.map((item, index) => <li key={`area-${index}`}><span>{item.description}</span><small>Evidence: {item.evidence}</small></li>)}</ul>
                : <p className="analysis-no-items">No affected area could be identified from the image.</p>}
            </section>
            <section>
              <h3>Recommended response actions</h3>
              {analysis.recommendedActions.length
                ? <ul>{analysis.recommendedActions.map((item, index) => <li key={`action-${index}`}><strong>{item.action}</strong><span>{item.rationale}</span><small>Evidence: {item.evidence}</small></li>)}</ul>
                : <p className="analysis-no-items">No specific actions were recommended.</p>}
            </section>
            <section className="analysis-limitations">
              <h3>Uncertainty & limitations</h3>
              {analysis.uncertaintyAndLimitations.length
                ? <ul>{analysis.uncertaintyAndLimitations.map((item, index) => <li key={`limitation-${index}`}>{item}</li>)}</ul>
                : <p className="analysis-no-items">No additional limitations were reported.</p>}
              <p>Do not use this visual assessment as a substitute for field verification. It does not establish GPS coordinates, casualty counts, or damage measurements.</p>
            </section>
          </div>
        </section>
      )}
    </div>
  )
}

function MissionUploadPage({ missions, onSave }) {
  const [details, setDetails] = useState(initialMissionDetails)
  const [files, setFiles] = useState([])
  const [fieldErrors, setFieldErrors] = useState({})
  const [feedback, setFeedback] = useState(null)
  const [isDragging, setIsDragging] = useState(false)
  const fileInputRef = useRef(null)
  const filesRef = useRef(files)

  useEffect(() => {
    filesRef.current = files
  }, [files])
  useEffect(() => () => {
    filesRef.current.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl))
  }, [])

  const addFiles = (fileList) => {
    const incomingFiles = Array.from(fileList || [])
    const acceptedFiles = []
    const rejectedNames = []

    incomingFiles.forEach((file, index) => {
      const fileType = getSupportedFileType(file)
      if (!fileType) {
        rejectedNames.push(file.name)
        return
      }

      acceptedFiles.push({
        id: `${Date.now()}-${index}-${file.name}`,
        file,
        kind: fileType.kind,
        typeLabel: fileType.label,
        previewUrl: URL.createObjectURL(file),
      })
    })

    if (acceptedFiles.length) {
      setFiles((current) => [...current, ...acceptedFiles])
      setFieldErrors((current) => ({ ...current, files: '' }))
    }

    setFeedback(rejectedNames.length
      ? {
          type: 'error',
          message: `Unsupported file${rejectedNames.length > 1 ? 's' : ''} skipped: ${rejectedNames.join(', ')}. Choose JPG, JPEG, PNG, WEBP, MP4, or MOV.`,
        }
      : null)
  }

  const updateDetail = (field, value) => {
    setDetails((current) => ({ ...current, [field]: value }))
    setFieldErrors((current) => ({ ...current, [field]: '' }))
    setFeedback(null)
  }

  const removeFile = (fileId) => {
    const removedFile = files.find(({ id }) => id === fileId)
    if (removedFile) URL.revokeObjectURL(removedFile.previewUrl)
    setFiles((current) => current.filter(({ id }) => id !== fileId))
    setFeedback(null)
  }

  const clearFiles = () => {
    files.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl))
    setFiles([])
    setFieldErrors((current) => ({ ...current, files: '' }))
    setFeedback(null)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleSubmit = (event) => {
    event.preventDefault()
    const nextErrors = {}
    if (!details.name.trim()) nextErrors.name = 'Enter a mission name.'
    if (!details.disasterType) nextErrors.disasterType = 'Select a disaster type.'
    if (!details.location.trim()) nextErrors.location = 'Enter a location.'
    if (!details.date) nextErrors.date = 'Select the mission date.'
    if (!files.length) nextErrors.files = 'Add at least one supported image or video file.'

    if (Object.keys(nextErrors).length) {
      setFieldErrors(nextErrors)
      setFeedback({ type: 'error', message: 'Review the required fields before submitting.' })
      document.getElementById(Object.keys(nextErrors)[0] === 'files' ? 'mission-files' : `mission-${Object.keys(nextErrors)[0]}`)?.focus()
      return
    }

    onSave({
      id: `${Date.now()}`,
      ...details,
      name: details.name.trim(),
      location: details.location.trim(),
      files: files.map(({ id, file, typeLabel }) => ({
        id,
        name: file.name,
        size: formatFileSize(file.size),
        type: typeLabel,
        kind: getSupportedFileType(file)?.kind,
        file,
      })),
      createdAt: new Date().toISOString(),
    })
    files.forEach(({ previewUrl }) => URL.revokeObjectURL(previewUrl))
    setFiles([])
    setDetails(initialMissionDetails)
    setFieldErrors({})
    setFeedback({
      type: 'success',
      message: 'Mission saved locally. Images are sent for analysis only when you start Gemini analysis.',
    })
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    addFiles(event.dataTransfer.files)
  }

  return (
    <div className="mission-page">
      <div className="mission-page-intro">
        <div>
          <div className="page-kicker"><span className="local-tag">LOCAL WORKFLOW</span><span className="kicker-divider" /><span>MISSION INTAKE</span></div>
          <h1>Mission upload<span className="title-period">.</span></h1>
          <p>Prepare imagery and incident details for a new disaster assessment mission.</p>
        </div>
        <div className="local-data-note"><ShieldCheck size={16} /><span><strong>Private by default</strong><small>Files remain in this browser session</small></span></div>
      </div>

      <form className="mission-form" onSubmit={handleSubmit} noValidate>
        <section className="panel mission-form-panel" aria-labelledby="mission-details-heading">
          <div className="mission-section-heading">
            <div className="mission-step">01</div>
            <div><h2 id="mission-details-heading">Mission details</h2><p>Identify the incident and provide field context.</p></div>
          </div>

          <div className="mission-fields-grid">
            <div className="mission-field mission-field-wide">
              <label htmlFor="mission-name">Mission name <span>*</span></label>
              <input
                id="mission-name"
                name="name"
                value={details.name}
                onChange={(event) => updateDetail('name', event.target.value)}
                placeholder="e.g. Coastal flood assessment"
                required
                aria-invalid={Boolean(fieldErrors.name)}
                aria-describedby={fieldErrors.name ? 'mission-name-error' : undefined}
              />
              {fieldErrors.name && <span className="field-error" id="mission-name-error">{fieldErrors.name}</span>}
            </div>
            <div className="mission-field">
              <label htmlFor="mission-disasterType">Disaster type <span>*</span></label>
              <select
                id="mission-disasterType"
                name="disasterType"
                value={details.disasterType}
                onChange={(event) => updateDetail('disasterType', event.target.value)}
                required
                aria-invalid={Boolean(fieldErrors.disasterType)}
                aria-describedby={fieldErrors.disasterType ? 'mission-disasterType-error' : undefined}
              >
                <option value="">Select a disaster type</option>
                <option value="Flood">Flood</option>
                <option value="Earthquake">Earthquake</option>
                <option value="Cyclone">Cyclone</option>
                <option value="Fire">Fire</option>
                <option value="Other">Other</option>
              </select>
              {fieldErrors.disasterType && <span className="field-error" id="mission-disasterType-error">{fieldErrors.disasterType}</span>}
            </div>
            <div className="mission-field">
              <label htmlFor="mission-location">Location <span>*</span></label>
              <div className="mission-input-icon"><MapPin size={15} aria-hidden="true" /><input
                id="mission-location"
                name="location"
                value={details.location}
                onChange={(event) => updateDetail('location', event.target.value)}
                placeholder="City, region, or coordinates"
                required
                aria-invalid={Boolean(fieldErrors.location)}
                aria-describedby={fieldErrors.location ? 'mission-location-error' : undefined}
              /></div>
              {fieldErrors.location && <span className="field-error" id="mission-location-error">{fieldErrors.location}</span>}
            </div>
            <div className="mission-field">
              <label htmlFor="mission-date">Mission date <span>*</span></label>
              <input
                id="mission-date"
                name="date"
                type="date"
                value={details.date}
                onChange={(event) => updateDetail('date', event.target.value)}
                required
                aria-invalid={Boolean(fieldErrors.date)}
                aria-describedby={fieldErrors.date ? 'mission-date-error' : undefined}
              />
              {fieldErrors.date && <span className="field-error" id="mission-date-error">{fieldErrors.date}</span>}
            </div>
            <div className="mission-field mission-field-wide">
              <label htmlFor="mission-description">Description <span className="optional-label">OPTIONAL</span></label>
              <textarea
                id="mission-description"
                name="description"
                value={details.description}
                onChange={(event) => updateDetail('description', event.target.value)}
                placeholder="Add relevant observations, access constraints, or response context."
                rows="4"
              />
            </div>
          </div>
        </section>

        <section className="panel mission-files-panel" aria-labelledby="mission-files-heading">
          <div className="mission-section-heading">
            <div className="mission-step">02</div>
            <div><h2 id="mission-files-heading">Assessment imagery</h2><p>Add photos or video captured by field teams or aircraft.</p></div>
          </div>

          <input
            ref={fileInputRef}
            className="mission-file-input"
            type="file"
            accept=".jpg,.jpeg,.png,.webp,.mp4,.mov,image/jpeg,image/png,image/webp,video/mp4,video/quicktime"
            multiple
            aria-hidden="true"
            hidden
            tabIndex={-1}
            onChange={(event) => {
              addFiles(event.target.files)
              event.target.value = ''
            }}
          />
          <div
            className={`mission-dropzone ${isDragging ? 'mission-dropzone-active' : ''}`}
            role="button"
            tabIndex={0}
            aria-label="Choose image or video files, or drag and drop them here"
            aria-invalid={Boolean(fieldErrors.files)}
            aria-describedby={fieldErrors.files ? 'mission-file-types mission-files-error' : 'mission-file-types'}
            id="mission-files"
            onClick={() => fileInputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault()
                fileInputRef.current?.click()
              }
            }}
            onDragEnter={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDragOver={(event) => event.preventDefault()}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget)) setIsDragging(false)
            }}
            onDrop={handleDrop}
          >
            <span className="mission-drop-icon"><UploadCloud size={22} aria-hidden="true" /></span>
            <strong>Drop files here or <span>browse files</span></strong>
            <small>Images and video are previewed locally before submission.</small>
            <span className="mission-file-types" id="mission-file-types">JPG · JPEG · PNG · WEBP · MP4 · MOV <span>Images and video files</span></span>
          </div>
          {fieldErrors.files && <span className="field-error mission-file-error" id="mission-files-error">{fieldErrors.files}</span>}

          {files.length > 0 && (
            <div className="selected-files">
              <div className="selected-files-heading">
                <div><h3>Selected files</h3><span>{files.length} {files.length === 1 ? 'file' : 'files'} · ready for local processing</span></div>
                <button className="clear-files-button" type="button" onClick={clearFiles}><Trash2 size={14} /> Clear all</button>
              </div>
              <ul className="mission-file-list">
                {files.map((item) => {
                  const PreviewIcon = item.kind === 'image' ? FileImage : FileVideo
                  return (
                    <li className="mission-file-card" key={item.id}>
                      <div className="mission-file-preview">
                        {item.kind === 'image'
                          ? <img src={item.previewUrl} alt={`Preview of ${item.file.name}`} />
                          : <video src={item.previewUrl} controls preload="metadata" aria-label={`Preview of ${item.file.name}`} />}
                      </div>
                      <div className="mission-file-info">
                        <div className="mission-file-name"><PreviewIcon size={15} aria-hidden="true" /><strong title={item.file.name}>{item.file.name}</strong></div>
                        <div className="mission-file-meta"><span>{item.typeLabel}</span><span>{formatFileSize(item.file.size)}</span></div>
                        <span className="file-processing-status"><span /> Ready for local processing</span>
                      </div>
                      <button className="remove-file-button" type="button" aria-label={`Remove ${item.file.name}`} onClick={() => removeFile(item.id)}><X size={16} /></button>
                    </li>
                  )
                })}
              </ul>
            </div>
          )}

          <div className="mission-privacy-note"><ShieldCheck size={15} /><span>Mission details and files stay in this browser session until you explicitly start AI analysis. Only the selected image is then sent to the server.</span></div>
        </section>

        {feedback && (
          <div className={`mission-feedback mission-feedback-${feedback.type}`} role={feedback.type === 'error' ? 'alert' : 'status'}>
            {feedback.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
            <span>{feedback.message}</span>
          </div>
        )}

        <div className="mission-submit-row">
          <span><span className="required-mark">*</span> Required fields · Description is optional</span>
          <button className="submit-mission-button" type="submit"><Plus size={16} /> Submit Mission</button>
        </div>
      </form>

      {missions.length > 0 && (
        <section className="panel local-missions-panel" aria-labelledby="local-missions-heading">
          <div className="mission-section-heading">
            <div className="mission-step mission-step-done"><Check size={16} /></div>
            <div><h2 id="local-missions-heading">Missions created this session</h2><p>Stored in local application state only; this list clears on refresh.</p></div>
            <span className="local-count">{missions.length} {missions.length === 1 ? 'MISSION' : 'MISSIONS'}</span>
          </div>
          <ul className="local-mission-list">
            {missions.map((mission) => (
              <li key={mission.id}>
                <div><strong>{mission.name}</strong><span>{mission.disasterType} <i>·</i> {mission.location} <i>·</i> {mission.date}</span></div>
                <span className="local-mission-files">{mission.files.length} {mission.files.length === 1 ? 'file' : 'files'} · local only</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}

function ResponsePlanner() {
  return (
    <section className="panel planner-panel" id="response-planner">
      <SectionHeading
        eyebrow="RECOMMENDED ACTION"
        title="Response planner"
        action={<span className="priority-badge"><span /> PRIORITY 1</span>}
      />
      <div className="planner-callout">
        <div className="planner-callout-icon"><HeartPulse size={17} /></div>
        <div><strong>Search & rescue recommended</strong><p>North Riverside · Sector 04</p></div>
      </div>
      <div className="planner-stats">
        <div><strong>8<span> personnel</span></strong><small>Suggested team</small></div>
        <div><strong>ETA <span>12 min</span></strong><small>Nearest response unit</small></div>
      </div>
      <button className="plan-button" onClick={() => window.alert('DEMO: Response plan is ready for commander review.')}>Review response plan <ArrowUpRight size={15} /></button>
      <div className="planner-note"><AlertTriangle size={13} /> Recommendation requires commander approval</div>
    </section>
  )
}

function App() {
  const [active, setActive] = useState('Command Center')
  const [menuOpen, setMenuOpen] = useState(false)
  const [missions, setMissions] = useState([])

  const navigate = (label, target) => {
    setActive(label)
    setMenuOpen(false)
    if (target === 'mission-upload' || target === 'ai-analysis') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }

    window.requestAnimationFrame(() => {
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    })
  }

  return (
    <div className="app-shell" id="overview">
      <Sidebar active={active} onNavigate={navigate} open={menuOpen} onClose={() => setMenuOpen(false)} />
      <main className="main-content">
        <header className="topbar">
          <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setMenuOpen(true)}><Menu size={20} /></button>
          <div className="breadcrumb"><span>RESQ AI</span><span className="breadcrumb-slash">/</span><strong>{active === 'Mission Upload' ? 'Mission Upload' : 'Operations'}</strong></div>
          <div className="topbar-right">
            <div className="mission-status"><span className="live-dot" /><span>{active === 'Mission Upload' ? 'LOCAL WORKFLOW' : active === 'AI Analysis' ? 'IMAGE ANALYSIS' : 'MISSION ACTIVE'}</span></div>
            <div className="system-health"><HeartPulse size={15} /><span>System health</span><strong>98.6%</strong></div>
            <button className="icon-button top-search" aria-label="Search"><Search size={18} /></button>
            <button className="icon-button notification-button" aria-label="Notifications"><span className="notification-dot" /><Radio size={18} /></button>
            <div className="top-avatar">JM</div>
          </div>
        </header>

        {active === 'Mission Upload' ? (
          <MissionUploadPage
            missions={missions}
            onSave={(mission) => setMissions((current) => [mission, ...current])}
          />
        ) : active === 'AI Analysis' ? (
          <AnalysisPage missions={missions} onNavigate={navigate} />
        ) : (
        <div className="dashboard-content">
          <section className="page-intro">
            <div>
              <div className="page-kicker"><span className="demo-tag">DEMO</span><span className="kicker-divider" /><span>DECEMBER 01, 2026</span><span className="kicker-divider" /><span><Clock3 size={13} /> 09:42:18 UTC</span></div>
              <h1>Command center<span className="title-period">.</span></h1>
              <p>Real-time intelligence for faster, coordinated disaster response.</p>
            </div>
            <button className="mission-select"><span className="mission-select-icon"><Radio size={16} /></span><span><small>ACTIVE MISSION</small><strong>Coastal Flood Response</strong></span><ChevronDown size={15} /></button>
          </section>

          <section className="stats-grid" aria-label="Mission statistics">
            {stats.map((stat) => <StatCard key={stat.label} stat={stat} />)}
          </section>

          <div className="primary-grid">
            <MapPanel />
            <AgentsPanel />
          </div>

          <div className="secondary-grid">
            <ActivityTable />
            <div className="right-stack">
              <MissionUploadWidget onNavigate={() => navigate('Mission Upload', 'mission-upload')} />
              <ResponsePlanner />
            </div>
          </div>

          <footer className="dashboard-footer">
            <span><Shield size={13} /> RESQ AI <span className="footer-separator">·</span> BUILT FOR THE MOMENTS THAT MATTER</span>
            <span><span className="pulse-dot" /> DEMO ENVIRONMENT <span className="footer-separator">·</span> NO LIVE DATA</span>
          </footer>
        </div>
        )}
      </main>
    </div>
  )
}

export default App
