import { Layers, ShieldAlert } from 'lucide-react';

export function AboutProjectPage() {
  return (
    <div className="space-y-6">
      <div className="bg-slate-900 text-white rounded-xl p-6 space-y-2">
        <div className="text-xs font-mono uppercase tracking-wider text-orange-400">
          Emergency Care That Saves Crash Victims
        </div>
        <h1 className="text-2xl font-bold">ResQLink AI</h1>
        <p className="text-sm text-slate-300">
          “Every Second Matters. Every Alert Counts.” — Multi-Source AI Accident Detection &amp;
          Emergency Response Coordination Platform.
        </p>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4 text-xs text-slate-700">
        <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
          <Layers className="w-4 h-4 text-slate-900" />
          System Architecture &amp; Safeguards
        </h2>
        <p className="leading-relaxed">
          ResQLink AI addresses post-crash response delays across Indian highways and urban roads
          by uniting three independent intake channels inside a single centralized SQLite incident
          pipeline: <strong>AI-assisted CCTV monitoring</strong>,{' '}
          <strong>simulated vehicle/mobile crash alerts</strong>, and{' '}
          <strong>public accident reporting</strong> (including multi-language Easy Public Help Mode
          for all literacy levels and age groups).
        </p>
        <ul className="list-disc pl-5 space-y-2">
          <li>
            <strong>Python / Django REST + SQLite + OpenCV + Scikit-learn Backend:</strong> Located
            in <code className="font-mono bg-slate-100 px-1 py-0.5 rounded">/django_backend/</code>{' '}
            with relational SQLite ORM models, token-based role authentication (
            <code className="font-mono">PUBLIC</code>, <code className="font-mono">COORDINATOR</code>,{' '}
            <code className="font-mono">AMBULANCE</code>, <code className="font-mono">ADMIN</code>),
            duplicate report detection, OpenCV MOG2 sample-video analysis, and Random Forest /
            Decision Tree urgency classification.
          </li>
          <li>
            <strong>Multi-Channel Coordination Pipeline:</strong> Every report is normalized into
            the unified <code className="font-mono">Incident</code> table with masked public contact
            numbers, duplicate similarity scoring, coordinator verification/override logs, sample
            ambulance status tracking, facility-based hospital recommendations, and in-app notifications.
          </li>
        </ul>

        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3.5 text-amber-950 flex items-start gap-2.5">
          <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            <strong>Hackathon Proof-of-Concept Safeguards:</strong> CCTV streams, connected vehicle
            crash alerts, ambulances, and hospital facility records are simulated demonstration inputs.
            AI urgency labels are non-clinical decision-support suggestions requiring human
            verification, and this platform does not trigger live government emergency dispatch or
            display live hospital bed capacity.
          </span>
        </div>
      </div>
    </div>
  );
}
