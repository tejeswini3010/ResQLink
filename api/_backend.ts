import crypto from 'crypto';
import express from 'express';
import { DatabaseSync } from 'node:sqlite';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { INDIA_REGIONS, type IndiaRegionId } from '../src/data/indiaRegions.ts';
import {
  assessIncidentUrgency,
  evaluateUrgencyTestSet,
  haversineKm,
} from '../src/utils/mlModels.ts';
import type {
  AIUrgencyResult,
  AmbulanceAvailability,
  AmbulanceRecord,
  AnalyticsSummary,
  CCTVCameraRecord,
  DuplicateCandidate,
  HospitalRecommendation,
  HospitalRecord,
  IncidentRecord,
  IncidentSourceType,
  NotificationRecord,
  ResponseLogItem,
  ResponseStatus,
  UrgencyPriority,
  UserProfile,
  UserRole,
  VerificationStatus,
} from '../src/types/resqlink.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');

function openWritableSqlite(): { db: DatabaseSync; dbPath: string } {
  const isVercel = Boolean(process.env.VERCEL);
  const candidates = (
    isVercel
      ? [process.env.SQLITE_DB_PATH, path.resolve(os.tmpdir(), 'resqlink_poc.sqlite3')]
      : [
          process.env.SQLITE_DB_PATH,
          path.resolve(ROOT_DIR, 'resqlink_poc.sqlite3'),
          path.resolve(os.tmpdir(), 'resqlink_poc.sqlite3'),
        ]
  ).filter((p): p is string => Boolean(p));

  for (const candidate of candidates) {
    try {
      const instance = new DatabaseSync(candidate);
      instance.exec('PRAGMA foreign_keys = ON;');
      return { db: instance, dbPath: candidate };
    } catch {
      // Try next writable directory
    }
  }
  const mem = new DatabaseSync(':memory:');
  mem.exec('PRAGMA foreign_keys = ON;');
  return { db: mem, dbPath: ':memory:' };
}

const { db, dbPath: DB_PATH } = openWritableSqlite();

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_users (
      username TEXT PRIMARY KEY,
      password_hash TEXT NOT NULL,
      first_name TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'PUBLIC',
      phone TEXT NOT NULL DEFAULT '',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS auth_tokens (
      token_key TEXT PRIMARY KEY,
      username TEXT NOT NULL REFERENCES auth_users(username) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_cctvcamera (
      camera_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      road_type TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS incidents_hospital (
      hospital_id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      location TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      contact_number TEXT NOT NULL,
      available_facilities_json TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1,
      last_updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_ambulance (
      ambulance_id TEXT PRIMARY KEY,
      operator_name TEXT NOT NULL,
      location_name TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      availability TEXT NOT NULL,
      assigned_incident_id TEXT,
      response_status TEXT NOT NULL,
      is_demo INTEGER NOT NULL DEFAULT 1,
      last_updated TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_incident (
      incident_id TEXT PRIMARY KEY,
      source TEXT NOT NULL,
      location TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL,
      road_type TEXT NOT NULL,
      vehicles_involved INTEGER,
      impact_indicator TEXT NOT NULL,
      reporter_name TEXT NOT NULL,
      reporter_contact TEXT NOT NULL DEFAULT '',
      evidence_image_name TEXT,
      evidence_image_url TEXT,
      camera_id TEXT REFERENCES incidents_cctvcamera(camera_id) ON DELETE SET NULL,
      device_identifier TEXT,
      ai_urgency_suggestion TEXT NOT NULL,
      ai_analysis_json TEXT NOT NULL,
      coordinator_urgency_override TEXT,
      verification_status TEXT NOT NULL,
      response_status TEXT NOT NULL,
      assigned_ambulance_id TEXT REFERENCES incidents_ambulance(ambulance_id) ON DELETE SET NULL,
      selected_hospital_id TEXT REFERENCES incidents_hospital(hospital_id) ON DELETE SET NULL,
      duplicate_of_id TEXT REFERENCES incidents_incident(incident_id) ON DELETE SET NULL,
      is_simulated INTEGER NOT NULL DEFAULT 0,
      is_demo INTEGER NOT NULL DEFAULT 1,
      timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_vehiclealert (
      alert_id TEXT PRIMARY KEY,
      device_identifier TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      impact_event_info TEXT NOT NULL,
      transmission_status TEXT NOT NULL,
      is_simulated INTEGER NOT NULL DEFAULT 1,
      incident_id TEXT NOT NULL UNIQUE REFERENCES incidents_incident(incident_id) ON DELETE CASCADE,
      event_timestamp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_responselog (
      id TEXT PRIMARY KEY,
      incident_id TEXT NOT NULL REFERENCES incidents_incident(incident_id) ON DELETE CASCADE,
      milestone TEXT NOT NULL,
      notes TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS incidents_notification (
      notification_id TEXT PRIMARY KEY,
      recipient_role TEXT NOT NULL DEFAULT 'ALL',
      incident_id TEXT REFERENCES incidents_incident(incident_id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'INFO',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Safe migration for pre-existing local SQLite databases missing duplicate_of_id
  const cols = db.prepare('PRAGMA table_info(incidents_incident)').all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === 'duplicate_of_id')) {
    db.exec(
      'ALTER TABLE incidents_incident ADD COLUMN duplicate_of_id TEXT REFERENCES incidents_incident(incident_id) ON DELETE SET NULL',
    );
  }
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, expectedHex] = stored.split(':');
  if (!salt || !expectedHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

function issueToken(username: string): string {
  const token = crypto.randomBytes(32).toString('base64url');
  const now = new Date();
  const exp = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  db.prepare(
    'INSERT INTO auth_tokens (token_key, username, expires_at, created_at) VALUES (?, ?, ?, ?)',
  ).run(token, username, exp.toISOString(), now.toISOString());
  return token;
}

function resolveUser(req: express.Request): UserProfile | null {
  const auth = req.headers.authorization || '';
  if (!auth.startsWith('Bearer ')) return null;
  const tokenKey = auth.slice(7).trim();
  if (!tokenKey) return null;
  const row = db
    .prepare(
      `SELECT u.username, u.first_name, u.email, u.role, u.phone, u.is_active, t.expires_at
       FROM auth_tokens t
       JOIN auth_users u ON u.username = t.username
       WHERE t.token_key = ?`,
    )
    .get(tokenKey) as Record<string, unknown> | undefined;
  if (!row) return null;
  if (!Boolean(row.is_active) || new Date(String(row.expires_at)).getTime() <= Date.now()) {
    return null;
  }
  return {
    username: String(row.username),
    first_name: String(row.first_name),
    email: String(row.email),
    role: String(row.role) as UserRole,
    phone: String(row.phone),
    is_active: Boolean(row.is_active),
  };
}

function requireRoles(
  req: express.Request,
  res: express.Response,
  allowed: UserRole[],
): UserProfile | null {
  const user = resolveUser(req);
  if (!user) {
    res.status(401).json({
      error: 'Authentication required. Sign in with an authorized role account.',
    });
    return null;
  }
  if (!allowed.includes(user.role)) {
    res.status(403).json({
      error: `Role '${user.role}' is not permitted for this action. Required: ${allowed.join(', ')}.`,
    });
    return null;
  }
  return user;
}

function createNotification(
  title: string,
  message: string,
  severity: 'INFO' | 'WARNING' | 'HIGH' = 'INFO',
  recipientRole = 'ALL',
  incidentId: string | null = null,
) {
  const id = `NTF-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  db.prepare(
    `INSERT INTO incidents_notification (notification_id, recipient_role, incident_id, title, message, severity, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
  ).run(id, recipientRole, incidentId, title.slice(0, 140), message, severity, new Date().toISOString());
}

function seedRegionSqlite(regionId: IndiaRegionId = 'bengaluru') {
  const region = INDIA_REGIONS[regionId] || INDIA_REGIONS.bengaluru;

  db.exec('BEGIN');
  try {
    db.exec(`
      DELETE FROM incidents_notification;
      DELETE FROM incidents_responselog;
      DELETE FROM incidents_vehiclealert;
      DELETE FROM incidents_incident;
      DELETE FROM incidents_ambulance;
      DELETE FROM incidents_hospital;
      DELETE FROM incidents_cctvcamera;
    `);

    db.prepare(
      'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    ).run('region_id', region.id);

    const insCam = db.prepare(`
      INSERT INTO incidents_cctvcamera (camera_id, name, location, latitude, longitude, road_type, is_active)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const c of region.cameras) {
      insCam.run(c.camera_id, c.name, c.location, c.latitude, c.longitude, c.road_type, c.is_active ? 1 : 0);
    }

    const insHosp = db.prepare(`
      INSERT INTO incidents_hospital (hospital_id, name, location, latitude, longitude, contact_number, available_facilities_json, is_demo, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const h of region.hospitals) {
      insHosp.run(
        h.hospital_id,
        h.name,
        h.location,
        h.latitude,
        h.longitude,
        h.contact_number,
        JSON.stringify(h.available_facilities),
        h.is_demo ? 1 : 0,
        h.last_updated,
      );
    }

    const insAmb = db.prepare(`
      INSERT INTO incidents_ambulance (ambulance_id, operator_name, location_name, latitude, longitude, availability, assigned_incident_id, response_status, is_demo, last_updated)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const a of region.ambulances) {
      insAmb.run(
        a.ambulance_id,
        a.operator_name,
        a.location_name,
        a.latitude,
        a.longitude,
        a.availability,
        a.assigned_incident_id,
        a.response_status,
        a.is_demo ? 1 : 0,
        a.last_updated,
      );
    }

    const insInc = db.prepare(`
      INSERT INTO incidents_incident (
        incident_id, source, location, latitude, longitude, description, category, road_type,
        vehicles_involved, impact_indicator, reporter_name, reporter_contact,
        evidence_image_name, evidence_image_url, camera_id, device_identifier,
        ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
        verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
        duplicate_of_id, is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `);

    const insLog = db.prepare(`
      INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at)
      VALUES (?, ?, ?, ?, ?)
    `);

    for (const raw of region.seedIncidents) {
      const analysis = assessIncidentUrgency({
        source: raw.source,
        event_type: raw.category,
        impact_indicator: raw.impact_indicator,
        vehicles_involved: raw.vehicles_involved,
        road_type: raw.road_type,
        additional_info: raw.description,
      });

      insInc.run(
        raw.incident_id,
        raw.source,
        raw.location,
        raw.latitude,
        raw.longitude,
        raw.description,
        raw.category,
        raw.road_type,
        raw.vehicles_involved,
        raw.impact_indicator,
        raw.reporter_name,
        raw.reporter_contact_masked ? 'masked-seed' : '',
        raw.evidence_image_name ?? null,
        raw.evidence_image_url ?? null,
        raw.camera_id ?? null,
        raw.device_identifier ?? null,
        analysis.suggested_priority,
        JSON.stringify(analysis),
        raw.coordinator_urgency_override,
        raw.verification_status,
        raw.response_status,
        raw.assigned_ambulance_id,
        raw.selected_hospital_id,
        raw.is_simulated ? 1 : 0,
        raw.is_demo ? 1 : 0,
        raw.timestamp,
      );

      for (const l of raw.response_logs) {
        insLog.run(l.id, raw.incident_id, l.milestone, l.notes, l.created_at);
      }

      if (raw.verification_status === 'PENDING_VERIFICATION') {
        createNotification(
          `Pending Verification: ${raw.incident_id}`,
          `${raw.source.replace('_', ' ')} flagged near ${raw.location}.`,
          analysis.suggested_priority === 'HIGH' ? 'HIGH' : 'WARNING',
          'COORDINATOR',
          raw.incident_id,
        );
      } else if (raw.assigned_ambulance_id) {
        createNotification(
          `Ambulance ${raw.assigned_ambulance_id} Assigned (${raw.incident_id})`,
          `Sample unit ${raw.assigned_ambulance_id} linked to ${raw.location}.`,
          'INFO',
          'AMBULANCE',
          raw.incident_id,
        );
      }
    }

    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

initSchema();
const existingIncCount = (
  db.prepare('SELECT COUNT(*) as cnt FROM incidents_incident').get() as { cnt: number }
).cnt;
if (existingIncCount === 0) {
  seedRegionSqlite('bengaluru');
}

function getActiveRegionId(): IndiaRegionId {
  const row = db
    .prepare("SELECT value FROM app_settings WHERE key = 'region_id'")
    .get() as { value: string } | undefined;
  const val = row?.value as IndiaRegionId | undefined;
  return val && INDIA_REGIONS[val] ? val : 'bengaluru';
}

function queryHospitals(): HospitalRecord[] {
  const rows = db
    .prepare('SELECT * FROM incidents_hospital ORDER BY hospital_id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    hospital_id: String(r.hospital_id),
    name: String(r.name),
    location: String(r.location),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    contact_number: String(r.contact_number),
    available_facilities: JSON.parse(String(r.available_facilities_json || '[]')) as string[],
    is_demo: Boolean(r.is_demo),
    last_updated: String(r.last_updated),
  }));
}

function queryCameras(): CCTVCameraRecord[] {
  const rows = db
    .prepare('SELECT * FROM incidents_cctvcamera ORDER BY camera_id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    camera_id: String(r.camera_id),
    name: String(r.name),
    location: String(r.location),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    road_type: r.road_type as CCTVCameraRecord['road_type'],
    is_active: Boolean(r.is_active),
  }));
}

function queryAmbulances(): AmbulanceRecord[] {
  const rows = db
    .prepare('SELECT * FROM incidents_ambulance ORDER BY ambulance_id ASC')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    ambulance_id: String(r.ambulance_id),
    operator_name: String(r.operator_name),
    location_name: String(r.location_name),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    availability: r.availability as AmbulanceAvailability,
    assigned_incident_id: r.assigned_incident_id ? String(r.assigned_incident_id) : null,
    response_status: r.response_status as AmbulanceAvailability,
    is_demo: Boolean(r.is_demo),
    last_updated: String(r.last_updated),
  }));
}

function tokenize(text: string): Set<string> {
  const matches = (text || '').toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  return new Set(matches);
}

function computeDuplicates(incidents: IncidentRecord[]): void {
  const linkedMap = new Map<string, string[]>();
  for (const inc of incidents) {
    if (inc.duplicate_of_id) {
      const list = linkedMap.get(inc.duplicate_of_id) || [];
      list.push(inc.incident_id);
      linkedMap.set(inc.duplicate_of_id, list);
    }
  }

  for (const target of incidents) {
    target.linked_duplicate_ids = linkedMap.get(target.incident_id) || [];
    const tTokens = tokenize(`${target.location} ${target.description} ${target.category}`);
    const tTime = new Date(target.timestamp).getTime();
    const candidates: DuplicateCandidate[] = [];

    for (const other of incidents) {
      if (other.incident_id === target.incident_id || other.verification_status === 'REJECTED') {
        continue;
      }
      const distKm = haversineKm(target.latitude, target.longitude, other.latitude, other.longitude);
      const timeDiffMin = Math.abs(tTime - new Date(other.timestamp).getTime()) / 60000;
      if (distKm > 0.85 || timeDiffMin > 90) continue;

      const oTokens = tokenize(`${other.location} ${other.description} ${other.category}`);
      const unionSize = new Set([...tTokens, ...oTokens]).size;
      let overlap = 0;
      tTokens.forEach((tk) => {
        if (oTokens.has(tk)) overlap += 1;
      });
      const textSim = unionSize > 0 ? overlap / unionSize : 0;

      const distScore = Math.max(0, 1 - distKm / 0.85);
      const timeScore = Math.max(0, 1 - timeDiffMin / 90);
      const score = Number((distScore * 0.5 + timeScore * 0.25 + textSim * 0.25).toFixed(2));
      if (score >= 0.45) {
        const reasons = [`${distKm} km apart`, `${Math.round(timeDiffMin)} min apart`];
        if (textSim >= 0.2) reasons.push('overlapping corridor/incident details');
        candidates.push({
          incident_id: other.incident_id,
          source: other.source,
          location: other.location,
          verification_status: other.verification_status,
          distance_km: distKm,
          time_diff_min: Math.round(timeDiffMin),
          similarity_score: score,
          reason: reasons.join(', '),
        });
      }
    }
    candidates.sort((a, b) => b.similarity_score - a.similarity_score);
    target.possible_duplicates = candidates.slice(0, 3);
  }
}

function queryIncidents(): IncidentRecord[] {
  const incRows = db
    .prepare('SELECT * FROM incidents_incident ORDER BY timestamp DESC')
    .all() as Array<Record<string, unknown>>;
  const logRows = db
    .prepare('SELECT * FROM incidents_responselog ORDER BY created_at ASC')
    .all() as Array<Record<string, unknown>>;

  const logsByInc = new Map<string, ResponseLogItem[]>();
  for (const lr of logRows) {
    const incId = String(lr.incident_id);
    const list = logsByInc.get(incId) || [];
    list.push({
      id: String(lr.id),
      milestone: String(lr.milestone),
      notes: String(lr.notes),
      created_at: String(lr.created_at),
    });
    logsByInc.set(incId, list);
  }

  const list: IncidentRecord[] = incRows.map((r) => ({
    incident_id: String(r.incident_id),
    source: r.source as IncidentSourceType,
    location: String(r.location),
    latitude: Number(r.latitude),
    longitude: Number(r.longitude),
    description: String(r.description),
    category: String(r.category),
    road_type: r.road_type as IncidentRecord['road_type'],
    vehicles_involved: r.vehicles_involved !== null ? Number(r.vehicles_involved) : null,
    impact_indicator: String(r.impact_indicator),
    reporter_name: String(r.reporter_name),
    reporter_contact_masked: r.reporter_contact ? '[Protected]' : '',
    evidence_image_name: r.evidence_image_name ? String(r.evidence_image_name) : undefined,
    evidence_image_url: r.evidence_image_url ? String(r.evidence_image_url) : undefined,
    camera_id: r.camera_id ? String(r.camera_id) : undefined,
    device_identifier: r.device_identifier ? String(r.device_identifier) : undefined,
    ai_urgency_suggestion: r.ai_urgency_suggestion as UrgencyPriority,
    ai_analysis: JSON.parse(String(r.ai_analysis_json)) as AIUrgencyResult,
    coordinator_urgency_override: r.coordinator_urgency_override
      ? (String(r.coordinator_urgency_override) as UrgencyPriority)
      : null,
    verification_status: r.verification_status as VerificationStatus,
    response_status: r.response_status as ResponseStatus,
    assigned_ambulance_id: r.assigned_ambulance_id ? String(r.assigned_ambulance_id) : null,
    selected_hospital_id: r.selected_hospital_id ? String(r.selected_hospital_id) : null,
    duplicate_of_id: r.duplicate_of_id ? String(r.duplicate_of_id) : null,
    linked_duplicate_ids: [],
    possible_duplicates: [],
    is_simulated: Boolean(r.is_simulated),
    is_demo: Boolean(r.is_demo),
    timestamp: String(r.timestamp),
    response_logs: logsByInc.get(String(r.incident_id)) || [],
  }));

  computeDuplicates(list);
  return list;
}

function queryNotifications(): NotificationRecord[] {
  const rows = db
    .prepare('SELECT * FROM incidents_notification ORDER BY created_at DESC LIMIT 25')
    .all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    notification_id: String(r.notification_id),
    recipient_role: String(r.recipient_role),
    incident_id: r.incident_id ? String(r.incident_id) : null,
    title: String(r.title),
    message: String(r.message),
    severity: String(r.severity) as NotificationRecord['severity'],
    is_read: Boolean(r.is_read),
    created_at: String(r.created_at),
  }));
}

function computeAnalytics(incidents: IncidentRecord[]): AnalyticsSummary {
  const by_source: Record<IncidentSourceType, number> = {
    CCTV_ALERT: 0,
    VEHICLE_ALERT: 0,
    PUBLIC_REPORT: 0,
  };
  const by_urgency: Record<UrgencyPriority, number> = { HIGH: 0, MEDIUM: 0, LOW: 0 };
  const by_verification: Record<VerificationStatus, number> = {
    PENDING_VERIFICATION: 0,
    NEEDS_REVIEW: 0,
    VERIFIED: 0,
    REJECTED: 0,
  };
  const by_response: Record<ResponseStatus, number> = {
    ALERT_RECEIVED: 0,
    INCIDENT_REVIEWED: 0,
    INCIDENT_VERIFIED: 0,
    AMBULANCE_ASSIGNED: 0,
    AMBULANCE_EN_ROUTE: 0,
    ARRIVAL_RECORDED: 0,
  };

  const verDelays: number[] = [];
  const assignDelays: number[] = [];
  const arrivalDelays: number[] = [];
  let duplicates_linked = 0;
  let pending_over_10m = 0;
  const nowMs = Date.now();

  for (const inc of incidents) {
    by_source[inc.source] = (by_source[inc.source] || 0) + 1;
    const effU = inc.coordinator_urgency_override || inc.ai_urgency_suggestion;
    by_urgency[effU] = (by_urgency[effU] || 0) + 1;
    by_verification[inc.verification_status] = (by_verification[inc.verification_status] || 0) + 1;
    by_response[inc.response_status] = (by_response[inc.response_status] || 0) + 1;

    if (inc.duplicate_of_id) duplicates_linked += 1;
    const t0 = new Date(
      inc.response_logs.find((l) => l.milestone === 'Alert received')?.created_at || inc.timestamp,
    ).getTime();

    if (
      (inc.verification_status === 'PENDING_VERIFICATION' ||
        inc.verification_status === 'NEEDS_REVIEW') &&
      nowMs - t0 >= 600000
    ) {
      pending_over_10m += 1;
    }

    const verLog = inc.response_logs.find((l) => l.milestone === 'Incident verified');
    if (verLog) {
      verDelays.push(Math.max(0, (new Date(verLog.created_at).getTime() - t0) / 60000));
    }
    const assignLog = inc.response_logs.find((l) => l.milestone === 'Ambulance assigned');
    if (assignLog) {
      assignDelays.push(Math.max(0, (new Date(assignLog.created_at).getTime() - t0) / 60000));
    }
    const arrivalLog = inc.response_logs.find((l) => l.milestone === 'Arrival recorded');
    if (arrivalLog) {
      arrivalDelays.push(Math.max(0, (new Date(arrivalLog.created_at).getTime() - t0) / 60000));
    }
  }

  const avg = (arr: number[]) =>
    arr.length ? Number((arr.reduce((s, n) => s + n, 0) / arr.length).toFixed(1)) : 0;

  return {
    total_incidents: incidents.length,
    by_source,
    by_urgency,
    by_verification,
    by_response,
    duplicates_linked,
    pending_over_10m,
    avg_verification_delay_min: avg(verDelays),
    avg_assignment_delay_min: avg(assignDelays),
    avg_arrival_delay_min: avg(arrivalDelays),
  };
}

function payload() {
  const regionId = getActiveRegionId();
  const region = INDIA_REGIONS[regionId];
  const incidents = queryIncidents();
  return {
    region_id: region.id,
    center: region.center,
    regions: Object.values(INDIA_REGIONS).map((r) => ({
      id: r.id,
      label: r.label,
      state: r.state,
      center: r.center,
    })),
    incidents,
    ambulances: queryAmbulances(),
    hospitals: queryHospitals(),
    cameras: queryCameras(),
    notifications: queryNotifications(),
    analytics: computeAnalytics(incidents),
    ai_metrics: evaluateUrgencyTestSet(),
  };
}

function computeHospitalRecommendations(
  inc: {
    latitude: number;
    longitude: number;
    road_type: string;
    category: string;
    description: string;
    impact_indicator: string;
    ai_urgency_suggestion: string;
    coordinator_urgency_override: string | null;
  },
  hospitals: HospitalRecord[],
): HospitalRecommendation[] {
  const effU = inc.coordinator_urgency_override || inc.ai_urgency_suggestion;
  const text = `${inc.category} ${inc.description} ${inc.impact_indicator}`.toLowerCase();
  const needsTrauma =
    effU === 'HIGH' ||
    ['trauma', 'unconscious', 'trapped', 'pedestrian', 'airbag', 'pileup'].some((k) =>
      text.includes(k),
    );
  const needsImaging = ['head', 'neuro', 'fracture', 'skid', 'unconscious'].some((k) =>
    text.includes(k),
  );
  const speedKmh = inc.road_type === 'HIGHWAY' ? 34 : 24;

  return hospitals
    .map((h) => {
      const distKm = haversineKm(inc.latitude, inc.longitude, h.latitude, h.longitude);
      const estMin = Math.max(3, Math.round((distKm / speedKmh) * 60));
      const facLower = h.available_facilities.join(' ').toLowerCase();

      const reasons = [`Straight-line distance ${distKm} km (~${estMin} min planning estimate)`];
      let score = Math.max(0, 100 - distKm * 7.5);

      if (facLower.includes('emergency') || facLower.includes('casualty') || facLower.includes('er')) {
        score += 8;
        reasons.push('24x7 emergency department listed in directory');
      }
      if (needsTrauma && (facLower.includes('trauma') || facLower.includes('icu'))) {
        score += 18;
        reasons.push(`Listed trauma/ICU capability aligns with ${effU} urgency`);
      }
      if (needsImaging && (facLower.includes('ct') || facLower.includes('mri') || facLower.includes('neuro'))) {
        score += 10;
        reasons.push('Listed CT/MRI/neuro care matches reported incident category');
      }
      if (
        facLower.includes('blood bank') &&
        (text.includes('bleed') || text.includes('injur') || effU === 'HIGH')
      ) {
        score += 6;
        reasons.push('Listed blood bank support in sample directory');
      }

      return {
        ...h,
        distance_km: distKm,
        estimated_travel_min: estMin,
        recommendation_score: Number(score.toFixed(1)),
        recommendation_reasons: reasons,
        disclaimer: 'Sample facility directory only; not live bed, ICU, or ED availability.',
      };
    })
    .sort((a, b) => b.recommendation_score - a.recommendation_score || a.distance_km - b.distance_km);
}

function safeImageDataUrl(raw?: string): string | null {
  if (!raw) return null;
  const trimmed = String(raw).trim();
  if (trimmed.startsWith('data:image/')) {
    return trimmed.slice(0, 2_000_000);
  }
  return null;
}

export function getSqliteDbPath(): string {
  return DB_PATH;
}

export function createApiApp() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  // Auth endpoints
  app.get('/api/auth/me', (req, res) => {
    const user = resolveUser(req);
    const adminCnt = (
      db.prepare("SELECT COUNT(*) as cnt FROM auth_users WHERE role = 'ADMIN'").get() as { cnt: number }
    ).cnt;
    res.json({
      authenticated: user !== null,
      user,
      effective_role: user?.role || 'PUBLIC',
      admin_claimed: adminCnt > 0,
      env_admin_passcode_configured: Boolean(process.env.RESQLINK_ADMIN_PASSCODE),
    });
  });

  app.post('/api/auth/bootstrap-admin', (req, res) => {
    const adminCnt = (
      db.prepare("SELECT COUNT(*) as cnt FROM auth_users WHERE role = 'ADMIN'").get() as { cnt: number }
    ).cnt;
    if (adminCnt > 0) {
      res.status(403).json({ error: 'An Administrator account is already configured. Please sign in.' });
      return;
    }
    const { username, password, full_name } = req.body as {
      username?: string;
      password?: string;
      full_name?: string;
    };
    const uName = (username || '').trim();
    const pwd = password || '';
    if (uName.length < 3 || pwd.length < 6) {
      res.status(400).json({ error: 'Username (>= 3 chars) and password (>= 6 chars) are required.' });
      return;
    }
    const existing = db.prepare('SELECT username FROM auth_users WHERE username = ?').get(uName);
    if (existing) {
      res.status(400).json({ error: 'Username already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const name = (full_name || 'System Administrator').trim();
    db.prepare(
      "INSERT INTO auth_users (username, password_hash, first_name, email, role, phone, is_active, created_at) VALUES (?, ?, ?, '', 'ADMIN', '', 1, ?)",
    ).run(uName, hashPassword(pwd), name, now);

    const token = issueToken(uName);
    res.status(201).json({
      token,
      user: { username: uName, first_name: name, email: '', role: 'ADMIN', phone: '', is_active: true },
    });
  });

  app.post('/api/auth/register', (req, res) => {
    const { username, password, full_name, phone } = req.body as {
      username?: string;
      password?: string;
      full_name?: string;
      phone?: string;
    };
    const uName = (username || '').trim();
    const pwd = password || '';
    if (uName.length < 3 || pwd.length < 6) {
      res.status(400).json({ error: 'Username (>= 3 chars) and password (>= 6 chars) are required.' });
      return;
    }
    const existing = db.prepare('SELECT username FROM auth_users WHERE username = ?').get(uName);
    if (existing) {
      res.status(400).json({ error: 'Username already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const name = (full_name || '').trim();
    const phoneStr = (phone || '').trim();
    db.prepare(
      "INSERT INTO auth_users (username, password_hash, first_name, email, role, phone, is_active, created_at) VALUES (?, ?, ?, '', 'PUBLIC', ?, 1, ?)",
    ).run(uName, hashPassword(pwd), name, phoneStr, now);

    const token = issueToken(uName);
    res.status(201).json({
      token,
      user: {
        username: uName,
        first_name: name,
        email: '',
        role: 'PUBLIC',
        phone: phoneStr,
        is_active: true,
      },
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { username, password, admin_passcode } = req.body as {
      username?: string;
      password?: string;
      admin_passcode?: string;
    };

    const envPasscode = process.env.RESQLINK_ADMIN_PASSCODE || '';
    if (admin_passcode && envPasscode) {
      const aBuf = Buffer.from(admin_passcode);
      const bBuf = Buffer.from(envPasscode);
      if (aBuf.length === bBuf.length && crypto.timingSafeEqual(aBuf, bBuf)) {
        const existing = db.prepare('SELECT * FROM auth_users WHERE username = ?').get('env_admin');
        if (!existing) {
          db.prepare(
            "INSERT INTO auth_users (username, password_hash, first_name, email, role, phone, is_active, created_at) VALUES ('env_admin', '', 'Environment Admin', '', 'ADMIN', '', 1, ?)",
          ).run(new Date().toISOString());
        } else {
          db.prepare("UPDATE auth_users SET role = 'ADMIN' WHERE username = 'env_admin'").run();
        }
        res.json({
          token: issueToken('env_admin'),
          user: {
            username: 'env_admin',
            first_name: 'Environment Admin',
            email: '',
            role: 'ADMIN',
            phone: '',
            is_active: true,
          },
        });
        return;
      }
      res.status(401).json({ error: 'Invalid admin passcode.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM auth_users WHERE username = ?')
      .get((username || '').trim()) as Record<string, unknown> | undefined;
    if (!row || !Boolean(row.is_active) || !verifyPassword(password || '', String(row.password_hash))) {
      res.status(401).json({ error: 'Invalid username or password.' });
      return;
    }
    res.json({
      token: issueToken(String(row.username)),
      user: {
        username: String(row.username),
        first_name: String(row.first_name),
        email: String(row.email),
        role: String(row.role) as UserRole,
        phone: String(row.phone),
        is_active: Boolean(row.is_active),
      },
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = req.headers.authorization || '';
    if (auth.startsWith('Bearer ')) {
      db.prepare('DELETE FROM auth_tokens WHERE token_key = ?').run(auth.slice(7).trim());
    }
    res.json({ ok: true });
  });

  app.get('/api/auth/users', (req, res) => {
    if (!requireRoles(req, res, ['ADMIN'])) return;
    const rows = db
      .prepare('SELECT username, first_name, email, role, phone, is_active FROM auth_users ORDER BY role, username')
      .all() as Array<Record<string, unknown>>;
    res.json({
      users: rows.map((r) => ({
        username: String(r.username),
        first_name: String(r.first_name),
        email: String(r.email),
        role: String(r.role) as UserRole,
        phone: String(r.phone),
        is_active: Boolean(r.is_active),
      })),
    });
  });

  app.post('/api/auth/users', (req, res) => {
    if (!requireRoles(req, res, ['ADMIN'])) return;
    const { username, password, role, full_name, phone } = req.body as {
      username?: string;
      password?: string;
      role?: UserRole;
      full_name?: string;
      phone?: string;
    };
    const uName = (username || '').trim();
    const pwd = password || '';
    const nextRole = (role || 'COORDINATOR') as UserRole;
    if (!['PUBLIC', 'COORDINATOR', 'AMBULANCE', 'ADMIN'].includes(nextRole)) {
      res.status(400).json({ error: 'Invalid user role.' });
      return;
    }
    if (uName.length < 3 || pwd.length < 6) {
      res.status(400).json({ error: 'Username (>= 3 chars) and password (>= 6 chars) are required.' });
      return;
    }
    const existing = db.prepare('SELECT username FROM auth_users WHERE username = ?').get(uName);
    if (existing) {
      res.status(400).json({ error: 'Username already exists.' });
      return;
    }
    const now = new Date().toISOString();
    const name = (full_name || uName).trim();
    const phoneStr = (phone || '').trim();
    db.prepare(
      "INSERT INTO auth_users (username, password_hash, first_name, email, role, phone, is_active, created_at) VALUES (?, ?, ?, '', ?, ?, 1, ?)",
    ).run(uName, hashPassword(pwd), name, nextRole, phoneStr, now);

    res.status(201).json({
      user: {
        username: uName,
        first_name: name,
        email: '',
        role: nextRole,
        phone: phoneStr,
        is_active: true,
      },
    });
  });

  app.patch('/api/auth/users/:username', (req, res) => {
    const admin = requireRoles(req, res, ['ADMIN']);
    if (!admin) return;
    const targetName = req.params.username;
    const existing = db
      .prepare('SELECT * FROM auth_users WHERE username = ?')
      .get(targetName) as Record<string, unknown> | undefined;
    if (!existing) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    const { role, is_active } = req.body as { role?: UserRole; is_active?: boolean };
    if (role) {
      if (!['PUBLIC', 'COORDINATOR', 'AMBULANCE', 'ADMIN'].includes(role)) {
        res.status(400).json({ error: 'Invalid user role.' });
        return;
      }
      db.prepare('UPDATE auth_users SET role = ? WHERE username = ?').run(role, targetName);
    }
    if (typeof is_active === 'boolean' && targetName !== admin.username) {
      db.prepare('UPDATE auth_users SET is_active = ? WHERE username = ?').run(
        is_active ? 1 : 0,
        targetName,
      );
    }
    const updated = db
      .prepare('SELECT username, first_name, email, role, phone, is_active FROM auth_users WHERE username = ?')
      .get(targetName) as Record<string, unknown>;
    res.json({
      user: {
        username: String(updated.username),
        first_name: String(updated.first_name),
        email: String(updated.email),
        role: String(updated.role) as UserRole,
        phone: String(updated.phone),
        is_active: Boolean(updated.is_active),
      },
    });
  });

  app.get('/api/dashboard', (_req, res) => {
    res.json(payload());
  });

  app.post('/api/reset', (req, res) => {
    if (!requireRoles(req, res, ['ADMIN'])) return;
    const requested = (req.body as { regionId?: IndiaRegionId } | undefined)?.regionId;
    seedRegionSqlite(requested || getActiveRegionId());
    res.json(payload());
  });

  app.post('/api/reports/public', (req, res) => {
    const {
      reporter_name,
      contact_number,
      location,
      latitude,
      longitude,
      description,
      category,
      road_type,
      vehicles_involved,
      impact_indicator,
      evidence_image_name,
      evidence_image_url,
    } = req.body as {
      reporter_name?: string;
      contact_number?: string;
      location?: string;
      latitude?: number;
      longitude?: number;
      description?: string;
      category?: string;
      road_type?: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
      vehicles_involved?: number | null;
      impact_indicator?: string;
      evidence_image_name?: string;
      evidence_image_url?: string;
    };

    if (!location?.trim() || !description?.trim()) {
      res.status(400).json({ error: 'Accident location and description are required.' });
      return;
    }

    const region = INDIA_REGIONS[getActiveRegionId()];
    const lat = latitude !== undefined ? Number(latitude) : region.center[0];
    const lng = longitude !== undefined ? Number(longitude) : region.center[1];
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lng) || lng < -180 || lng > 180) {
      res.status(400).json({ error: 'Invalid GPS coordinates.' });
      return;
    }

    const impact =
      impact_indicator ||
      (description.toLowerCase().includes('unconscious')
        ? 'UNCONSCIOUS_REPORTED'
        : description.toLowerCase().includes('trapped')
          ? 'TRAPPED_PERSONS'
          : description.toLowerCase().includes('injur')
            ? 'INJURY_REPORTED'
            : 'UNKNOWN');

    const analysis = assessIncidentUrgency({
      source: 'PUBLIC_REPORT',
      event_type: category || 'Road Collision',
      impact_indicator: impact,
      vehicles_involved: vehicles_involved ?? null,
      road_type: road_type || 'INTERSECTION',
      additional_info: description,
    });

    const now = new Date().toISOString();
    const id = `INC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    db.prepare(`
      INSERT INTO incidents_incident (
        incident_id, source, location, latitude, longitude, description, category, road_type,
        vehicles_involved, impact_indicator, reporter_name, reporter_contact,
        evidence_image_name, evidence_image_url, camera_id, device_identifier,
        ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
        verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
        duplicate_of_id, is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `).run(
      id,
      'PUBLIC_REPORT',
      location.trim().slice(0, 180),
      lat,
      lng,
      description.trim(),
      category || 'Road Collision',
      road_type || 'INTERSECTION',
      vehicles_involved ?? null,
      impact,
      reporter_name?.trim() || 'Anonymous Public Reporter',
      contact_number?.trim() || '',
      evidence_image_name || null,
      safeImageDataUrl(evidence_image_url),
      null,
      null,
      analysis.suggested_priority,
      JSON.stringify(analysis),
      null,
      'PENDING_VERIFICATION',
      'ALERT_RECEIVED',
      null,
      null,
      0,
      1,
      now,
    );

    db.prepare(
      'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(
      `LOG-${Date.now().toString().slice(-5)}`,
      id,
      'Alert received',
      'Submitted via Public Accident Reporting page (contact masked from public view).',
      now,
    );

    createNotification(
      `New Public Report: ${id}`,
      `Reported at ${location.trim()}. Suggested urgency: ${analysis.suggested_priority}.`,
      analysis.suggested_priority === 'HIGH' ? 'HIGH' : 'WARNING',
      'COORDINATOR',
      id,
    );

    res.status(201).json({ created_id: id, ...payload() });
  });

  app.post('/api/alerts/vehicle', (req, res) => {
    const actor = requireRoles(req, res, ['COORDINATOR', 'AMBULANCE', 'ADMIN']);
    if (!actor) return;

    const {
      device_identifier,
      latitude,
      longitude,
      impact_event_info,
      road_type,
      vehicles_involved,
      location,
    } = req.body as {
      device_identifier?: string;
      latitude?: number;
      longitude?: number;
      impact_event_info?: string;
      road_type?: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
      vehicles_involved?: number | null;
      location?: string;
    };

    const region = INDIA_REGIONS[getActiveRegionId()];
    const lat = Number(latitude) || region.center[0];
    const lng = Number(longitude) || region.center[1];
    const devId = device_identifier?.trim() || `DEMO-VEH-${Math.floor(100 + Math.random() * 899)}`;
    const impactText =
      impact_event_info?.trim() || 'Simulated 6.8G collision impact & airbag trigger';
    const impactCode =
      impactText.toLowerCase().includes('airbag') || impactText.includes('G')
        ? 'HIGH_G_AIRBAG'
        : 'MODERATE_G';

    const analysis = assessIncidentUrgency({
      source: 'VEHICLE_ALERT',
      event_type: 'Vehicle Crash Telemetry',
      impact_indicator: impactCode,
      vehicles_involved: vehicles_involved ?? 1,
      road_type: road_type || 'HIGHWAY',
      additional_info: impactText,
    });

    const now = new Date().toISOString();
    const id = `INC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const alertId = `VAL-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO incidents_incident (
          incident_id, source, location, latitude, longitude, description, category, road_type,
          vehicles_involved, impact_indicator, reporter_name, reporter_contact,
          evidence_image_name, evidence_image_url, camera_id, device_identifier,
          ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
          verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
          duplicate_of_id, is_simulated, is_demo, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
      `).run(
        id,
        'VEHICLE_ALERT',
        location?.trim() || `Simulated Vehicle Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
        lat,
        lng,
        `[SIMULATED] ${impactText} · Demo ID: ${devId}`,
        'Vehicle Crash Telemetry',
        road_type || 'HIGHWAY',
        vehicles_involved ?? 1,
        impactCode,
        `Device ${devId}`,
        '',
        null,
        null,
        null,
        devId,
        analysis.suggested_priority,
        JSON.stringify(analysis),
        null,
        'PENDING_VERIFICATION',
        'ALERT_RECEIVED',
        null,
        null,
        1,
        1,
        now,
      );

      db.prepare(`
        INSERT INTO incidents_vehiclealert (
          alert_id, device_identifier, latitude, longitude, impact_event_info,
          transmission_status, is_simulated, incident_id, event_timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(alertId, devId, lat, lng, impactText, 'TRANSMITTED_SIMULATED', 1, id, now);

      db.prepare(
        'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(
        `LOG-${Date.now().toString().slice(-5)}`,
        id,
        'Alert received',
        `SIMULATED vehicle/mobile crash alert transmitted from ${devId} by ${actor.username}.`,
        now,
      );

      createNotification(
        `Simulated Vehicle Alert: ${id}`,
        `Device ${devId} triggered telemetry alert near ${location?.trim() || region.label}.`,
        analysis.suggested_priority === 'HIGH' ? 'HIGH' : 'WARNING',
        'COORDINATOR',
        id,
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.status(201).json({ created_id: id, ...payload() });
  });

  app.post('/api/cctv/detect', (req, res) => {
    const actor = requireRoles(req, res, ['COORDINATOR', 'ADMIN']);
    if (!actor) return;

    const { camera_id, video_name, detection_summary, vehicles_tracked } = req.body as {
      camera_id?: string;
      video_name?: string;
      detection_summary?: string;
      vehicles_tracked?: number | null;
    };

    const cameras = queryCameras();
    const cam = cameras.find((c) => c.camera_id === camera_id) || cameras[0];

    const analysis = assessIncidentUrgency({
      source: 'CCTV_ALERT',
      event_type: 'Visual Stoppage Flag',
      impact_indicator: 'UNKNOWN',
      vehicles_involved: vehicles_tracked ?? 2,
      road_type: cam.road_type,
      additional_info: detection_summary || 'Camera event flag',
    });

    const now = new Date().toISOString();
    const id = `INC-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const desc =
      detection_summary?.trim() ||
      `Suspected visual event detected on ${video_name || 'prerecorded sample footage'} (${cam.camera_id}). Requires coordinator verification; visual frame analysis cannot confirm injury.`;

    db.prepare(`
      INSERT INTO incidents_incident (
        incident_id, source, location, latitude, longitude, description, category, road_type,
        vehicles_involved, impact_indicator, reporter_name, reporter_contact,
        evidence_image_name, evidence_image_url, camera_id, device_identifier,
        ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
        verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
        duplicate_of_id, is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?)
    `).run(
      id,
      'CCTV_ALERT',
      cam.location,
      cam.latitude,
      cam.longitude,
      desc,
      'CCTV Suspected Collision',
      cam.road_type,
      vehicles_tracked ?? 2,
      'UNKNOWN',
      `CCTV ${cam.camera_id}`,
      '',
      null,
      null,
      cam.camera_id,
      null,
      analysis.suggested_priority,
      JSON.stringify(analysis),
      null,
      'PENDING_VERIFICATION',
      'ALERT_RECEIVED',
      null,
      null,
      1,
      1,
      now,
    );

    db.prepare(
      'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
    ).run(
      `LOG-${Date.now().toString().slice(-5)}`,
      id,
      'Alert received',
      `Suspected visual event flagged at ${cam.camera_id} (${cam.location}) by ${actor.username}.`,
      now,
    );

    createNotification(
      `CCTV Visual Event Flagged: ${id}`,
      `Camera ${cam.camera_id} at ${cam.location} requires verification.`,
      'WARNING',
      'COORDINATOR',
      id,
    );

    res.status(201).json({ created_id: id, ...payload() });
  });

  app.post('/api/incidents/:id/verify', (req, res) => {
    const actor = requireRoles(req, res, ['COORDINATOR', 'ADMIN']);
    if (!actor) return;

    const { id } = req.params;
    const { decision, notes, urgency_override } = req.body as {
      decision: VerificationStatus;
      notes?: string;
      urgency_override?: UrgencyPriority | null;
    };
    if (!['VERIFIED', 'REJECTED', 'NEEDS_REVIEW'].includes(decision)) {
      res.status(400).json({ error: 'Invalid verification decision.' });
      return;
    }

    const existing = db
      .prepare('SELECT incident_id, ai_urgency_suggestion FROM incidents_incident WHERE incident_id = ?')
      .get(id) as { incident_id: string; ai_urgency_suggestion: string } | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const now = new Date().toISOString();
    const nextResponseStatus =
      decision === 'VERIFIED' ? 'INCIDENT_VERIFIED' : 'INCIDENT_REVIEWED';

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE incidents_incident
         SET verification_status = ?,
             response_status = ?,
             coordinator_urgency_override = COALESCE(?, coordinator_urgency_override)
         WHERE incident_id = ?`,
      ).run(decision, nextResponseStatus, urgency_override ?? null, id);

      const insLog = db.prepare(
        'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
      );

      if (decision === 'VERIFIED') {
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}A`,
          id,
          'Incident reviewed',
          notes?.trim() || `Reviewed by ${actor.username} (${actor.role}).`,
          now,
        );
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}B`,
          id,
          'Incident verified',
          urgency_override
            ? `Verified by ${actor.username}; urgency set to ${urgency_override}.`
            : `Verified by ${actor.username} for emergency coordination.`,
          now,
        );
        createNotification(
          `Incident Verified: ${id}`,
          `Verified by ${actor.username}. Ready for sample ambulance coordination.`,
          (urgency_override || existing.ai_urgency_suggestion) === 'HIGH' ? 'HIGH' : 'INFO',
          'AMBULANCE',
          id,
        );
      } else if (decision === 'NEEDS_REVIEW') {
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}`,
          id,
          'Incident reviewed',
          notes?.trim() || `Flagged for further review by ${actor.username}.`,
          now,
        );
        createNotification(
          `Needs Further Review: ${id}`,
          notes?.trim() || `${id} marked for follow-up review.`,
          'WARNING',
          'COORDINATOR',
          id,
        );
      } else {
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}`,
          id,
          'Incident reviewed',
          notes?.trim() || `Marked as false alert / rejected by ${actor.username}.`,
          now,
        );
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json(payload());
  });

  app.post('/api/incidents/:id/link-duplicate', (req, res) => {
    const actor = requireRoles(req, res, ['COORDINATOR', 'ADMIN']);
    if (!actor) return;

    const { id } = req.params;
    const { duplicate_of_id } = req.body as { duplicate_of_id?: string | null };
    const inc = db
      .prepare('SELECT incident_id, source FROM incidents_incident WHERE incident_id = ?')
      .get(id) as { incident_id: string; source: string } | undefined;
    if (!inc) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const now = new Date().toISOString();
    const targetPrimary = (duplicate_of_id || '').trim();
    if (!targetPrimary) {
      db.prepare('UPDATE incidents_incident SET duplicate_of_id = NULL WHERE incident_id = ?').run(id);
      db.prepare(
        'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
      ).run(`LOG-${Date.now().toString().slice(-5)}`, id, 'Incident reviewed', `Duplicate link cleared by ${actor.username}.`, now);
      res.json(payload());
      return;
    }

    if (targetPrimary === id) {
      res.status(400).json({ error: 'Cannot link an incident as a duplicate of itself.' });
      return;
    }
    const primary = db
      .prepare('SELECT incident_id FROM incidents_incident WHERE incident_id = ?')
      .get(targetPrimary);
    if (!primary) {
      res.status(404).json({ error: 'Primary target incident not found.' });
      return;
    }

    db.exec('BEGIN');
    try {
      db.prepare(
        "UPDATE incidents_incident SET duplicate_of_id = ?, verification_status = 'REJECTED', response_status = 'INCIDENT_REVIEWED' WHERE incident_id = ?",
      ).run(targetPrimary, id);

      const insLog = db.prepare(
        'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
      );
      insLog.run(
        `LOG-${Date.now().toString().slice(-5)}D1`,
        id,
        'Incident reviewed',
        `Linked as duplicate of ${targetPrimary} by ${actor.username}.`,
        now,
      );
      insLog.run(
        `LOG-${Date.now().toString().slice(-5)}D2`,
        targetPrimary,
        'Incident reviewed',
        `Duplicate report ${id} (${inc.source}) merged into ${targetPrimary}.`,
        now,
      );

      createNotification(
        `Duplicate Linked: ${id} -> ${targetPrimary}`,
        `Coordinator ${actor.username} linked ${id} as a duplicate of ${targetPrimary}.`,
        'INFO',
        'COORDINATOR',
        targetPrimary,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json(payload());
  });

  app.post('/api/incidents/:id/response', (req, res) => {
    const { id } = req.params;
    const { ambulance_id, hospital_id, response_status } = req.body as {
      ambulance_id?: string;
      hospital_id?: string;
      response_status?: ResponseStatus;
    };

    const allowed: UserRole[] =
      !ambulance_id &&
      !hospital_id &&
      (response_status === 'AMBULANCE_EN_ROUTE' || response_status === 'ARRIVAL_RECORDED')
        ? ['COORDINATOR', 'AMBULANCE', 'ADMIN']
        : ['COORDINATOR', 'ADMIN'];

    const actor = requireRoles(req, res, allowed);
    if (!actor) return;

    const inc = db
      .prepare('SELECT * FROM incidents_incident WHERE incident_id = ?')
      .get(id) as Record<string, unknown> | undefined;
    if (!inc) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }

    const now = new Date().toISOString();
    const insLog = db.prepare(
      'INSERT INTO incidents_responselog (id, incident_id, milestone, notes, created_at) VALUES (?, ?, ?, ?, ?)',
    );

    db.exec('BEGIN');
    try {
      let currentAmbId = inc.assigned_ambulance_id
        ? String(inc.assigned_ambulance_id)
        : null;

      if (ambulance_id) {
        const amb = db
          .prepare('SELECT * FROM incidents_ambulance WHERE ambulance_id = ?')
          .get(ambulance_id) as Record<string, unknown> | undefined;
        if (amb) {
          if (currentAmbId && currentAmbId !== ambulance_id) {
            db.prepare(
              "UPDATE incidents_ambulance SET availability = 'Available', response_status = 'Available', assigned_incident_id = NULL, last_updated = ? WHERE ambulance_id = ?",
            ).run(now, currentAmbId);
          }
          db.prepare(
            "UPDATE incidents_ambulance SET availability = 'Assigned', response_status = 'Assigned', assigned_incident_id = ?, last_updated = ? WHERE ambulance_id = ?",
          ).run(id, now, ambulance_id);
          db.prepare(
            "UPDATE incidents_incident SET assigned_ambulance_id = ?, response_status = 'AMBULANCE_ASSIGNED' WHERE incident_id = ?",
          ).run(ambulance_id, id);
          currentAmbId = ambulance_id;
          insLog.run(
            `LOG-${Date.now().toString().slice(-5)}`,
            id,
            'Ambulance assigned',
            `Sample ambulance ${ambulance_id} assigned by ${actor.username} (demo simulation only).`,
            now,
          );
          createNotification(
            `Ambulance Assigned: ${ambulance_id} -> ${id}`,
            `${ambulance_id} assigned to ${String(inc.location)} by ${actor.username}.`,
            'HIGH',
            'AMBULANCE',
            id,
          );
        }
      }

      if (hospital_id) {
        db.prepare(
          'UPDATE incidents_incident SET selected_hospital_id = ? WHERE incident_id = ?',
        ).run(hospital_id, id);
      }

      if (response_status) {
        db.prepare(
          'UPDATE incidents_incident SET response_status = ? WHERE incident_id = ?',
        ).run(response_status, id);

        const milestoneMap: Record<
          ResponseStatus,
          { label: string; ambStatus?: AmbulanceAvailability }
        > = {
          ALERT_RECEIVED: { label: 'Alert received' },
          INCIDENT_REVIEWED: { label: 'Incident reviewed' },
          INCIDENT_VERIFIED: { label: 'Incident verified' },
          AMBULANCE_ASSIGNED: { label: 'Ambulance assigned', ambStatus: 'Assigned' },
          AMBULANCE_EN_ROUTE: { label: 'Ambulance en route', ambStatus: 'En route' },
          ARRIVAL_RECORDED: { label: 'Arrival recorded', ambStatus: 'Arrived' },
        };

        const entry = milestoneMap[response_status];
        if (currentAmbId && entry.ambStatus) {
          const amb = db
            .prepare('SELECT latitude, longitude FROM incidents_ambulance WHERE ambulance_id = ?')
            .get(currentAmbId) as { latitude: number; longitude: number } | undefined;
          let nextLat = amb?.latitude ?? Number(inc.latitude);
          let nextLng = amb?.longitude ?? Number(inc.longitude);
          if (response_status === 'AMBULANCE_EN_ROUTE' && amb) {
            nextLat = Number(((amb.latitude + Number(inc.latitude)) / 2).toFixed(5));
            nextLng = Number(((amb.longitude + Number(inc.longitude)) / 2).toFixed(5));
          } else if (response_status === 'ARRIVAL_RECORDED') {
            nextLat = Number(inc.latitude);
            nextLng = Number(inc.longitude);
          }
          db.prepare(
            'UPDATE incidents_ambulance SET availability = ?, response_status = ?, latitude = ?, longitude = ?, last_updated = ? WHERE ambulance_id = ?',
          ).run(entry.ambStatus, entry.ambStatus, nextLat, nextLng, now, currentAmbId);
        }

        const existingLog = db
          .prepare(
            'SELECT id FROM incidents_responselog WHERE incident_id = ? AND milestone = ?',
          )
          .get(id, entry.label);
        if (!existingLog) {
          insLog.run(
            `LOG-${Date.now().toString().slice(-5)}`,
            id,
            entry.label,
            `Status updated to ${entry.label} by ${actor.username} (demo simulation).`,
            now,
          );
        }
        createNotification(
          `Timeline Update (${id}): ${entry.label}`,
          `${String(inc.location)} updated to '${entry.label}' by ${actor.username}.`,
          'INFO',
          'ALL',
          id,
        );
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json(payload());
  });

  app.post('/api/ambulances/:id/status', (req, res) => {
    const actor = requireRoles(req, res, ['AMBULANCE', 'COORDINATOR', 'ADMIN']);
    if (!actor) return;

    const { id } = req.params;
    const { availability } = req.body as { availability: AmbulanceAvailability };
    if (!['Available', 'Assigned', 'En route', 'Arrived'].includes(availability)) {
      res.status(400).json({ error: 'Invalid availability value.' });
      return;
    }
    const existing = db
      .prepare('SELECT ambulance_id FROM incidents_ambulance WHERE ambulance_id = ?')
      .get(id);
    if (!existing) {
      res.status(404).json({ error: 'Ambulance not found.' });
      return;
    }

    const now = new Date().toISOString();
    if (availability === 'Available') {
      db.prepare(
        "UPDATE incidents_ambulance SET availability = ?, response_status = ?, assigned_incident_id = NULL, last_updated = ? WHERE ambulance_id = ?",
      ).run(availability, availability, now, id);
      db.prepare(
        'UPDATE incidents_incident SET assigned_ambulance_id = NULL WHERE assigned_ambulance_id = ?',
      ).run(id);
    } else {
      db.prepare(
        'UPDATE incidents_ambulance SET availability = ?, response_status = ?, last_updated = ? WHERE ambulance_id = ?',
      ).run(availability, availability, now, id);
    }

    createNotification(
      `Fleet Status: ${id} is ${availability}`,
      `Updated by ${actor.username} (${actor.role}).`,
      'INFO',
      'COORDINATOR',
      null,
    );

    res.json(payload());
  });

  app.post('/api/ai/predict', (req, res) => {
    const { source, event_type, impact_indicator, vehicles_involved, road_type, additional_info } =
      req.body;
    let vehNum: number | null = null;
    if (vehicles_involved !== '' && vehicles_involved !== null && vehicles_involved !== undefined) {
      const parsed = Number(vehicles_involved);
      if (!Number.isInteger(parsed) || parsed <= 0 || parsed > 100) {
        res.status(400).json({ error: 'vehicles_involved must be a positive integer (1-100) or blank.' });
        return;
      }
      vehNum = parsed;
    }
    const result = assessIncidentUrgency({
      source: source || 'PUBLIC_REPORT',
      event_type: event_type || 'Road Collision',
      impact_indicator: impact_indicator || 'UNKNOWN',
      vehicles_involved: vehNum,
      road_type: road_type || 'INTERSECTION',
      additional_info: additional_info || '',
    });
    res.json(result);
  });

  app.get('/api/incidents/:id/hospitals', (req, res) => {
    const inc = db
      .prepare(
        'SELECT latitude, longitude, road_type, category, description, impact_indicator, ai_urgency_suggestion, coordinator_urgency_override FROM incidents_incident WHERE incident_id = ?',
      )
      .get(req.params.id) as
      | {
          latitude: number;
          longitude: number;
          road_type: string;
          category: string;
          description: string;
          impact_indicator: string;
          ai_urgency_suggestion: string;
          coordinator_urgency_override: string | null;
        }
      | undefined;
    if (!inc) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    res.json(computeHospitalRecommendations(inc, queryHospitals()));
  });

  app.get('/api/notifications', (_req, res) => {
    res.json({ notifications: queryNotifications() });
  });

  app.post('/api/notifications/:id/read', (req, res) => {
    if (!requireRoles(req, res, ['COORDINATOR', 'AMBULANCE', 'ADMIN'])) return;
    db.prepare('UPDATE incidents_notification SET is_read = 1 WHERE notification_id = ?').run(
      req.params.id,
    );
    res.json(payload());
  });

  app.post('/api/notifications/read-all', (req, res) => {
    if (!requireRoles(req, res, ['COORDINATOR', 'AMBULANCE', 'ADMIN'])) return;
    db.prepare('UPDATE incidents_notification SET is_read = 1 WHERE is_read = 0').run();
    res.json(payload());
  });

  return app;
}
