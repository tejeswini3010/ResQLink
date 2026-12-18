import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ambulance,
  Building2,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  HelpCircle,
  Link2,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { LeafletMap } from './LeafletMap';
import { apiUrl } from '../utils/api';
import type {
  AmbulanceRecord,
  CCTVCameraRecord,
  HospitalRecommendation,
  HospitalRecord,
  IncidentRecord,
  ResponseStatus,
  UrgencyPriority,
  UserRole,
  VerificationStatus,
} from '../types/resqlink';

interface IncidentManagementPageProps {
  incidents: IncidentRecord[];
  ambulances: AmbulanceRecord[];
  hospitals: HospitalRecord[];
  cameras: CCTVCameraRecord[];
  selectedIncidentId: string;
  userRole: UserRole;
  onSelectIncident: (id: string) => void;
  onOpenAuth: () => void;
  onVerify: (
    id: string,
    decision: 'VERIFIED' | 'REJECTED' | 'NEEDS_REVIEW',
    notes?: string,
    urgencyOverride?: UrgencyPriority | null,
  ) => Promise<void>;
  onLinkDuplicate: (id: string, duplicateOfId: string | null) => Promise<void>;
  onUpdateResponse: (
    id: string,
    payload: {
      ambulance_id?: string;
      hospital_id?: string;
      response_status?: ResponseStatus;
    },
  ) => Promise<void>;
}

const TIMELINE_STEPS: Array<{ status: ResponseStatus; milestone: string }> = [
  { status: 'ALERT_RECEIVED', milestone: 'Alert received' },
  { status: 'INCIDENT_REVIEWED', milestone: 'Incident reviewed' },
  { status: 'INCIDENT_VERIFIED', milestone: 'Incident verified' },
  { status: 'AMBULANCE_ASSIGNED', milestone: 'Ambulance assigned' },
  { status: 'AMBULANCE_EN_ROUTE', milestone: 'Ambulance en route' },
  { status: 'ARRIVAL_RECORDED', milestone: 'Arrival recorded' },
];

export function IncidentManagementPage({
  incidents,
  ambulances,
  hospitals,
  cameras,
  selectedIncidentId,
  userRole,
  onSelectIncident,
  onOpenAuth,
  onVerify,
  onLinkDuplicate,
  onUpdateResponse,
}: IncidentManagementPageProps) {
  const incident =
    incidents.find((i) => i.incident_id === selectedIncidentId) || incidents[0] || null;

  const [notes, setNotes] = useState('');
  const [urgencyOverride, setUrgencyOverride] = useState<'' | UrgencyPriority>('');
  const [selectedAmbId, setSelectedAmbId] = useState('');
  const [selectedHospId, setSelectedHospId] = useState('');
  const [manualDuplicateTarget, setManualDuplicateTarget] = useState('');
  const [rankedHospitals, setRankedHospitals] = useState<HospitalRecommendation[]>([]);
  const [busy, setBusy] = useState(false);

  const isCoordinator = userRole === 'COORDINATOR' || userRole === 'ADMIN';
  const isAmbulanceOrCoord = isCoordinator || userRole === 'AMBULANCE';

  useEffect(() => {
    if (!incident) return;
    setUrgencyOverride(incident.coordinator_urgency_override || '');
    setSelectedAmbId(incident.assigned_ambulance_id || '');
    setSelectedHospId(incident.selected_hospital_id || '');
    setManualDuplicateTarget(incident.duplicate_of_id || '');
    setNotes('');

    let cancelled = false;
    fetch(apiUrl(`/api/incidents/${encodeURIComponent(incident.incident_id)}/hospitals`))
      .then((res) => (res.ok ? res.json() : Promise.reject()))
      .then((list: HospitalRecommendation[]) => {
        if (!cancelled) setRankedHospitals(list);
      })
      .catch(() => {
        if (!cancelled) {
          setRankedHospitals(
            hospitals.map((h) => ({
              ...h,
              distance_km: 0,
              estimated_travel_min: 0,
              recommendation_score: 0,
              recommendation_reasons: [],
            })),
          );
        }
      });
    return () => {
      cancelled = true;
    };
  }, [incident?.incident_id, hospitals]);

  if (!incident) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 text-center text-sm text-slate-600">
        No incident records available. Use one of the intake pages or reset demo data.
      </div>
    );
  }

  const effectiveUrgency =
    incident.coordinator_urgency_override || incident.ai_urgency_suggestion;

  const availableAmbulances = ambulances.filter(
    (a) =>
      a.availability === 'Available' || a.ambulance_id === incident.assigned_ambulance_id,
  );

  const selectedHospInfo = rankedHospitals.find((h) => h.hospital_id === selectedHospId) || rankedHospitals[0];

  const currentStageIndex = TIMELINE_STEPS.findIndex(
    (s) => s.status === incident.response_status,
  );

  const handleVerifyDecision = async (decision: Extract<VerificationStatus, 'VERIFIED' | 'REJECTED' | 'NEEDS_REVIEW'>) => {
    setBusy(true);
    try {
      await onVerify(
        incident.incident_id,
        decision,
        notes.trim() || undefined,
        urgencyOverride || null,
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAssignResources = async () => {
    setBusy(true);
    try {
      await onUpdateResponse(incident.incident_id, {
        ambulance_id: selectedAmbId || undefined,
        hospital_id: selectedHospId || undefined,
      });
    } finally {
      setBusy(false);
    }
  };

  const handleStageUpdate = async (status: ResponseStatus) => {
    setBusy(true);
    try {
      await onUpdateResponse(incident.incident_id, { response_status: status });
    } finally {
      setBusy(false);
    }
  };

  const handleLinkDup = async (targetId: string | null) => {
    setBusy(true);
    try {
      await onLinkDuplicate(incident.incident_id, targetId);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Incident Verification, Duplicates &amp; Coordination Console
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Human-in-the-loop verification, duplicate linking, urgency override, sample ambulance
            assignment, and 6-stage response tracking.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="incident-selector" className="text-xs font-medium text-slate-700">
            Active Incident:
          </label>
          <select
            id="incident-selector"
            value={incident.incident_id}
            onChange={(e) => onSelectIncident(e.target.value)}
            className="px-3 py-2 text-xs font-mono font-semibold border border-slate-300 rounded-lg bg-white text-slate-900"
          >
            {incidents.map((item) => (
              <option key={item.incident_id} value={item.incident_id}>
                {item.incident_id} · {item.source} · {item.verification_status}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!isCoordinator && (
        <div className="bg-slate-900 text-white rounded-xl px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-3">
          <span>
            Role <strong>{userRole}</strong> has read-only access to verification and resource
            assignment. Sign in as a <strong>COORDINATOR</strong> or <strong>ADMIN</strong> to
            verify, link duplicates, or assign ambulances.
          </span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3 py-1.5 bg-orange-600 hover:bg-orange-700 text-white rounded-lg font-semibold"
          >
            Sign In / Switch Role
          </button>
        </div>
      )}

      {/* Top Overview + Map */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-sm font-bold text-slate-900">
                  {incident.incident_id}
                </span>
                <span className="text-xs font-mono text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
                  {incident.source}
                </span>
                {incident.is_simulated && (
                  <span className="text-[11px] font-semibold text-orange-700 bg-orange-50 border border-orange-200 px-2 py-0.5 rounded">
                    SIMULATED
                  </span>
                )}
                {incident.duplicate_of_id && (
                  <span className="text-[11px] font-semibold text-slate-700 bg-slate-200 px-2 py-0.5 rounded">
                    DUPLICATE OF {incident.duplicate_of_id}
                  </span>
                )}
              </div>
              <h2 className="text-base font-semibold text-slate-900 mt-1">{incident.location}</h2>
              <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                Coords: {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)} · Logged:{' '}
                {new Date(incident.timestamp).toLocaleString()}
              </p>
            </div>
            <span
              className={`px-2.5 py-1 text-xs font-bold rounded-md ${
                incident.verification_status === 'VERIFIED'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                  : incident.verification_status === 'REJECTED'
                    ? 'bg-slate-100 text-slate-600 border border-slate-200'
                    : incident.verification_status === 'NEEDS_REVIEW'
                      ? 'bg-amber-50 text-amber-800 border border-amber-200'
                      : 'bg-orange-50 text-orange-800 border border-orange-200'
              }`}
            >
              {incident.verification_status.replace(/_/g, ' ')}
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="font-semibold text-slate-900 flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5 text-slate-500" />
              Incident Summary
            </div>
            <p className="text-slate-700 leading-relaxed bg-slate-50 border border-slate-200 rounded-lg p-3">
              {incident.description}
            </p>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs pt-1">
            <div>
              <div className="text-slate-500">Category</div>
              <div className="font-medium text-slate-900 mt-0.5">{incident.category}</div>
            </div>
            <div>
              <div className="text-slate-500">Road Type</div>
              <div className="font-medium text-slate-900 mt-0.5">
                {incident.road_type.replace('_', ' ')}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Vehicles Involved</div>
              <div className="font-medium text-slate-900 mt-0.5 tabular-nums">
                {incident.vehicles_involved !== null ? incident.vehicles_involved : 'Unknown'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Reporter / Origin</div>
              <div className="font-medium text-slate-900 mt-0.5">{incident.reporter_name}</div>
            </div>
            <div>
              <div className="text-slate-500">Contact Privacy</div>
              <div className="font-mono text-slate-700 mt-0.5">
                {incident.reporter_contact_masked || 'Not provided'}
              </div>
            </div>
            <div>
              <div className="text-slate-500">Effective Urgency</div>
              <div
                className={`font-bold mt-0.5 ${
                  effectiveUrgency === 'HIGH'
                    ? 'text-red-600'
                    : effectiveUrgency === 'MEDIUM'
                      ? 'text-orange-600'
                      : 'text-slate-700'
                }`}
              >
                {effectiveUrgency}
                {incident.coordinator_urgency_override ? ' (Human Override)' : ' (AI Suggested)'}
              </div>
            </div>
          </div>

          {incident.evidence_image_url && (
            <div className="pt-2">
              <div className="text-xs font-medium text-slate-700 mb-1.5">
                Uploaded Incident Photo ({incident.evidence_image_name || 'attachment'})
              </div>
              <img
                src={incident.evidence_image_url}
                alt="Uploaded accident context"
                className="max-h-44 rounded-lg border border-slate-200 object-cover"
              />
            </div>
          )}
        </div>

        <div className="lg:col-span-6">
          <LeafletMap
            center={[incident.latitude, incident.longitude]}
            incidents={[incident]}
            ambulances={ambulances}
            hospitals={hospitals}
            cameras={cameras}
            selectedIncidentId={incident.incident_id}
            heightClass="h-[390px]"
          />
        </div>
      </div>

      {/* Duplicate Detection & Linking Panel */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Copy className="w-4 h-4 text-orange-600" />
            Duplicate Report Detection &amp; Coordinator Linking
          </h2>
          {incident.linked_duplicate_ids && incident.linked_duplicate_ids.length > 0 && (
            <span className="font-mono bg-slate-100 px-2.5 py-1 rounded text-slate-800">
              Linked duplicates merged here: {incident.linked_duplicate_ids.join(', ')}
            </span>
          )}
        </div>

        {incident.duplicate_of_id ? (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg flex flex-wrap items-center justify-between gap-3">
            <span>
              This report is linked as a duplicate of{' '}
              <strong className="font-mono">{incident.duplicate_of_id}</strong>.
            </span>
            <button
              type="button"
              disabled={!isCoordinator || busy}
              onClick={() => handleLinkDup(null)}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-100 font-semibold disabled:opacity-50"
            >
              Unlink Duplicate
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
            <div className="lg:col-span-7 space-y-2">
              {incident.possible_duplicates && incident.possible_duplicates.length > 0 ? (
                incident.possible_duplicates.map((cand) => (
                  <div
                    key={cand.incident_id}
                    className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        <span className="font-mono">{cand.incident_id}</span> · {cand.source} ·{' '}
                        <span className="text-amber-800">
                          {Math.round(cand.similarity_score * 100)}% match
                        </span>
                      </div>
                      <div className="text-slate-600">
                        {cand.location} ({cand.reason})
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={!isCoordinator || busy}
                      onClick={() => handleLinkDup(cand.incident_id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-lg font-semibold disabled:opacity-50"
                    >
                      <Link2 className="w-3.5 h-3.5" />
                      Link as Duplicate of {cand.incident_id}
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-slate-600">
                  No automatic spatial/temporal duplicate candidates detected within 0.85 km and 90
                  minutes.
                </div>
              )}
            </div>

            <div className="lg:col-span-5 flex items-end gap-2">
              <div className="flex-1">
                <label htmlFor="manual-dup-select" className="block font-medium text-slate-700 mb-1">
                  Manual Duplicate Link
                </label>
                <select
                  id="manual-dup-select"
                  disabled={!isCoordinator || busy}
                  value={manualDuplicateTarget}
                  onChange={(e) => setManualDuplicateTarget(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
                >
                  <option value="">-- Select Primary Incident --</option>
                  {incidents
                    .filter((item) => item.incident_id !== incident.incident_id)
                    .map((item) => (
                      <option key={item.incident_id} value={item.incident_id}>
                        {item.incident_id} · {item.location}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!isCoordinator || busy || !manualDuplicateTarget}
                onClick={() => handleLinkDup(manualDuplicateTarget)}
                className="px-3.5 py-2 bg-slate-900 text-white rounded-lg font-semibold disabled:opacity-50 whitespace-nowrap"
              >
                Link Selected
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Verification + AI Decision Support + Dispatch Coordination */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* AI Urgency & Verification Card */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-slate-900" />
              AI Urgency Suggestion &amp; Coordinator Verification
            </h2>
            <span className="font-mono text-xs text-slate-600 tabular-nums">
              Confidence: {Math.round(incident.ai_analysis.confidence * 100)}%
            </span>
          </div>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-xs text-amber-950 flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>{incident.ai_analysis.safeguard_note}</span>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Random Forest</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {incident.ai_analysis.random_forest_priority}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Decision Tree</div>
              <div className="font-bold text-slate-900 mt-0.5">
                {incident.ai_analysis.decision_tree_priority}
              </div>
            </div>
            <div className="border border-slate-200 rounded-lg p-2.5">
              <div className="text-slate-500">Missing Fields</div>
              <div className="font-bold text-slate-900 mt-0.5 tabular-nums">
                {incident.ai_analysis.missing_fields.length}
              </div>
            </div>
          </div>

          <div className="text-xs space-y-1">
            <div className="font-medium text-slate-700">Contributing Factors:</div>
            <ul className="list-disc pl-5 text-slate-600 space-y-0.5">
              {incident.ai_analysis.factors.map((f, idx) => (
                <li key={idx}>{f}</li>
              ))}
            </ul>
          </div>

          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label
                  htmlFor="human-urgency-override"
                  className="block font-medium text-slate-700 mb-1"
                >
                  Human Coordinator Urgency Override
                </label>
                <select
                  id="human-urgency-override"
                  disabled={!isCoordinator}
                  value={urgencyOverride}
                  onChange={(e) => setUrgencyOverride(e.target.value as '' | UrgencyPriority)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
                >
                  <option value="">
                    Keep AI Suggestion ({incident.ai_urgency_suggestion})
                  </option>
                  <option value="HIGH">Override to HIGH</option>
                  <option value="MEDIUM">Override to MEDIUM</option>
                  <option value="LOW">Override to LOW</option>
                </select>
              </div>
              <div>
                <label
                  htmlFor="verification-notes"
                  className="block font-medium text-slate-700 mb-1"
                >
                  Verification Note (Optional)
                </label>
                <input
                  id="verification-notes"
                  disabled={!isCoordinator}
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Caller callback confirmed / follow-up note"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
                />
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={!isCoordinator || busy}
                onClick={() => handleVerifyDecision('VERIFIED')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Verify Incident
              </button>
              <button
                type="button"
                disabled={!isCoordinator || busy}
                onClick={() => handleVerifyDecision('NEEDS_REVIEW')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-900 bg-amber-100 border border-amber-300 hover:bg-amber-200 rounded-lg disabled:opacity-50"
              >
                <HelpCircle className="w-4 h-4" />
                Needs Further Review
              </button>
              <button
                type="button"
                disabled={!isCoordinator || busy}
                onClick={() => handleVerifyDecision('REJECTED')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Reject as False Alert
              </button>
            </div>
          </div>
        </div>

        {/* Sample Ambulance & Hospital Coordination */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
              <Ambulance className="w-4 h-4 text-orange-600" />
              Sample Resource Coordination &amp; Timeline
            </h2>
            <span className="text-[11px] font-semibold text-slate-600 bg-slate-100 px-2 py-0.5 rounded">
              DEMO SIMULATION ONLY
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div>
              <label
                htmlFor="assign-ambulance"
                className="block font-medium text-slate-700 mb-1"
              >
                Assign Sample Ambulance (DEMO)
              </label>
              <select
                id="assign-ambulance"
                disabled={!isCoordinator}
                value={selectedAmbId}
                onChange={(e) => setSelectedAmbId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
              >
                <option value="">-- Select Available Sample Unit --</option>
                {availableAmbulances.map((amb) => (
                  <option key={amb.ambulance_id} value={amb.ambulance_id}>
                    {amb.ambulance_id} · {amb.location_name} ({amb.availability})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="select-hospital"
                className="block font-medium text-slate-700 mb-1"
              >
                Recommended Sample Hospital
              </label>
              <select
                id="select-hospital"
                disabled={!isCoordinator}
                value={selectedHospId}
                onChange={(e) => setSelectedHospId(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
              >
                <option value="">-- Select Recommended Sample Hospital --</option>
                {rankedHospitals.map((h) => (
                  <option key={h.hospital_id} value={h.hospital_id}>
                    {h.name} ({h.distance_km} km, ~{h.estimated_travel_min}m)
                  </option>
                ))}
              </select>
            </div>
          </div>

          {selectedHospInfo && selectedHospInfo.recommendation_reasons?.length > 0 && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-[11px] text-slate-700">
              <div className="font-semibold text-slate-900">
                Top Hospital Rationale — {selectedHospInfo.name}:
              </div>
              <div className="mt-0.5">{selectedHospInfo.recommendation_reasons.join(' · ')}</div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              disabled={!isCoordinator || busy || (!selectedAmbId && !selectedHospId)}
              onClick={handleAssignResources}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
            >
              <Building2 className="w-3.5 h-3.5" />
              Save Sample Assignment
            </button>
            <span className="text-[11px] text-slate-500">
              Does not trigger real dispatch or verify live hospital beds.
            </span>
          </div>

          {/* 6-Stage Response Timeline */}
          <div className="border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5 text-slate-600" />
                6-Stage Incident Timeline
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                Current: {incident.response_status.replace(/_/g, ' ')}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {TIMELINE_STEPS.map((step, idx) => {
                const completed = idx <= currentStageIndex;
                const matchedLog = incident.response_logs.find(
                  (l) => l.milestone === step.milestone,
                );
                const canClickStage =
                  isCoordinator ||
                  (isAmbulanceOrCoord &&
                    (step.status === 'AMBULANCE_EN_ROUTE' || step.status === 'ARRIVAL_RECORDED'));
                return (
                  <button
                    key={step.status}
                    type="button"
                    disabled={busy || !canClickStage}
                    onClick={() => handleStageUpdate(step.status)}
                    className={`text-left p-2.5 rounded-lg border text-xs transition-colors disabled:opacity-60 ${
                      completed
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <div className="font-semibold">
                      {idx + 1}. {step.milestone}
                    </div>
                    <div
                      className={`text-[10px] font-mono mt-0.5 tabular-nums ${
                        completed ? 'text-slate-300' : 'text-slate-500'
                      }`}
                    >
                      {matchedLog
                        ? new Date(matchedLog.created_at).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : canClickStage
                          ? 'Click to mark'
                          : 'Restricted'}
                    </div>
                  </button>
                );
              })}
            </div>

            {incident.response_logs.length > 0 && (
              <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg divide-y divide-slate-100 text-xs">
                {incident.response_logs.map((log) => (
                  <div key={log.id} className="px-3 py-2 flex items-start justify-between gap-2">
                    <div>
                      <span className="font-semibold text-slate-900">{log.milestone}: </span>
                      <span className="text-slate-600">{log.notes}</span>
                    </div>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0 tabular-nums">
                      {new Date(log.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
