export type IncidentSourceType = 'CCTV_ALERT' | 'VEHICLE_ALERT' | 'PUBLIC_REPORT';

export type VerificationStatus = 'PENDING_VERIFICATION' | 'VERIFIED' | 'REJECTED';

export type ResponseStatus =
  | 'ALERT_RECEIVED'
  | 'INCIDENT_REVIEWED'
  | 'INCIDENT_VERIFIED'
  | 'AMBULANCE_ASSIGNED'
  | 'AMBULANCE_EN_ROUTE'
  | 'ARRIVAL_RECORDED';

export type UrgencyPriority = 'HIGH' | 'MEDIUM' | 'LOW';

export type AmbulanceAvailability = 'Available' | 'Assigned' | 'En route' | 'Arrived';

export interface CCTVCameraRecord {
  camera_id: string;
  name: string;
  location: string;
  latitude: number;
  longitude: number;
  road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
  is_active: boolean;
}

export interface ResponseLogItem {
  id: string;
  milestone: string;
  notes: string;
  created_at: string;
}

export interface UrgencyFeatureSet {
  source: IncidentSourceType;
  event_type: string;
  impact_indicator: string;
  vehicles_involved: number | null;
  road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
  additional_info: string;
}

export interface ModelMetricSummary {
  algorithm: 'Random Forest Classifier' | 'Decision Tree Classifier';
  accuracy: number;
  precision: number;
  recall: number;
  f1_score: number;
  confusion_matrix: number[][]; // HIGH, MEDIUM, LOW
}

export interface AIUrgencyResult {
  suggested_priority: UrgencyPriority;
  confidence: number;
  decision_tree_priority: UrgencyPriority;
  random_forest_priority: UrgencyPriority;
  probabilities: Record<UrgencyPriority, number>;
  missing_fields: string[];
  factors: string[];
  safeguard_note: string;
}

export interface IncidentRecord {
  incident_id: string;
  source: IncidentSourceType;
  location: string;
  latitude: number;
  longitude: number;
  description: string;
  category: string;
  road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
  vehicles_involved: number | null;
  impact_indicator: string;
  reporter_name: string;
  reporter_contact_masked: string; // Never expose personal contact publicly
  evidence_image_name?: string;
  evidence_image_url?: string;
  camera_id?: string;
  device_identifier?: string;
  ai_urgency_suggestion: UrgencyPriority;
  ai_analysis: AIUrgencyResult;
  coordinator_urgency_override: UrgencyPriority | null;
  verification_status: VerificationStatus;
  response_status: ResponseStatus;
  assigned_ambulance_id: string | null;
  selected_hospital_id: string | null;
  is_simulated: boolean;
  is_demo: boolean;
  timestamp: string;
  response_logs: ResponseLogItem[];
}

export interface AmbulanceRecord {
  ambulance_id: string;
  operator_name: string;
  location_name: string;
  latitude: number;
  longitude: number;
  availability: AmbulanceAvailability;
  assigned_incident_id: string | null;
  response_status: AmbulanceAvailability;
  is_demo: boolean;
  last_updated: string;
}

export interface HospitalRecord {
  hospital_id: string;
  name: string;
  location: string;
  latitude: number;
  longitude: number;
  contact_number: string;
  available_facilities: string[];
  is_demo: boolean;
  last_updated: string;
}
