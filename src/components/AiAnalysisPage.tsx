import { useEffect, useRef, useState } from 'react';
import Chart from 'chart.js/auto';
import { AlertTriangle, BrainCircuit, Play } from 'lucide-react';
import { apiUrl } from '../utils/api';
import type {
  AIUrgencyResult,
  IncidentSourceType,
  ModelMetricSummary,
} from '../types/resqlink';

interface AiAnalysisPageProps {
  metrics: ModelMetricSummary[];
}

export function AiAnalysisPage({ metrics }: AiAnalysisPageProps) {
  const chartRef = useRef<HTMLCanvasElement | null>(null);

  const [source, setSource] = useState<IncidentSourceType>('CCTV_ALERT');
  const [eventType, setEventType] = useState('Visual Stoppage Flag');
  const [impactIndicator, setImpactIndicator] = useState('UNKNOWN');
  const [vehiclesInvolved, setVehiclesInvolved] = useState<string>('');
  const [roadType, setRoadType] = useState<'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD'>(
    'INTERSECTION',
  );
  const [prediction, setPrediction] = useState<AIUrgencyResult | null>(null);
  const [predictError, setPredictError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!chartRef.current || metrics.length === 0) return;
    const chart = new Chart(chartRef.current, {
      type: 'bar',
      data: {
        labels: metrics.map((m) => m.algorithm),
        datasets: [
          {
            label: 'Accuracy',
            data: metrics.map((m) => Math.round(m.accuracy * 100)),
            backgroundColor: '#0F172A',
            borderRadius: 6,
          },
          {
            label: 'Macro Precision',
            data: metrics.map((m) => Math.round(m.precision * 100)),
            backgroundColor: '#EA580C',
            borderRadius: 6,
          },
          {
            label: 'Macro Recall',
            data: metrics.map((m) => Math.round(m.recall * 100)),
            backgroundColor: '#DC2626',
            borderRadius: 6,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: { beginAtZero: true, max: 100 },
        },
      },
    });
    return () => chart.destroy();
  }, [metrics]);

  const handlePredict = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setPredictError(null);
    try {
      const res = await fetch(apiUrl('/api/ai/predict'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source,
          event_type: eventType,
          impact_indicator: impactIndicator,
          vehicles_involved: vehiclesInvolved === '' ? null : Number(vehiclesInvolved),
          road_type: roadType,
          additional_info: '',
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as AIUrgencyResult;
        setPrediction(data);
      } else {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setPredictError(err.error || 'Invalid input for urgency classification.');
      }
    } catch {
      setPredictError('Network error while calling AI prediction endpoint.');
    } finally {
      setLoading(false);
    }
  };

  const sampleSummary = metrics[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            AI Urgency Classification &amp; Model Evaluation
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Comparison of Random Forest Classifier vs Decision Tree Classifier on the 24-row labelled
            sample dataset (<code className="font-mono">sample_urgency_dataset.csv</code>).
          </p>
        </div>
        <span className="text-xs font-mono font-semibold bg-amber-100 text-amber-900 border border-amber-300 px-3 py-1 rounded-lg">
          PRELIMINARY EVALUATION (n={sampleSummary?.dataset_size ?? 24}, holdout n={sampleSummary?.test_size ?? 12})
        </span>
      </div>

      {/* Explicit Medical Safeguard Banner */}
      <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-xs text-amber-950 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <div className="font-semibold">
            Preliminary Small-Dataset Metrics &amp; Non-Clinical Safeguard
          </div>
          <p>
            {sampleSummary?.evaluation_note ||
              'Preliminary benchmark evaluated on a small 24-row sample dataset (12-row stratified holdout). Not a clinically validated triage model.'}{' '}
            AI urgency outputs (HIGH, MEDIUM, LOW) are operational prioritization aids only—unknown
            or missing fields are never downgraded to LOW urgency, and human coordinator verification
            is mandatory.
          </p>
        </div>
      </div>

      {/* Metrics + Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {metrics.map((m) => (
            <div
              key={m.algorithm}
              className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900">{m.algorithm}</h2>
                <span className="text-[10px] font-mono bg-amber-50 text-amber-900 border border-amber-200 px-2 py-0.5 rounded">
                  Preliminary (n={m.test_size ?? 12})
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-slate-500">Accuracy</div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {Math.round(m.accuracy * 100)}%
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-slate-500">Macro F1</div>
                  <div className="font-mono text-lg font-bold text-slate-900 tabular-nums">
                    {Math.round(m.f1_score * 100)}%
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-slate-500">Precision</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {Math.round(m.precision * 100)}%
                  </div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                  <div className="text-slate-500">Recall</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {Math.round(m.recall * 100)}%
                  </div>
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold text-slate-700 mb-1.5">
                  Confusion Matrix (Rows: Actual · Cols: Predicted)
                </div>
                <table className="w-full text-[11px] font-mono border border-slate-200 text-center">
                  <thead className="bg-slate-100 text-slate-700">
                    <tr>
                      <th className="py-1 px-1.5 border border-slate-200">Act \ Pred</th>
                      <th className="py-1 px-1.5 border border-slate-200">HIGH</th>
                      <th className="py-1 px-1.5 border border-slate-200">MED</th>
                      <th className="py-1 px-1.5 border border-slate-200">LOW</th>
                    </tr>
                  </thead>
                  <tbody>
                    {['HIGH', 'MED', 'LOW'].map((lbl, rIdx) => (
                      <tr key={lbl}>
                        <td className="py-1 px-1.5 font-semibold bg-slate-50 border border-slate-200">
                          {lbl}
                        </td>
                        {m.confusion_matrix[rIdx].map((val, cIdx) => (
                          <td
                            key={cIdx}
                            className={`py-1 px-1.5 border border-slate-200 tabular-nums ${
                              rIdx === cIdx && val > 0 ? 'font-bold text-emerald-700 bg-emerald-50/50' : ''
                            }`}
                          >
                            {val}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          ))}
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900">
            Preliminary Model Benchmark Comparison
          </h2>
          <p className="text-xs text-slate-600">
            Evaluated on small holdout rows (<code className="font-mono">HIGH</code>,{' '}
            <code className="font-mono">MEDIUM</code>, <code className="font-mono">LOW</code>).
            Neither model represents clinical diagnostic accuracy.
          </p>
          <div className="h-64">
            <canvas ref={chartRef} />
          </div>
        </div>
      </div>

      {/* Interactive Live Predictor */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BrainCircuit className="w-4 h-4 text-slate-900" />
          <h2 className="text-sm font-semibold text-slate-900">
            Interactive Urgency Feature Sandbox
          </h2>
        </div>

        {predictError && (
          <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg text-xs">
            {predictError}
          </div>
        )}

        <form onSubmit={handlePredict} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs items-end">
          <div>
            <label htmlFor="ai-source" className="block font-medium text-slate-700 mb-1">
              Source Channel
            </label>
            <select
              id="ai-source"
              value={source}
              onChange={(e) => setSource(e.target.value as IncidentSourceType)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="CCTV_ALERT">CCTV_ALERT</option>
              <option value="VEHICLE_ALERT">VEHICLE_ALERT</option>
              <option value="PUBLIC_REPORT">PUBLIC_REPORT</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-event" className="block font-medium text-slate-700 mb-1">
              Event Type
            </label>
            <select
              id="ai-event"
              value={eventType}
              onChange={(e) => setEventType(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="Visual Stoppage Flag">Visual Stoppage Flag</option>
              <option value="Vehicle Crash Telemetry">Vehicle Crash Telemetry</option>
              <option value="Road Collision">Road Collision</option>
              <option value="Pedestrian Impact">Pedestrian Impact</option>
              <option value="Minor Fender Bender">Minor Fender Bender</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-impact" className="block font-medium text-slate-700 mb-1">
              Impact / Injury Indicator
            </label>
            <select
              id="ai-impact"
              value={impactIndicator}
              onChange={(e) => setImpactIndicator(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="UNKNOWN">UNKNOWN (Missing Info)</option>
              <option value="HIGH_G_AIRBAG">HIGH_G_AIRBAG</option>
              <option value="UNCONSCIOUS_REPORTED">UNCONSCIOUS_REPORTED</option>
              <option value="TRAPPED_PERSONS">TRAPPED_PERSONS</option>
              <option value="INJURY_REPORTED">INJURY_REPORTED</option>
              <option value="MODERATE_G">MODERATE_G</option>
              <option value="NO_INJURY">NO_INJURY</option>
            </select>
          </div>

          <div>
            <label htmlFor="ai-vehicles" className="block font-medium text-slate-700 mb-1">
              Vehicles (Blank = Unknown)
            </label>
            <input
              id="ai-vehicles"
              type="number"
              min={1}
              max={100}
              value={vehiclesInvolved}
              onChange={(e) => setVehiclesInvolved(e.target.value)}
              placeholder="Unknown"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            />
          </div>

          <div>
            <label htmlFor="ai-road" className="block font-medium text-slate-700 mb-1">
              Road Type
            </label>
            <select
              id="ai-road"
              value={roadType}
              onChange={(e) =>
                setRoadType(e.target.value as 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD')
              }
              className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
            >
              <option value="INTERSECTION">INTERSECTION</option>
              <option value="HIGHWAY">HIGHWAY</option>
              <option value="URBAN_ROAD">URBAN_ROAD</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            {loading ? 'Running...' : 'Run Classifier'}
          </button>
        </form>

        {prediction && (
          <div className="border border-slate-200 bg-slate-50 rounded-xl p-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <div className="text-slate-500">Suggested Priority (Random Forest)</div>
              <div
                className={`text-lg font-bold mt-0.5 ${
                  prediction.suggested_priority === 'HIGH'
                    ? 'text-red-600'
                    : prediction.suggested_priority === 'MEDIUM'
                      ? 'text-orange-600'
                      : 'text-slate-800'
                }`}
              >
                {prediction.suggested_priority} (Confidence:{' '}
                {Math.round(prediction.confidence * 100)}%)
              </div>
              <div className="text-slate-600 mt-1">
                Decision Tree: <span className="font-semibold">{prediction.decision_tree_priority}</span>
              </div>
            </div>

            <div>
              <div className="font-semibold text-slate-800 mb-1">Contributing Factors</div>
              <ul className="list-disc pl-4 text-slate-600 space-y-0.5">
                {prediction.factors.map((f, i) => (
                  <li key={i}>{f}</li>
                ))}
              </ul>
            </div>

            <div>
              <div className="font-semibold text-slate-800 mb-1">Safeguard Check</div>
              <p className="text-slate-700">{prediction.safeguard_note}</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
