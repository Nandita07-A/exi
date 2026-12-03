export type Role = 'admin' | 'officer' | 'citizen'

export interface User {
  id: number
  name: string
  email: string
  role: Role
  department?: string | null
  ward?: string | null
  avatarColor?: string
  isActive?: boolean
  phone?: string | null
  createdAt?: string
  lastLoginAt?: string | null
}

export interface Ward {
  id?: number
  code?: string
  name: string
  zone?: string
  population?: number
  lat?: number
  lng?: number
  total?: number
  resolved?: number
  open?: number
  potholes?: number
  resolutionRate?: number
  perLakh?: number
}

export interface WardStat {
  ward: string
  zone?: string
  population?: number
  lat?: number
  lng?: number
  total: number
  resolved: number
  open: number
  potholes: number
  resolutionRate: number
  perLakh: number
}

export type ComplaintStatus =
  | 'submitted' | 'verified' | 'assigned' | 'in_progress' | 'resolved' | 'rejected'

export interface Complaint {
  id: number
  ref: string
  category: string
  title: string
  description?: string
  lat: number
  lng: number
  address?: string | null
  ward?: string | null
  severity: string
  status: ComplaintStatus
  priority: number
  department?: string | null
  imageUrl?: string | null
  createdAt?: string
  updatedAt?: string
  resolvedAt?: string | null
  citizen?: string | null
  assignee?: string | null
  assignedTo?: number | null
  resolutionNote?: string | null
  ageHours?: number | null
  slaHours?: number
  distanceKm?: number
  detectionId?: number | null
  timeline?: TimelineStep[]
  nearby?: Complaint[]
}

export interface TimelineStep {
  key: string
  label: string
  at: string | null
  done: boolean
  note?: string
}

export interface CategoryMeta { key: string; label: string; icon: string; severity: string }
export interface TrendPoint { date: string; submitted: number; resolved: number; movingAvg?: number }
export interface MixPoint { status?: string; severity?: string; key?: string; label?: string; count: number; resolved?: number; open?: number }

export interface DashboardData {
  generatedAt: string
  city: { name: string; state: string; authority: string; center: { lat: number; lng: number }; bounds: Bounds }
  kpis: Kpis
  trend: TrendPoint[]
  statusMix: MixPoint[]
  categories: MixPoint[]
  severityMix: MixPoint[]
  wards: WardStat[]
  transport: TransportSummary
  waste: WasteSummary
  emergency: EmergencySummary
  infrastructure: InfraStatus[]
  recentComplaints: Complaint[]
  activity: ActivityLog[]
  notifications: AppNotification[]
  dataNotice: string
}

export interface Kpis {
  totalComplaints: number
  openComplaints: number
  resolvedComplaints: number
  resolutionRate: number
  potholeReports: number
  activePotholes: number
  criticalOpen: number
  overdueComplaints: number
  avgResolutionHours: number
  slaCompliance: number
  citizens: number
  wastePending: number
  emergencyActive: number
  unitsAvailable: number
  resolvedThisWeek: number
  newThisWeek: number
}

export interface TransportSummary {
  routes: number; stops: number; vehicles: number; avgFrequencyMin: number
  inService: number; delayed: number; avgOccupancy: number
  feedSource: string; feedNote: string
}
export interface WasteSummary {
  reports: number; pending: number; collected: number; vehicles: number; collecting: number
  avgFill: number; tonnesThisWeek: number; byWard: { ward: string; reports: number }[]
  feedSource: string; guidance?: Guidance[]; schedulesToday?: number
}
export interface Guidance { stream: string; color: string; items: string[]; note: string }
export interface EmergencySummary {
  units: number; available: number; onScene: number; enRoute: number
  activeRequests: number; closedRequests: number
  byKind: Record<string, number>; avgEtaMin: number; feedSource: string
  contacts: PublicContact[]; unitPositions?: EmergencyUnit[]
}
export interface PublicContact { service: string; number: string; note: string }
export interface InfraStatus { system: string; status: 'operational' | 'degraded' | 'critical'; open: number; metric: string; note: string }

export interface ActivityLog {
  id: number; actor: string; action: string; entity?: string
  entityId?: number; detail?: string; createdAt: string
}

export interface AppNotification {
  id: number; title: string; message?: string; level: 'info' | 'success' | 'warning' | 'critical'
  link?: string | null; isRead: boolean; createdAt: string
}

export interface Bounds { south: number; west: number; north: number; east: number }

export interface Landmark {
  id: number; name: string; kind: string; lat: number; lng: number; ward?: string
  description?: string; heightM?: number; footprintM?: number; source?: string
}
export interface Road { name: string; kind: string; lane_m: number; path: [number, number][] }
export interface Park { name: string; lat: number; lng: number; radius_m: number }

export interface TwinMarker {
  id: number; ref: string; lat: number; lng: number; title: string; category: string
  severity: string; status: string; ward?: string; address?: string; open: boolean; createdAt?: string
}
export interface BusRoute {
  id: number; code: string; name: string; operator: string; origin: string; destination: string
  fareMin: number; fareMax: number; distanceKm: number; frequencyMin: number
  serviceHours: string; color: string; path?: [number, number][]
  stops?: BusStop[]; source?: string; stopCount?: number
  analytics?: { distanceKm: number; frequencyMin: number; stopsPerKm: number; farePerKm: number }
  vehicles?: BusVehicle[]
}
export interface BusStop {
  id: number; code: string; name: string; lat: number; lng: number; ward?: string; routes?: string[]
}
export interface BusVehicle {
  id: number; vehicleNo: string; routeCode?: string; routeName?: string; routeColor?: string
  lat: number; lng: number; occupancyPct: number; status: string; source: string; updatedAt?: string
}
export interface TwinData {
  city: { name: string; state: string; authority: string; center: { lat: number; lng: number }; bounds: Bounds }
  bounds: Bounds
  center: { lat: number; lng: number }
  wards: Ward[]
  landmarks: Landmark[]
  roads: Road[]
  parks: Park[]
  markers: TwinMarker[]
  transit: { routes: { code: string; name: string; color: string; path: [number, number][]; distanceKm: number }[]; stops: BusStop[]; vehicles: BusVehicle[]; source: string }
  emergency: { units: EmergencyUnit[]; source: string }
  waste: { vehicles: WasteVehicle[]; source: string }
  provenance: Record<string, string>
}

export interface EmergencyUnit {
  id: number; callsign: string; kind: 'ambulance' | 'fire' | 'police' | 'disaster'
  lat: number; lng: number; base?: string; status: string; contact?: string; source?: string
}

export interface EmergencyRequest {
  id: number; ref: string; type: string; lat: number; lng: number; address?: string
  description?: string; priority: string; status: string; unit?: string | null
  etaMin?: number | null; createdAt?: string; dispatchedAt?: string | null
  resolvedAt?: string | null; isDemo?: boolean; unitDetail?: EmergencyUnit | null
  distanceKm?: number
}

export interface WasteReport {
  id: number; ref: string; wasteType: string; severity: string; lat: number; lng: number
  ward?: string; address?: string; status: string; createdAt?: string; complaintId?: number
  imageUrl?: string | null
}
export interface WasteSchedule {
  id: number; ward: string; dayOfWeek: number; day?: string; window: string
  stream: string; vehicle?: string; status: string; isToday?: boolean
}
export interface WasteVehicle {
  id: number; vehicleNo: string; ward?: string; lat: number; lng: number
  status: string; fillPct: number; source: string; updatedAt?: string
}

export interface Detection {
  id: number; ref: string; engine: string; modelVersion: string; isTrainedModel: boolean
  potholeCount: number; maxConfidence: number; severity: string
  detections: DetectionBox[]; lat?: number; lng?: number; address?: string
  complaintId?: number | null; processingMs?: number; imageUrl?: string | null
  annotatedUrl?: string | null; createdAt?: string
}
export interface DetectionBox {
  x: number; y: number; w: number; h: number; confidence: number
  areaRatio: number; label: string; signal?: string; pixel?: { x: number; y: number; w: number; h: number }
}
export interface DetectResponse {
  detection: Detection
  engine: string
  engineDetail: string
  isTrainedModel: boolean
  threshold: number
  image: { url: string; annotatedUrl?: string | null; width: number; height: number }
  imageMeta: { width: number; height: number }
  confidenceAvg: number
  severity: string
  processingMs: number
  notice: string
}

export interface AnalyticsData {
  rangeDays: number
  kpis: Kpis
  trend: TrendPoint[]
  categories: MixPoint[]
  wards: WardStat[]
  statusMix: MixPoint[]
  severityMix: MixPoint[]
  resolutionByCategory: { key: string; label: string; avgHours: number; resolved: number }[]
  officers: { id: number; name: string; department?: string; assigned: number; resolved: number; open: number; closureRate: number }[]
  hotspots: { lat: number; lng: number; count: number; open: number; highSeverity: number; potholes: number; intensity: number }[]
  weekly: { label: string; submitted: number; resolved: number }[]
  departments: { department: string; assigned: number; resolved: number }[]
  dataNotice: string
}

export interface AdminStats {
  kpis: Kpis
  users: { total: number; byRole: Record<string, number> }
  officers: { id: number; name: string; email: string; role: string; department?: string; ward?: string; assigned: number; open: number; isActive: boolean; lastLoginAt?: string | null }[]
  wards: WardStat[]
  system: { database: string; city: string; dataMode: string }
}
