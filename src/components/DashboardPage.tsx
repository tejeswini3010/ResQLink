import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { Clock, Copy, RotateCcw } from 'lucide-react';
import type {
  AnalyticsSummary,
  IncidentRecord,
  IncidentSourceType,
  UrgencyPriority,
  UserRole,
  VerificationStatus,
} from '../types/resqlink';

interface DashboardPageProps {
  incidents: IncidentRecord[];
  analytics?: AnalyticsSummary;
  userRole: UserRole;
  onViewDetails: (incidentId: string) => void;
  onVerify: (id: string, decision: 'VERIFIED' | 'REJECTED' | 'NEEDS_REVIEW') => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function DashboardPage({
  incidents,
  analytics,
  userRole,
  onViewDetails,
  onVerify,
  onResetDemo,
}: DashboardPageProps) {
  const [sourceFilter, setSourceFilter] = useState<'ALL' | IncidentSourceType>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | VerificationStatus>('ALL');
  const [urgencyFilter, setUrgencyFilter] = useState<'ALL' | UrgencyPriority>('ALL');
  const [dateFilter, setDateFilter] = useState('');

  const sourceChartRef = useRef<HTMLCanvasElement | null>(null);
  const urgencyChartRef = useRef<HTMLCanvasElement | null>(null);
  const statusChartRef = useRef<HTMLCanvasElement | null>(null);

  const canVerify = userRole === 'COORDINATOR' || userRole === 'ADMIN';
  const canReset = userRole === 'ADMIN';

  const totalCount = analytics?.total_incidents ?? incidents.length;
  const pendingCount =
    (analytics?.by_verification.PENDING_VERIFICATION ??
      incidents.filter((i) => i.verification_status === 'PENDING_VERIFICATION').length) +
    (analytics?.by_verification.NEEDS_REVIEW ??
      incidents.filter((i) => i.verification_status === 'NEEDS_REVIEW').length);
  const verifiedCount =
    analytics?.by_verification.VERIFIED ??
    incidents.filter((i) => i.verification_status === 'VERIFIED').length;
  const rejectedCount =
    analytics?.by_verification.REJECTED ??
    incidents.filter((i) => i.verification_status === 'REJECTED').length;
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
    if (!sourceChartRef.current) return;
    const cctv = analytics?.by_source.CCTV_ALERT ?? incidents.filter((i) => i.source === 'CCTV_ALERT').length;
    const veh = analytics?.by_source.VEHICLE_ALERT ?? incidents.filter((i) => i.source === 'VEHICLE_ALERT').length;
    const pub = analytics?.by_source.PUBLIC_REPORT ?? incidents.filter((i) => i.source === 'PUBLIC_REPORT').length;

    const chart = new Chart(sourceChartRef.current, {
      type: 'bar',
      data: {
        labels: ['CCTV Alert', 'Vehicle Alert', 'Public Report'],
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
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
      },
    });
    return () => chart.destroy();
  }, [incidents, analytics]);

  useEffect(() => {
    if (!urgencyChartRef.current) return;
    const high =
      analytics?.by_urgency.HIGH ??
      incidents.filter((i) => (i.coordinator_urgency_override || i.ai_urgency_suggestion) === 'HIGH').length;
    const med =
      analytics?.by_urgency.MEDIUM ??
      incidents.filter((i) => (i.coordinator_urgency_override || i.ai_urgency_suggestion) === 'MEDIUM').length;
    const low =
      analytics?.by_urgency.LOW ??
      incidents.filter((i) => (i.coordinator_urgency_override || i.ai_urgency_suggestion) === 'LOW').length;

    const chart = new Chart(urgencyChartRef.current, {
      type: 'doughnut',
      data: {
        labels: ['HIGH', 'MEDIUM', 'LOW'],
        datasets: [
          {
            data: [high, med, low],
            backgroundColor: ['#DC2626', '#EA580C', '#64748B'],
            borderWidth: 2,
            borderColor: '#FFFFFF',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: 'bottom' } },
      },
    });
    return () => chart.destroy();
  }, [incidents, analytics]);

  useEffect(() => {
    if (!statusChartRef.current) return;
    const counts = analytics?.by_response;
    const data = [
      counts?.ALERT_RECEIVED ?? incidents.filter((i) => i.response_status === 'ALERT_RECEIVED').length,
      counts?.INCIDENT_REVIEWED ?? incidents.filter((i) => i.response_status === 'INCIDENT_REVIEWED').length,
      counts?.INCIDENT_VERIFIED ?? incidents.filter((i) => i.response_status === 'INCIDENT_VERIFIED').length,
      counts?.AMBULANCE_ASSIGNED ?? incidents.filter((i) => i.response_status === 'AMBULANCE_ASSIGNED').length,
      counts?.AMBULANCE_EN_ROUTE ?? incidents.filter((i) => i.response_status === 'AMBULANCE_EN_ROUTE').length,
      counts?.ARRIVAL_RECORDED ?? incidents.filter((i) => i.response_status === 'ARRIVAL_RECORDED').length,
    ];

    const chart = new Chart(statusChartRef.current, {
      type: 'bar',
      data: {
        labels: ['Alert', 'Reviewed', 'Verified', 'Assigned', 'En Route', 'Arrived'],
        datasets: [
          {
            label: 'Response Stage Count',
            data,
            backgroundColor: '#0284C7',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: { y: { beginAtZero: true, ticks: { stepSize: 1 } } },
      },
    });
    return () => chart.destroy();
  }, [incidents, analytics]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Centralized Incident Dashboard &amp; Database Analytics
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Live SQLite overview across CCTV alerts, simulated vehicle/mobile alerts, public
            reports, urgency breakdown, and response delays.
          </p>
        </div>
        {canReset && (
          <button
            type="button"
            onClick={onResetDemo}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo Data
          </button>
        )}
      </div>

      {/* 5 Primary Summary Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Total Incidents</div>
          <div className="font-mono text-2xl font-bold text-slate-900 tabular-nums mt-1">
            {totalCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4">
          <div className="text-xs text-slate-500">Pending / Review</div>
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
          <div className="text-xs text-slate-500">Rejected / Linked</div>
          <div className="font-mono text-2xl font-bold text-slate-600 tabular-nums mt-1">
            {rejectedCount}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 sm:col-span-1">
          <div className="text-xs text-slate-500">Active Dispatch Sim</div>
          <div className="font-mono text-2xl font-bold text-red-600 tabular-nums mt-1">
            {inProgressCount}
          </div>
        </div>
      </div>

      {/* Response Timing & Delay Analytics from Database Logs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
        <div className="bg-slate-900 text-white rounded-xl p-3.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Avg Verify Delay
          </div>
          <div className="font-mono text-lg font-bold tabular-nums mt-1">
            {analytics?.avg_verification_delay_min ?? 0} min
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-3.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Avg Dispatch Delay
          </div>
          <div className="font-mono text-lg font-bold tabular-nums mt-1">
            {analytics?.avg_assignment_delay_min ?? 0} min
          </div>
        </div>
        <div className="bg-slate-900 text-white rounded-xl p-3.5">
          <div className="text-slate-400 flex items-center gap-1">
            <Clock className="w-3.5 h-3.5" />
            Avg Arrival Time
          </div>
          <div className="font-mono text-lg font-bold tabular-nums mt-1">
            {analytics?.avg_arrival_delay_min ?? 0} min
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5">
          <div className="text-slate-500">Open &gt; 10 min Delay</div>
          <div className="font-mono text-lg font-bold text-red-600 tabular-nums mt-1">
            {analytics?.pending_over_10m ?? 0}
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-xl p-3.5 col-span-2 sm:col-span-1">
          <div className="text-slate-500 flex items-center gap-1">
            <Copy className="w-3.5 h-3.5" />
            Duplicates Linked
          </div>
          <div className="font-mono text-lg font-bold text-slate-900 tabular-nums mt-1">
            {analytics?.duplicates_linked ?? 0}
          </div>
        </div>
      </div>

      {/* 3 Analytics Charts (Source, Urgency, Response Pipeline) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Incidents by Source</h2>
          <p className="text-[11px] text-slate-500">CCTV, simulated vehicle telemetry, and public web reports.</p>
          <div className="h-48">
            <canvas ref={sourceChartRef} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Urgency Distribution</h2>
          <p className="text-[11px] text-slate-500">Effective urgency across HIGH, MEDIUM, and LOW classes.</p>
          <div className="h-48">
            <canvas ref={urgencyChartRef} />
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-2">
          <h2 className="text-sm font-semibold text-slate-900">Response Status Pipeline</h2>
          <p className="text-[11px] text-slate-500">Distribution across the 6 coordination milestones.</p>
          <div className="h-48">
            <canvas ref={statusChartRef} />
          </div>
        </div>
      </div>

      {/* Incident Queue Table */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Unified SQLite Incident Queue ({filtered.length} shown)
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
              <option value="NEEDS_REVIEW">Needs Further Review</option>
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
                  const effUrgency = inc.coordinator_urgency_override || inc.ai_urgency_suggestion;
                  const dupMatchCount = inc.possible_duplicates?.length || 0;
                  return (
                    <tr key={inc.incident_id} className="hover:bg-slate-50">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-900 whitespace-nowrap">
                        <div>{inc.incident_id}</div>
                        {inc.duplicate_of_id && (
                          <div className="text-[10px] text-slate-500">
                            Dup of {inc.duplicate_of_id}
                          </div>
                        )}
                        {!inc.duplicate_of_id && dupMatchCount > 0 && (
                          <div className="text-[10px] text-amber-700 font-sans">
                            {dupMatchCount} possible dup
                          </div>
                        )}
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
                                : inc.verification_status === 'NEEDS_REVIEW'
                                  ? 'text-amber-700'
                                  : 'text-orange-700'
                          }
                        >
                          {inc.verification_status.replace(/_/g, ' ')}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {inc.response_status.replace(/_/g, ' ')}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap space-x-2">
                        {canVerify &&
                          (inc.verification_status === 'PENDING_VERIFICATION' ||
                            inc.verification_status === 'NEEDS_REVIEW') && (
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
    </div>
  );
}
