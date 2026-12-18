import { Clock, MapPin } from 'lucide-react';
import { LeafletMap } from './LeafletMap';
import type {
  AmbulanceRecord,
  CCTVCameraRecord,
  HospitalRecord,
  IncidentRecord,
  ResponseStatus,
  UserRole,
} from '../types/resqlink';

interface IncidentMapPageProps {
  incidents: IncidentRecord[];
  ambulances: AmbulanceRecord[];
  hospitals: HospitalRecord[];
  cameras: CCTVCameraRecord[];
  selectedIncidentId: string;
  regionCenter?: [number, number];
  userRole: UserRole;
  onSelectIncident: (id: string) => void;
  onUpdateStatus: (
    incidentId: string,
    payload: { response_status: ResponseStatus },
  ) => Promise<void>;
}

const STAGES: Array<{ status: ResponseStatus; label: string }> = [
  { status: 'ALERT_RECEIVED', label: 'Alert received' },
  { status: 'INCIDENT_REVIEWED', label: 'Incident reviewed' },
  { status: 'INCIDENT_VERIFIED', label: 'Incident verified' },
  { status: 'AMBULANCE_ASSIGNED', label: 'Ambulance assigned' },
  { status: 'AMBULANCE_EN_ROUTE', label: 'Ambulance en route' },
  { status: 'ARRIVAL_RECORDED', label: 'Arrival recorded' },
];

export function IncidentMapPage({
  incidents,
  ambulances,
  hospitals,
  cameras,
  selectedIncidentId,
  regionCenter,
  userRole,
  onSelectIncident,
  onUpdateStatus,
}: IncidentMapPageProps) {
  const selected =
    incidents.find((i) => i.incident_id === selectedIncidentId) || incidents[0] || null;
  const activeStageIdx = selected
    ? STAGES.findIndex((s) => s.status === selected.response_status)
    : -1;

  const isCoordinator = userRole === 'COORDINATOR' || userRole === 'ADMIN';
  const isAmbulance = userRole === 'AMBULANCE';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Interactive Incident Map &amp; Response Timeline
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Leaflet + OpenStreetMap spatial overview showing suspected incidents, verified incidents,
          sample ambulances, sample hospitals, and registered CCTV cameras.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <LeafletMap
            center={regionCenter}
            incidents={incidents}
            ambulances={ambulances}
            hospitals={hospitals}
            cameras={cameras}
            selectedIncidentId={selected?.incident_id || ''}
            onSelectIncident={onSelectIncident}
            heightClass="h-[540px]"
          />
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <MapPin className="w-4 h-4 text-red-600" />
              Incident Timeline
            </h2>
            <select
              aria-label="Select incident for timeline"
              value={selected?.incident_id || ''}
              onChange={(e) => onSelectIncident(e.target.value)}
              className="px-2.5 py-1.5 text-xs font-mono border border-slate-300 rounded-lg bg-white"
            >
              {incidents.map((inc) => (
                <option key={inc.incident_id} value={inc.incident_id}>
                  {inc.incident_id}
                </option>
              ))}
            </select>
          </div>

          {selected ? (
            <>
              <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs space-y-1">
                <div className="font-semibold text-slate-900">{selected.location}</div>
                <div className="font-mono text-slate-500">
                  {selected.source} · {selected.verification_status}
                </div>
                <div className="text-slate-600">{selected.description}</div>
              </div>

              <div className="space-y-2">
                <div className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-500" />
                  6-Stage Response Progress
                </div>

                <div className="space-y-2">
                  {STAGES.map((st, idx) => {
                    const done = idx <= activeStageIdx;
                    const log = selected.response_logs.find((l) => l.milestone === st.label);
                    const allowed =
                      isCoordinator ||
                      (isAmbulance &&
                        (st.status === 'AMBULANCE_EN_ROUTE' || st.status === 'ARRIVAL_RECORDED'));
                    return (
                      <button
                        key={st.status}
                        type="button"
                        disabled={!allowed}
                        onClick={() =>
                          onUpdateStatus(selected.incident_id, { response_status: st.status })
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border text-xs flex items-center justify-between disabled:opacity-60 ${
                          done
                            ? 'bg-slate-900 text-white border-slate-900'
                            : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className="font-medium">
                          {idx + 1}. {st.label}
                        </span>
                        <span
                          className={`font-mono text-[11px] tabular-nums ${
                            done ? 'text-slate-300' : 'text-slate-400'
                          }`}
                        >
                          {log
                            ? new Date(log.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })
                            : allowed
                              ? 'Pending'
                              : 'View only'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          ) : (
            <p className="text-xs text-slate-500">Select an incident marker on the map.</p>
          )}
        </div>
      </div>
    </div>
  );
}
