import { useState } from 'react';
import { Ambulance, AlertCircle, CheckCircle2 } from 'lucide-react';
import type {
  AmbulanceAvailability,
  AmbulanceRecord,
  IncidentRecord,
  ResponseStatus,
  UserRole,
} from '../types/resqlink';

interface AmbulanceCoordinationPageProps {
  ambulances: AmbulanceRecord[];
  incidents: IncidentRecord[];
  userRole: UserRole;
  onAssignAmbulance: (
    incidentId: string,
    payload: { ambulance_id: string; response_status?: ResponseStatus },
  ) => Promise<void>;
  onUpdateAmbulanceStatus: (
    ambulanceId: string,
    availability: AmbulanceAvailability,
  ) => Promise<void>;
}

export function AmbulanceCoordinationPage({
  ambulances,
  incidents,
  userRole,
  onAssignAmbulance,
  onUpdateAmbulanceStatus,
}: AmbulanceCoordinationPageProps) {
  const verifiedIncidents = incidents.filter((i) => i.verification_status === 'VERIFIED');
  const availableUnits = ambulances.filter((a) => a.availability === 'Available');

  const [selectedIncidentId, setSelectedIncidentId] = useState(
    verifiedIncidents[0]?.incident_id || '',
  );
  const [selectedAmbulanceId, setSelectedAmbulanceId] = useState(
    availableUnits[0]?.ambulance_id || '',
  );
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');

  const canAssign = userRole === 'COORDINATOR' || userRole === 'ADMIN';
  const canUpdateFleet = userRole === 'AMBULANCE' || userRole === 'COORDINATOR' || userRole === 'ADMIN';

  const handleAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canAssign || !selectedIncidentId || !selectedAmbulanceId) return;
    setBusy(true);
    setNotice('');
    try {
      await onAssignAmbulance(selectedIncidentId, { ambulance_id: selectedAmbulanceId });
      setNotice(
        `Sample unit ${selectedAmbulanceId} assigned to ${selectedIncidentId} (Demo simulation only).`,
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Smart Ambulance Coordination (Sample Fleet)
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Manage simulated DEMO ambulance availability, assign units to verified incidents, and
          update field response milestones.
        </p>
      </div>

      <div className="bg-slate-900 text-white rounded-xl p-4 text-xs flex items-start gap-3">
        <AlertCircle className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
        <span>
          <strong>Simulation Notice:</strong> All units listed here are clearly labelled{' '}
          <code className="font-mono text-orange-300">DEMO</code> sample records. Assigning an
          ambulance updates the centralized incident database only and does{' '}
          <strong>not</strong> dispatch real emergency services.
        </span>
      </div>

      {/* Assignment Form (Coordinator / Admin) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2">
            <Ambulance className="w-4 h-4 text-orange-600" />
            Assign Available Sample Ambulance to Verified Incident
          </h2>
          {!canAssign && (
            <span className="text-[11px] font-mono text-amber-800 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded">
              Coordinator/Admin required for assignment
            </span>
          )}
        </div>

        {notice && (
          <div className="bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{notice}</span>
          </div>
        )}

        <form onSubmit={handleAssign} className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end text-xs">
          <div>
            <label htmlFor="coord-incident" className="block font-medium text-slate-700 mb-1">
              Verified Incident
            </label>
            <select
              id="coord-incident"
              disabled={!canAssign}
              value={selectedIncidentId}
              onChange={(e) => setSelectedIncidentId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
            >
              {verifiedIncidents.length === 0 ? (
                <option value="">No verified incidents yet</option>
              ) : (
                verifiedIncidents.map((inc) => (
                  <option key={inc.incident_id} value={inc.incident_id}>
                    {inc.incident_id} · {inc.location}
                  </option>
                ))
              )}
            </select>
          </div>

          <div>
            <label htmlFor="coord-amb" className="block font-medium text-slate-700 mb-1">
              Available Sample Ambulance
            </label>
            <select
              id="coord-amb"
              disabled={!canAssign}
              value={selectedAmbulanceId}
              onChange={(e) => setSelectedAmbulanceId(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white disabled:opacity-50"
            >
              {availableUnits.length === 0 ? (
                <option value="">No units currently Available</option>
              ) : (
                availableUnits.map((amb) => (
                  <option key={amb.ambulance_id} value={amb.ambulance_id}>
                    {amb.ambulance_id} · {amb.operator_name} ({amb.location_name})
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="submit"
            disabled={!canAssign || busy || !selectedIncidentId || !selectedAmbulanceId}
            className="px-4 py-2 text-xs font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg disabled:opacity-50"
          >
            Assign Sample Ambulance
          </button>
        </form>
      </div>

      {/* Fleet Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-900 text-white">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Ambulance ID</th>
                <th className="py-2.5 px-4 font-semibold">Operator</th>
                <th className="py-2.5 px-4 font-semibold">Base / Current Location</th>
                <th className="py-2.5 px-4 font-semibold">Availability</th>
                <th className="py-2.5 px-4 font-semibold">Assigned Incident</th>
                <th className="py-2.5 px-4 font-semibold">Response Status</th>
                <th className="py-2.5 px-4 font-semibold text-right">Update Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {ambulances.map((amb) => (
                <tr key={amb.ambulance_id} className="hover:bg-slate-50">
                  <td className="py-3 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {amb.ambulance_id}{' '}
                    <span className="text-[10px] font-sans text-slate-500 ml-1">(DEMO)</span>
                  </td>
                  <td className="py-3 px-4 text-slate-800">{amb.operator_name}</td>
                  <td className="py-3 px-4 text-slate-600">
                    <div>{amb.location_name}</div>
                    <div className="font-mono text-[11px] text-slate-400 tabular-nums">
                      {amb.latitude.toFixed(4)}, {amb.longitude.toFixed(4)}
                    </div>
                  </td>
                  <td className="py-3 px-4 font-semibold whitespace-nowrap">
                    <span
                      className={
                        amb.availability === 'Available'
                          ? 'text-emerald-700'
                          : amb.availability === 'En route'
                            ? 'text-orange-600'
                            : 'text-sky-700'
                      }
                    >
                      {amb.availability}
                    </span>
                  </td>
                  <td className="py-3 px-4 font-mono text-slate-700 whitespace-nowrap">
                    {amb.assigned_incident_id || '—'}
                  </td>
                  <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                    {amb.response_status}
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <select
                      aria-label={`Status for ${amb.ambulance_id}`}
                      value={amb.availability}
                      disabled={!canUpdateFleet || busy}
                      onChange={async (e) => {
                        const val = e.target.value as AmbulanceAvailability;
                        setBusy(true);
                        try {
                          await onUpdateAmbulanceStatus(amb.ambulance_id, val);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs disabled:opacity-50"
                    >
                      <option value="Available">Available</option>
                      <option value="Assigned">Assigned</option>
                      <option value="En route">En route</option>
                      <option value="Arrived">Arrived</option>
                    </select>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
