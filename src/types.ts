import type { Feature, MultiPolygon, Polygon } from 'geojson'

export type Lang = 'en' | 'fil' | 'ceb'
export type Tab = 'home' | 'updates' | 'schedule' | 'ask' | 'me'

export interface BarangayProps { psgc: string; name: string; namria_pcode: string; area_km2: number; vertices: number; geometry_quality: string }
export type BarangayFeature = Feature<Polygon | MultiPolygon, BarangayProps>
export interface BoundaryData {
  city: Feature<Polygon>
  barangays: BarangayFeature[]
  datasetVersion: string
  status: string
  limitations: string[]
}

export type SelectionMethod = 'map-pan' | 'map-tap' | 'gps' | 'nudge'
export type GeoStatus = 'valid' | 'clarified'
export interface LocationRecord {
  lng: number
  lat: number
  barangayPsgc: string
  barangayName: string
  city: 'Iligan City'
  method: SelectionMethod
  gpsAccuracyM?: number
  datasetVersion: string
  validationStatus: GeoStatus
  validatedAt: string
}

export type Category = 'leak' | 'no-water' | 'low-pressure' | 'quality' | 'other'
export type ReportStatus = 'received' | 'review' | 'field' | 'resolved' | 'invalid'
export interface ReportEvent { status: ReportStatus; at: string; note: string }
export type EvidenceKind = 'recorded' | 'uploaded' | 'sample' | 'none'
export type SkipReason = 'unsafe' | 'no-camera' | 'not-suitable' | 'other'
export interface Evidence {
  kind: EvidenceKind
  blobKey?: string // IndexedDB key (recorded/uploaded)
  sampleKey?: string // static sample clip id
  mime?: string
  sizeBytes?: number
  durationS?: number
  thumb?: string // small JPEG data URL
  attachedAt: string
  confirmed: boolean
  skipReason?: SkipReason
  demo?: boolean // recorded from the demo test-pattern camera
}
export interface Report {
  ref: string
  evidence?: Evidence
  category: Category
  description: string
  location: LocationRecord
  street?: string
  sitio?: string
  landmark?: string
  submittedAt: string
  status: ReportStatus
  events: ReportEvent[]
}
export interface ReportDraft {
  category?: Category
  description: string
  location?: LocationRecord
  street: string
  sitio: string
  landmark: string
  suggestedBarangay?: string
  evidence?: Evidence
  from?: 'chat'
}

/** What another resident's report looks like to everyone else: category, place and status only. Never their words, video or exact spot. */
export interface PublicReport {
  ref: string
  category: Category
  status: ReportStatus
  submittedAt: string
  location: Pick<LocationRecord, 'lng' | 'lat' | 'barangayPsgc' | 'barangayName'>
  sitio?: string
}

export type ServiceState = 'interruption' | 'planned' | 'supply' | 'next' | 'none'

export interface Announcement {
  id: string
  kind: 'interruption' | 'planned' | 'info'
  areas: string[] // barangay psgc codes
  startsAt: string
  endsAt?: string
  restoreBy?: string // only present when the notice itself states a restoration time
  publishedAt: string
  updatedAt: string
  source: string
  title: Record<Lang, string>
  body: Record<Lang, string>
}

export type ChatCard =
  | { type: 'status'; psgc: string }
  | { type: 'notice'; id: string }
  | { type: 'supply'; psgc: string }
  | { type: 'ration'; psgc: string }
  | { type: 'report'; ref: string }
  | { type: 'draft' }
export interface ChatAction {
  id: 'confirm-location' | 'record-video' | 'sign-in' | 'open-updates' | 'open-schedule' | 'review-report'
  label: string
}
export interface ChatMessageData {
  id: string
  role: 'user' | 'hut'
  text: string
  cards?: ChatCard[]
  actions?: ChatAction[]
  sources?: string[]
  /** suggested next questions, shown as chips under the answer */
  followUps?: string[]
  /** the question as HUTTIE understood it, when it relied on earlier turns */
  understood?: string
  at: string
}
