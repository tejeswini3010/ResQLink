import { useEffect, useState } from 'react';
import { AlertTriangle, Building2, Clock, Phone, Sparkles } from 'lucide-react';
import { LeafletMap } from './LeafletMap';
import { apiUrl } from '../utils/api';
import type { HospitalRecommendation, HospitalRecord, IncidentRecord } from '../types/resqlink';

interface HospitalInformationPageProps {
  hospitals: HospitalRecord[];
  incidents: IncidentRecord[];
  selectedIncidentId: string;
  onSelectIncident: (id: string) => void;
}

export function HospitalInformationPage({
  hospitals,
  incidents,
  selectedIncidentId,
  onSelectIncident,
}: HospitalInformationPageProps) {
  const [localIncidentId, setLocalIncidentId] = useState(
    selectedIncidentId || incidents[0]?.incident_id || '',
  );
  const activeInc =
    incidents.find((i) => i.incident_id === localIncidentId) || incidents[0] || null;

  const [rankedHospitals, setRankedHospitals] = useState<HospitalRecommendation[]>([]);
  const [loadingDistances, setLoadingDistances] = useState(false);

  useEffect(() => {
    if (!activeInc) {
      setRankedHospitals([]);
      return;
    }
    let cancelled = false;
    setLoadingDistances(true);
    fetch(apiUrl(`/api/incidents/${encodeURIComponent(activeInc.incident_id)}/hospitals`))
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error('Failed to load hospitals'))))
      .then((data: HospitalRecommendation[]) => {
        if (!cancelled) setRankedHospitals(data);
      })
      .catch(() => {
        if (!cancelled) {
          setRankedHospitals(
            hospitals.map((h) => ({
              ...h,
              distance_km: 0,
              estimated_travel_min: 0,
              recommendation_score: 0,
              recommendation_reasons: ['Directory record loaded (distance unavailable).'],
            })),
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingDistances(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeInc?.incident_id, hospitals]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Hospital Directory &amp; Facility-Based Recommendations
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Sample hospitals ranked dynamically by backend facility match, straight-line distance,
            and planning travel time estimate relative to the selected incident.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <label htmlFor="hosp-inc-ref" className="font-medium text-slate-700">
            Reference Incident:
          </label>
          <select
            id="hosp-inc-ref"
            value={activeInc?.incident_id || ''}
            onChange={(e) => {
              setLocalIncidentId(e.target.value);
              onSelectIncident(e.target.value);
            }}
            className="px-3 py-2 border border-slate-300 rounded-lg bg-white font-mono font-semibold"
          >
            {incidents.map((inc) => (
              <option key={inc.incident_id} value={inc.incident_id}>
                {inc.incident_id} · {inc.location}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Mandatory Safeguard Notice */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div>
          <div className="font-semibold">
            Sample Directory Notice — Not Live Bed or Emergency Room Availability
          </div>
          <p className="mt-0.5">
            Hospital facility tags, travel estimates, and recommendation reasons shown below are
            computed strictly from verified sample directory records and coordinates. This system
            does <strong>NOT</strong> invent or access live ICU beds, trauma team occupancy, or ED
            capacity.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-3">
          {loadingDistances && rankedHospitals.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-xl p-6 text-xs text-slate-500">
              Querying backend hospital directory...
            </div>
          ) : (
            rankedHospitals.map((h, idx) => (
              <div
                key={h.hospital_id}
                className="bg-white border border-slate-200 rounded-xl p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <Building2 className="w-4 h-4 text-slate-900" />
                      <h2 className="text-sm font-bold text-slate-900">{h.name}</h2>
                      {idx === 0 && activeInc && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold bg-emerald-700 text-white px-2 py-0.5 rounded">
                          <Sparkles className="w-3 h-3" />
                          Top Recommended Sample
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">{h.location}</p>
                  </div>
                  {activeInc && (
                    <div className="text-right shrink-0">
                      <div className="font-mono text-sm font-bold text-orange-600 tabular-nums">
                        {h.distance_km} km
                      </div>
                      <div className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-600">
                        <Clock className="w-3 h-3" />~{h.estimated_travel_min} min est.
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-700">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <Phone className="w-3.5 h-3.5 text-slate-500" />
                    {h.contact_number}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>Sample directory record (no live bed telemetry)</span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {h.available_facilities.map((fac) => (
                    <span
                      key={fac}
                      className="text-[11px] bg-slate-100 text-slate-700 border border-slate-200 px-2 py-0.5 rounded"
                    >
                      {fac}
                    </span>
                  ))}
                </div>

                {h.recommendation_reasons && h.recommendation_reasons.length > 0 && (
                  <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5 text-[11px] text-slate-700">
                    <div className="font-semibold text-slate-900 mb-1">
                      Recommendation Rationale (Score: {h.recommendation_score})
                    </div>
                    <ul className="list-disc pl-4 space-y-0.5">
                      {h.recommendation_reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-6">
          <LeafletMap
            center={activeInc ? [activeInc.latitude, activeInc.longitude] : undefined}
            incidents={activeInc ? [activeInc] : []}
            hospitals={hospitals}
            selectedIncidentId={activeInc?.incident_id || ''}
            heightClass="h-[520px]"
          />
        </div>
      </div>
    </div>
  );
}
