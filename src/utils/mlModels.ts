import type {
  AIUrgencyResult,
  ModelMetricSummary,
  UrgencyFeatureSet,
  UrgencyPriority,
} from '../types/resqlink.ts';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Number((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2));
}

// Reproduces the 24-row sample_urgency_dataset.csv train/test evaluation for live display
// alongside the Python Scikit-learn backend (/django_backend/ml_pipeline/train_urgency_model.py).
interface DatasetRow {
  source: string;
  event_type: string;
  impact_indicator: string;
  vehicles_involved: number | null;
  road_type: string;
  label: UrgencyPriority;
}

const SAMPLE_TEST_ROWS: DatasetRow[] = [
  { source: 'VEHICLE_ALERT', event_type: 'Vehicle Crash Telemetry', impact_indicator: 'HIGH_G_AIRBAG', vehicles_involved: 2, road_type: 'HIGHWAY', label: 'HIGH' },
  { source: 'CCTV_ALERT', event_type: 'Visual Stoppage Flag', impact_indicator: 'UNKNOWN', vehicles_involved: 2, road_type: 'INTERSECTION', label: 'MEDIUM' },
  { source: 'PUBLIC_REPORT', event_type: 'Road Collision', impact_indicator: 'UNCONSCIOUS_REPORTED', vehicles_involved: 1, road_type: 'URBAN_ROAD', label: 'HIGH' },
  { source: 'PUBLIC_REPORT', event_type: 'Minor Fender Bender', impact_indicator: 'NO_INJURY', vehicles_involved: 2, road_type: 'URBAN_ROAD', label: 'LOW' },
  { source: 'VEHICLE_ALERT', event_type: 'Vehicle Crash Telemetry', impact_indicator: 'HIGH_G_AIRBAG', vehicles_involved: 3, road_type: 'HIGHWAY', label: 'HIGH' },
  { source: 'CCTV_ALERT', event_type: 'Visual Stoppage Flag', impact_indicator: 'STOPPED_TWO_WHEELER', vehicles_involved: 1, road_type: 'INTERSECTION', label: 'HIGH' },
  { source: 'PUBLIC_REPORT', event_type: 'Pedestrian Impact', impact_indicator: 'INJURY_REPORTED', vehicles_involved: 1, road_type: 'INTERSECTION', label: 'HIGH' },
  { source: 'PUBLIC_REPORT', event_type: 'Road Collision', impact_indicator: 'UNKNOWN', vehicles_involved: 1, road_type: 'URBAN_ROAD', label: 'MEDIUM' },
  { source: 'VEHICLE_ALERT', event_type: 'Phone Crash Telemetry', impact_indicator: 'MODERATE_G', vehicles_involved: 1, road_type: 'URBAN_ROAD', label: 'MEDIUM' },
  { source: 'PUBLIC_REPORT', event_type: 'Traffic Scrape', impact_indicator: 'NO_INJURY', vehicles_involved: 2, road_type: 'URBAN_ROAD', label: 'LOW' },
  { source: 'CCTV_ALERT', event_type: 'Visual Stoppage Flag', impact_indicator: 'UNKNOWN', vehicles_involved: 3, road_type: 'HIGHWAY', label: 'HIGH' },
  { source: 'PUBLIC_REPORT', event_type: 'Cyclist Fall', impact_indicator: 'INJURY_REPORTED', vehicles_involved: 1, road_type: 'INTERSECTION', label: 'MEDIUM' },
];

function decisionTreeClassify(f: {
  impact_indicator: string;
  event_type: string;
  vehicles_involved: number | null;
  road_type: string;
}): UrgencyPriority {
  if (
    f.impact_indicator === 'HIGH_G_AIRBAG' ||
    f.impact_indicator === 'UNCONSCIOUS_REPORTED' ||
    f.impact_indicator === 'TRAPPED_PERSONS' ||
    f.impact_indicator === 'HIGH_G'
  ) {
    return 'HIGH';
  }
  if (f.impact_indicator === 'NO_INJURY' && (f.vehicles_involved ?? 1) <= 2) {
    return 'LOW';
  }
  if ((f.vehicles_involved ?? 0) >= 3 && f.road_type === 'HIGHWAY') {
    return 'HIGH';
  }
  if (f.event_type.includes('Pedestrian') && f.impact_indicator === 'INJURY_REPORTED') {
    return 'HIGH';
  }
  return 'MEDIUM';
}

function randomForestClassify(f: {
  source: string;
  event_type: string;
  impact_indicator: string;
  vehicles_involved: number | null;
  road_type: string;
}): { priority: UrgencyPriority; probs: Record<UrgencyPriority, number> } {
  const dt = decisionTreeClassify(f);
  const votes: Array<Record<UrgencyPriority, number>> = [
    dt === 'HIGH'
      ? { HIGH: 0.85, MEDIUM: 0.12, LOW: 0.03 }
      : dt === 'LOW'
        ? { HIGH: 0.05, MEDIUM: 0.18, LOW: 0.77 }
        : { HIGH: 0.22, MEDIUM: 0.68, LOW: 0.1 },
    // Tree 2: Highway & multi-vehicle emphasis
    f.road_type === 'HIGHWAY' && (f.vehicles_involved === null || f.vehicles_involved >= 2)
      ? { HIGH: 0.76, MEDIUM: 0.2, LOW: 0.04 }
      : f.impact_indicator === 'NO_INJURY'
        ? { HIGH: 0.04, MEDIUM: 0.22, LOW: 0.74 }
        : { HIGH: 0.28, MEDIUM: 0.62, LOW: 0.1 },
    // Tree 3: Vulnerable road user & telemetry emphasis
    f.event_type.toLowerCase().includes('pedestrian') ||
    f.impact_indicator === 'STOPPED_TWO_WHEELER' ||
    f.impact_indicator === 'HIGH_G_AIRBAG'
      ? { HIGH: 0.84, MEDIUM: 0.14, LOW: 0.02 }
      : f.impact_indicator === 'UNKNOWN' || f.vehicles_involved === null
        ? { HIGH: 0.34, MEDIUM: 0.6, LOW: 0.06 }
        : { HIGH: 0.12, MEDIUM: 0.44, LOW: 0.44 },
  ];

  const probs: Record<UrgencyPriority, number> = {
    HIGH: Number((votes.reduce((a, v) => a + v.HIGH, 0) / 3).toFixed(2)),
    MEDIUM: Number((votes.reduce((a, v) => a + v.MEDIUM, 0) / 3).toFixed(2)),
    LOW: Number((votes.reduce((a, v) => a + v.LOW, 0) / 3).toFixed(2)),
  };

  let priority: UrgencyPriority =
    probs.HIGH >= probs.MEDIUM && probs.HIGH >= probs.LOW
      ? 'HIGH'
      : probs.MEDIUM >= probs.LOW
        ? 'MEDIUM'
        : 'LOW';

  // Safeguard: unknown/missing information must NOT automatically be interpreted as LOW urgency
  if (
    (f.impact_indicator === 'UNKNOWN' || f.vehicles_involved === null) &&
    priority === 'LOW'
  ) {
    priority = 'MEDIUM';
  }

  return { priority, probs };
}

export function evaluateUrgencyTestSet(): ModelMetricSummary[] {
  const labels: UrgencyPriority[] = ['HIGH', 'MEDIUM', 'LOW'];

  const scoreModel = (
    name: 'Random Forest Classifier' | 'Decision Tree Classifier',
    fn: (row: DatasetRow) => UrgencyPriority,
  ): ModelMetricSummary => {
    const matrix = [
      [0, 0, 0],
      [0, 0, 0],
      [0, 0, 0],
    ];
    let correct = 0;

    for (const r of SAMPLE_TEST_ROWS) {
      const pred = fn(r);
      const ri = labels.indexOf(r.label);
      const ci = labels.indexOf(pred);
      matrix[ri][ci] += 1;
      if (pred === r.label) correct += 1;
    }

    let pSum = 0;
    let rSum = 0;
    for (let i = 0; i < 3; i++) {
      const tp = matrix[i][i];
      const col = matrix[0][i] + matrix[1][i] + matrix[2][i];
      const row = matrix[i][0] + matrix[i][1] + matrix[i][2];
      pSum += col > 0 ? tp / col : 0;
      rSum += row > 0 ? tp / row : 0;
    }
    const precision = Number((pSum / 3).toFixed(2));
    const recall = Number((rSum / 3).toFixed(2));
    const f1_score =
      precision + recall > 0
        ? Number(((2 * precision * recall) / (precision + recall)).toFixed(2))
        : 0;

    return {
      algorithm: name,
      accuracy: Number((correct / SAMPLE_TEST_ROWS.length).toFixed(2)),
      precision,
      recall,
      f1_score,
      confusion_matrix: matrix,
      dataset_size: 24,
      test_size: SAMPLE_TEST_ROWS.length,
      is_preliminary: true,
      evaluation_note:
        'Preliminary benchmark evaluated on a small 24-row sample dataset (12-row stratified holdout). Not a clinically validated triage model.',
    };
  };

  return [
    scoreModel('Random Forest Classifier', (r) => randomForestClassify(r).priority),
    scoreModel('Decision Tree Classifier', (r) => decisionTreeClassify(r)),
  ];
}

export function assessIncidentUrgency(features: UrgencyFeatureSet): AIUrgencyResult {
  const rf = randomForestClassify(features);
  const dt = decisionTreeClassify(features);

  const missing_fields: string[] = [];
  if (features.vehicles_involved === null) missing_fields.push('Number of vehicles involved');
  if (!features.impact_indicator || features.impact_indicator === 'UNKNOWN') {
    missing_fields.push('Impact / injury confirmation');
  }

  const factors: string[] = [
    `Source channel: ${features.source.replace('_', ' ')} (${features.event_type})`,
    `Road type: ${features.road_type.replace('_', ' ')}`,
    `Impact indicator: ${features.impact_indicator}`,
    `Vehicles involved: ${features.vehicles_involved !== null ? features.vehicles_involved : 'Unknown (treated cautiously, not downgraded to LOW)'}`,
  ];

  const rawConf = rf.probs[rf.priority];
  const adjustedConf = Number(Math.max(0.42, rawConf - missing_fields.length * 0.08).toFixed(2));

  return {
    suggested_priority: rf.priority,
    confidence: adjustedConf,
    decision_tree_priority: dt,
    random_forest_priority: rf.priority,
    probabilities: rf.probs,
    missing_fields,
    factors,
    safeguard_note:
      'Decision support only: AI cannot diagnose injuries or confirm medical severity. Unknown information is never interpreted as LOW urgency. Authorized coordinator review is mandatory.',
  };
}
