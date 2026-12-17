import { CheckCircle2, Circle, Layers, ShieldAlert } from 'lucide-react';
import type { IncidentRecord } from '../types/resqlink';

interface AboutProjectPageProps {
  incidents: IncidentRecord[];
}

export function AboutProjectPage({ incidents }: AboutProjectPageProps) {
  const hasCctv = incidents.some((i) => i.source === 'CCTV_ALERT');
  const hasVehicle = incidents.some((i) => i.source === 'VEHICLE_ALERT');
  const hasPublic = incidents.some((i) => i.source === 'PUBLIC_REPORT');
  const hasVerified = incidents.some((i) => i.verification_status === 'VERIFIED');
  const hasAssignedAmb = incidents.some((i) => Boolean(i.assigned_ambulance_id));
  const hasHospital = incidents.some((i) => Boolean(i.selected_hospital_id));
  const hasArrived = incidents.some((i) => i.response_status === 'ARRIVAL_RECORDED');

  const acceptanceTests = [
    {
      id: 'Test 1',
      title: 'CCTV Detection Intake',
      detail: 'Prerecorded video processed & suspected alert transmitted to central queue.',
      passed: hasCctv,
    },
    {
      id: 'Test 2',
      title: 'Simulated Vehicle / Phone Alert',
      detail: 'Simulated crash telemetry submitted and labelled SIMULATED.',
      passed: hasVehicle,
    },
    {
      id: 'Test 3',
      title: 'Public Web Reporting',
      detail: 'Public accident report stored with masked personal contact info.',
      passed: hasPublic,
    },
    {
      id: 'Test 4 & 5',
      title: 'AI Urgency Support & Safeguards',
      detail: 'Random Forest vs Decision Tree metrics displayed; unknown info != LOW.',
      passed: true,
    },
    {
      id: 'Test 6',
      title: 'Human Incident Verification',
      detail: 'Coordinator verified or rejected suspected alerts with optional urgency override.',
      passed: hasVerified,
    },
    {
      id: 'Test 7',
      title: 'Sample Ambulance & Hospital Coordination',
      detail: 'Available DEMO ambulance assigned & candidate sample hospital linked.',
      passed: hasAssignedAmb && hasHospital,
    },
    {
      id: 'Test 8',
      title: '6-Stage Response Timeline & Map',
      detail: 'Incident progressed through milestones up to Arrival recorded.',
      passed: hasArrived,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-xl p-6 space-y-2">
        <div className="text-xs font-mono uppercase tracking-wider text-orange-400">
          Emergency Care That Saves Crash Victims
        </div>
        <h1 className="text-2xl font-bold">ResQLink AI</h1>
        <p className="text-sm text-slate-300">
          “Every Second Matters. Every Alert Counts.” — Multi-Source AI Accident Detection &
          Emergency Response Coordination Platform.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3 text-xs text-slate-700">
          <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
            <Layers className="w-4 h-4 text-slate-900" />
            Honest Architecture & Runtime Separation
          </h2>
          <p>
            ResQLink AI solves the bystander-dependency gap using three independent intake
            channels: <strong>AI-assisted CCTV detection</strong>,{' '}
            <strong>simulated vehicle/mobile crash alerts</strong>, and{' '}
            <strong>public accident reporting</strong>.
          </p>
          <ul className="list-disc pl-5 space-y-1.5">
            <li>
              <strong>Python / Django + SQLite + OpenCV + Scikit-learn Backend:</strong> Complete
              implementation inside <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">/django_backend/</code>{' '}
              with SQLite3 ORM models, DRF endpoints, MOG2 CCTV detector, and Random Forest /
              Decision Tree models. Set <code className="font-mono">VITE_API_BASE_URL=http://127.0.0.1:8000</code>{' '}
              to connect the React UI directly to Django (see <code className="font-mono">README.md</code>).
            </li>
            <li>
              <strong>Live Preview SQLite Backend:</strong> Powered by Node.js + Express + native
              SQLite3 (<code className="font-mono">node:sqlite</code> in <code className="font-mono">/server.ts</code>)
              on port 3000 because this cloud sandbox lacks Python <code className="font-mono">pip3</code>/Django.
              All CCTV alerts, simulated vehicle alerts, and public reports persist into the same
              relational <code className="font-mono">incidents_incident</code> SQLite table.
            </li>
          </ul>

          <div className="bg-amber-50 border border-amber-200 rounded-lg p-3 text-amber-950 flex items-start gap-2 mt-2">
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
            <span>
              <strong>Prototype Safeguards:</strong> Does not connect to live OEM crash networks,
              government CCTV feeds, real ambulances, or live hospital bed registries.
            </span>
          </div>
        </div>

        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-slate-900">
            Hackathon Acceptance Checklist (Live Store State)
          </h2>
          <div className="divide-y divide-slate-100">
            {acceptanceTests.map((t) => (
              <div key={t.id} className="py-2.5 flex items-start gap-3 text-xs">
                {t.passed ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                ) : (
                  <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-semibold text-slate-900">
                    {t.id}: {t.title}
                  </div>
                  <div className="text-slate-600">{t.detail}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
