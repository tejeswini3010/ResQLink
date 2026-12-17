import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { RotateCcw } from 'lucide-react';
import type {
  IncidentRecord,
  IncidentSourceType,
  UrgencyPriority,
  VerificationStatus,
} from '../types/resqlink';

interface DashboardPageProps {
  incidents: IncidentRecord[];
  onViewDetails: (incidentId: string) => void;
  onVerify: (id: string, decision: 'VERIFIED' | 'REJECTED') => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function DashboardPage({
  incidents,
  onViewDetails,
  onVerify,
  onResetDemo,
}: DashboardPageProps) {
  const [sourceFilter, setSourceFilter] = useState<'ALL' | IncidentSourceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | UrgencyPriority>('ALL');
  const [dateFilter, setDateFilter] = useState('');
  const chartRef = useRef<HTMLCanvasElement | null>(null);

  const totalCount = incidents.length;
  const pendingCount = incidents.filter(
    (i) => i.verification_status === 'PENDING_VERIFICATION',
  ).length;
  const verifiedCount = incidents.filter((i) => i.verification_status === 'VERIFIED').length;
  const rejectedCount = incidents.filter((i) => i.verification_status === 'REJECTED').length;
  const inProgressCount = incidents.filter(
    (i) =>
      i.verification_status === 'VERIFIED' &&
      (i.response_status === 'AMBULANCE_ASSIGNED' || i.response_status === 'AMBULANCE_EN_ROUTE'),
  ).length;

  const filtered = incidents.filter((inc) => {
    if (sourceFilter !== 'ALL' && inc.source !== sourceFilter) return false;
    if (statusFilter !== 'ALL' && inc.verification_status !== statusFilter) return false;
    const effUrgency = inc.coordinator_urgency_override || inc.ai_urgency_suggestion;
    if (urgencyFilter !== 'ALL' && effUrgency !== urgencyFilter) return false;
    if (dateFilter && !inc.timestamp.startsWith(dateFilter)) return false;
    return true;
  });

  useEffect(() => {
    if (!chartRef.current) return;
    const cctv = incidents.filter((i) => i.source === 'CCTV_ALERT').length;
    const veh = incidents.filter((i) => i.source === 'VEHICLE_ALERT').length;
    const pub = incidents.filter((i) => i.source === 'PUBLIC_REPORT').length;

    const chart = new Chart(chartRef.current, {
      type: 'bar',
      data: {
        labels: ['CCTV_ALERT', 'VEHICLE_ALERT', 'PUBLIC_REPORT'],
        datasets: [
          {
            label: 'Incidents by Source',
            data: [cctv, veh, pub],
            backgroundColor: ['#0F172A', '#EA580C', '#DC2626'],
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          y: { beginAtZero: true, ticks: { stepSize: 1 } },
        },
      },
    });
    return () => chart.destroy();
  }, [incidents]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Centralized Incident Management Dashboard
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Unified coordinator view across CCTV alerts, simulated vehicle/mobile alerts, and public
            reports (Demo dataset).
          </p>
        </div>
        <button
          type="button"
          onClick={onResetDemo}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset Demo Data
        </button>
      </div>

      {/* 5 Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Incidents</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending Verification</div>
          <div className="font-mono text-2xl font-bold text-orange-600 tabular-nums mt-1">
            {pendingCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Verified Incidents</div>
          <div className="font-mono text-2xl font-bold text-emerald-700 tabular-nums mt-1">
            {verifiedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Rejected Alerts</div>
          <div className="font-mono text-2xl font-bold text-slate-600 tabular-nums mt-1">
            {rejectedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">Response in Progress</div>
          <div className="font-mono text-2xl font-bold text-red-600 tabular-nums mt-1">
            {inProgressCount}
          </div>
        </div>
      </div>

      {/* Filters + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Incident Queue Filters ({filtered.length} shown)
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs w-full sm:w-auto">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value as 'ALL' | IncidentSourceType)}
                aria-label="Filter by source"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Sources</option>
                <option value="CCTV_ALERT">CCTV_ALERT</option>
                <option value="VEHICLE_ALERT">VEHICLE_ALERT</option>
                <option value="PUBLIC_REPORT">PUBLIC_REPORT</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as 'ALL' | VerificationStatus)}
                aria-label="Filter by verification status"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="PENDING_VERIFICATION">Pending Verification</option>
                <option value="VERIFIED">Verified</option>
                <option value="REJECTED">Rejected</option>
              </select>

              <select
                value={urgencyFilter}
                onChange={(e) => setUrgencyFilter(e.target.value as 'ALL' | UrgencyPriority)}
                aria-label="Filter by urgency"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              >
                <option value="ALL">All Urgencies</option>
                <option value="HIGH">HIGH</option>
                <option value="MEDIUM">MEDIUM</option>
                <option value="LOW">LOW</option>
              </select>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by date"
                className="px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white"
              />
            </div>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-900 text-white">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Incident ID</th>
                  <th className="py-2.5 px-3 font-semibold">Source</th>
                  <th className="py-2.5 px-3 font-semibold">Location</th>
                  <th className="py-2.5 px-3 font-semibold">Timestamp</th>
                  <th className="py-2.5 px-3 font-semibold">AI Urgency</th>
                  <th className="py-2.5 px-3 font-semibold">Verification</th>
                  <th className="py-2.5 px-3 font-semibold">Response Status</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {filtered.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-slate-500">
                      No incidents match the selected filters.
                    </td>
                  </tr>
                ) : (
                  filtered.map((inc) => {
                    const effUrgency =
                      inc.coordinator_urgency_override || inc.ai_urgency_suggestion;
                    return (
                      <tr key={inc.incident_id} className="hover:bg-slate-50">
                        <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                          {inc.incident_id}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-700 whitespace-nowrap">
                          {inc.source}
                        </td>
                        <td className="py-2.5 px-3 text-slate-800 max-w-[200px] truncate">
                          {inc.location}
                        </td>
                        <td className="py-2.5 px-3 font-mono text-slate-600 tabular-nums whitespace-nowrap">
                          {new Date(inc.timestamp).toLocaleTimeString([], {
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-2.5 px-3 font-semibold whitespace-nowrap">
                          <span
                            className={
                              effUrgency === 'HIGH'
                                ? 'text-red-600'
                                : effUrgency === 'MEDIUM'
                                  ? 'text-orange-600'
                                  : 'text-slate-700'
                            }
                          >
                            {effUrgency}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 font-medium whitespace-nowrap">
                          <span
                            className={
                              inc.verification_status === 'VERIFIED'
                                ? 'text-emerald-700'
                                : inc.verification_status === 'REJECTED'
                                  ? 'text-slate-500'
                                  : 'text-orange-700'
                            }
                          >
                            {inc.verification_status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                          {inc.response_status.replace(/_/g, ' ')}
                        </td>
                        <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                          {inc.verification_status === 'PENDING_VERIFICATION' && (
                            <>
                              <button
                                type="button"
                                onClick={() => onVerify(inc.incident_id, 'VERIFIED')}
                                className="text-emerald-700 font-semibold hover:underline"
                              >
                                Verify
                              </button>
                              <button
                                type="button"
                                onClick={() => onVerify(inc.incident_id, 'REJECTED')}
                                className="text-slate-500 hover:underline"
                              >
                                Reject
                              </button>
                            </>
                          )}
                          <button
                            type="button"
                            onClick={() => onViewDetails(inc.incident_id)}
                            className="px-2.5 py-1 bg-slate-900 text-white rounded hover:bg-slate-800 font-medium"
                          >
                            View Details
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Multi-Source Activation Breakdown (Chart.js)
          </h2>
          <p className="text-xs text-slate-600">
            Live distribution across CCTV alerts, simulated vehicle alerts, and public web reports.
          </p>
          <div className="h-56">
            <canvas ref={chartRef} />
          </div>
        </div>
      </div>
    </div>
  );
}
