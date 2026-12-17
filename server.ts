import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { INDIA_REGIONS, type IndiaRegionId } from './src/data/indiaRegions';
import {
  assessIncidentUrgency,
  evaluateUrgencyTestSet,
  haversineKm,
} from './src/utils/mlModels';
import type {
  AIUrgencyResult,
  AmbulanceAvailability,
  AmbulanceRecord,
  CCTVCameraRecord,
  HospitalRecord,
  IncidentRecord,
  IncidentSourceType,
  ResponseLogItem,
  ResponseStatus,
  UrgencyPriority,
  VerificationStatus,
} from './src/types/resqlink';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;
const DB_PATH = path.resolve(__dirname, 'resqlink_poc.sqlite3');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');

function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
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
  `);
}

function seedRegionSqlite(regionId: IndiaRegionId = 'bengaluru') {
  const region = INDIA_REGIONS[regionId] || INDIA_REGIONS.bengaluru;

  db.exec('BEGIN');
  try {
    db.exec(`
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
        is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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

  return incRows.map((r) => ({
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
    is_simulated: Boolean(r.is_simulated),
    is_demo: Boolean(r.is_demo),
    timestamp: String(r.timestamp),
    response_logs: logsByInc.get(String(r.incident_id)) || [],
  }));
}

function payload() {
  const regionId = getActiveRegionId();
  const region = INDIA_REGIONS[regionId];
  return {
    region_id: region.id,
    center: region.center,
    regions: Object.values(INDIA_REGIONS).map((r) => ({
      id: r.id,
      label: r.label,
      state: r.state,
      center: r.center,
    })),
    incidents: queryIncidents(),
    ambulances: queryAmbulances(),
    hospitals: queryHospitals(),
    cameras: queryCameras(),
    ai_metrics: evaluateUrgencyTestSet(),
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/dashboard', (_req, res) => {
    res.json(payload());
  });

  app.post('/api/reset', (req, res) => {
    const requested = (req.body as { regionId?: IndiaRegionId } | undefined)?.regionId;
    seedRegionSqlite(requested || getActiveRegionId());
    res.json(payload());
  });

  // Channel 1: Public Accident Reporting -> Unified SQLite Incident Table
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
    const lat = Number(latitude) || region.center[0];
    const lng = Number(longitude) || region.center[1];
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
    const id = `INC-${Date.now().toString().slice(-5)}`;

    db.prepare(`
      INSERT INTO incidents_incident (
        incident_id, source, location, latitude, longitude, description, category, road_type,
        vehicles_involved, impact_indicator, reporter_name, reporter_contact,
        evidence_image_name, evidence_image_url, camera_id, device_identifier,
        ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
        verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
        is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      'PUBLIC_REPORT',
      location.trim(),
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
      evidence_image_url || null,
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

    res.status(201).json({ created_id: id, ...payload() });
  });

  // Channel 2: Simulated Vehicle / Mobile Crash Alert -> Unified SQLite Incident + VehicleAlert Tables
  app.post('/api/alerts/vehicle', (req, res) => {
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
    const id = `INC-${Date.now().toString().slice(-5)}`;
    const alertId = `VAL-${Date.now().toString().slice(-5)}`;

    db.exec('BEGIN');
    try {
      db.prepare(`
        INSERT INTO incidents_incident (
          incident_id, source, location, latitude, longitude, description, category, road_type,
          vehicles_involved, impact_indicator, reporter_name, reporter_contact,
          evidence_image_name, evidence_image_url, camera_id, device_identifier,
          ai_urgency_suggestion, ai_analysis_json, coordinator_urgency_override,
          verification_status, response_status, assigned_ambulance_id, selected_hospital_id,
          is_simulated, is_demo, timestamp
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
        `SIMULATED vehicle/mobile crash alert transmitted from ${devId}.`,
        now,
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.status(201).json({ created_id: id, ...payload() });
  });

  // Channel 3: AI-Assisted CCTV Detection Suspected Alert -> Unified SQLite Incident Table
  app.post('/api/cctv/detect', (req, res) => {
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
    const id = `INC-${Date.now().toString().slice(-5)}`;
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
        is_simulated, is_demo, timestamp
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
      `Suspected visual event flagged at ${cam.camera_id} (${cam.location}).`,
      now,
    );

    res.status(201).json({ created_id: id, ...payload() });
  });

  // Coordinator Verification & Human Urgency Override
  app.post('/api/incidents/:id/verify', (req, res) => {
    const { id } = req.params;
    const { decision, notes, urgency_override } = req.body as {
      decision: VerificationStatus;
      notes?: string;
      urgency_override?: UrgencyPriority | null;
    };

    const existing = db
      .prepare('SELECT incident_id FROM incidents_incident WHERE incident_id = ?')
      .get(id);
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
          notes?.trim() || 'Reviewed by authorized coordinator.',
          now,
        );
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}B`,
          id,
          'Incident verified',
          urgency_override
            ? `Verified; coordinator set urgency to ${urgency_override}.`
            : 'Verified for emergency coordination.',
          now,
        );
      } else {
        insLog.run(
          `LOG-${Date.now().toString().slice(-5)}`,
          id,
          'Incident reviewed',
          notes?.trim() || 'Marked as false alert / rejected by coordinator.',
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

  // Sample Ambulance & Hospital Coordination + 6-Stage Timeline
  app.post('/api/incidents/:id/response', (req, res) => {
    const { id } = req.params;
    const { ambulance_id, hospital_id, response_status } = req.body as {
      ambulance_id?: string;
      hospital_id?: string;
      response_status?: ResponseStatus;
    };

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
            `Sample ambulance ${ambulance_id} assigned (demo simulation only).`,
            now,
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
            `Simulated status updated to ${entry.label}.`,
            now,
          );
        }
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    res.json(payload());
  });

  // Update sample ambulance status directly
  app.post('/api/ambulances/:id/status', (req, res) => {
    const { id } = req.params;
    const { availability } = req.body as { availability: AmbulanceAvailability };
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

    res.json(payload());
  });

  // Live Urgency Classifier Sandbox
  app.post('/api/ai/predict', (req, res) => {
    const { source, event_type, impact_indicator, vehicles_involved, road_type, additional_info } =
      req.body;
    const result = assessIncidentUrgency({
      source: source || 'PUBLIC_REPORT',
      event_type: event_type || 'Road Collision',
      impact_indicator: impact_indicator || 'UNKNOWN',
      vehicles_involved:
        vehicles_involved === '' || vehicles_involved === null || vehicles_involved === undefined
          ? null
          : Number(vehicles_involved),
      road_type: road_type || 'INTERSECTION',
      additional_info: additional_info || '',
    });
    res.json(result);
  });

  // Distance-ranked Sample Hospitals from SQLite
  app.get('/api/incidents/:id/hospitals', (req, res) => {
    const inc = db
      .prepare('SELECT latitude, longitude FROM incidents_incident WHERE incident_id = ?')
      .get(req.params.id) as { latitude: number; longitude: number } | undefined;
    if (!inc) {
      res.status(404).json({ error: 'Incident not found.' });
      return;
    }
    const list = queryHospitals()
      .map((h) => ({
        ...h,
        distance_km: haversineKm(inc.latitude, inc.longitude, h.latitude, h.longitude),
        disclaimer: 'Sample facility directory only; not live bed or ED availability.',
      }))
      .sort((a, b) => a.distance_km - b.distance_km);
    res.json(list);
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ResQLink AI SQLite server listening on http://localhost:${PORT} (DB: ${DB_PATH})`);
  });
}

startServer();
