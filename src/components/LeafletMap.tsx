import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import type {
  AmbulanceRecord,
  CCTVCameraRecord,
  HospitalRecord,
  IncidentRecord,
} from '../types/resqlink';

interface LeafletMapProps {
  incidents?: IncidentRecord[];
  ambulances?: AmbulanceRecord[];
  hospitals?: HospitalRecord[];
  cameras?: CCTVCameraRecord[];
  selectedIncidentId?: string;
  onSelectIncident?: (id: string) => void;
  pickerCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (lat: number, lng: number) => void;
  center?: [number, number];
  heightClass?: string;
}

export function LeafletMap({
  incidents = [],
  ambulances = [],
  hospitals = [],
  cameras = [],
  selectedIncidentId = '',
  onSelectIncident,
  pickerCoords = null,
  onPickCoords,
  center,
  heightClass = 'h-[380px]',
}: LeafletMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileRef = useRef<L.Layer | null>(null);
  const markersRef = useRef<L.LayerGroup | null>(null);
  const [tileMode, setTileMode] = useState<'osm' | 'grid'>('osm');

  const buildGridLayer = () => {
    const Grid = L.GridLayer.extend({
      createTile(coords: L.Coords) {
        const tile = document.createElement('canvas');
        const size = this.getTileSize();
        tile.width = size.x;
        tile.height = size.y;
        const ctx = tile.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#F8FAFC';
          ctx.fillRect(0, 0, size.x, size.y);
          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 1;
          for (let i = 0; i <= size.x; i += 64) {
            ctx.beginPath();
            ctx.moveTo(i, 0);
            ctx.lineTo(i, size.y);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(0, i);
            ctx.lineTo(size.x, i);
            ctx.stroke();
          }
          ctx.fillStyle = '#94A3B8';
          ctx.font = '10px JetBrains Mono, monospace';
          ctx.fillText(`SECTOR ${coords.z}:${coords.x},${coords.y}`, 8, 16);
        }
        return tile;
      },
    });
    return new (Grid as unknown as { new (): L.GridLayer })();
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current, {
      center: center || [12.961, 77.638],
      zoom: 12,
      attributionControl: true,
    });
    const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    });
    osm.addTo(map);
    tileRef.current = osm;
    markersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !center) return;
    map.setView(center, 12, { animate: true });
  }, [center?.[0], center?.[1]]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e: L.LeafletMouseEvent) => {
      if (onPickCoords) {
        onPickCoords(Number(e.latlng.lat.toFixed(5)), Number(e.latlng.lng.toFixed(5)));
      }
    };
    map.on('click', handler);
    return () => {
      map.off('click', handler);
    };
  }, [onPickCoords]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileRef.current) map.removeLayer(tileRef.current);
    if (tileMode === 'osm') {
      const osm = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19,
      });
      osm.addTo(map);
      tileRef.current = osm;
    } else {
      const grid = buildGridLayer();
      grid.addTo(map);
      tileRef.current = grid;
    }
  }, [tileMode]);

  useEffect(() => {
    const group = markersRef.current;
    if (!group) return;
    group.clearLayers();

    // Cameras
    cameras.forEach((cam) => {
      const m = L.circleMarker([cam.latitude, cam.longitude], {
        radius: 5,
        color: '#0284C7',
        fillColor: '#E0F2FE',
        fillOpacity: 1,
        weight: 2,
      });
      m.bindTooltip(`CCTV ${cam.camera_id} · ${cam.location}`);
      m.addTo(group);
    });

    // Hospitals
    hospitals.forEach((h) => {
      const icon = L.divIcon({
        className: 'resq-hosp-marker',
        html: `<div style="background:#0F172A;color:#FFFFFF;border:2px solid #FFFFFF;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.25);">H · ${h.hospital_id.replace('HOSP-DEMO-', 'H')}</div>`,
        iconSize: [56, 22],
        iconAnchor: [28, 11],
      });
      const m = L.marker([h.latitude, h.longitude], { icon });
      m.bindPopup(
        `<div style="font-size:12px;"><strong>${h.name}</strong><br/>${h.location}<br/>Contact: ${h.contact_number}<br/><em>Sample directory (not live beds)</em></div>`,
      );
      m.addTo(group);
    });

    // Ambulances
    ambulances.forEach((a) => {
      const bg =
        a.availability === 'Available'
          ? '#16A34A'
          : a.availability === 'En route'
            ? '#EA580C'
            : '#0284C7';
      const icon = L.divIcon({
        className: 'resq-amb-marker',
        html: `<div style="background:${bg};color:#FFFFFF;border:2px solid #FFFFFF;border-radius:6px;padding:2px 6px;font-size:10px;font-weight:600;white-space:nowrap;box-shadow:0 1px 4px rgba(0,0,0,0.25);">${a.ambulance_id.replace('AMB-DEMO-', 'AMB-')}</div>`,
        iconSize: [68, 22],
        iconAnchor: [34, 11],
      });
      const m = L.marker([a.latitude, a.longitude], { icon });
      m.bindTooltip(`${a.ambulance_id} (Demo) · ${a.availability}`);
      m.addTo(group);
    });

    // Incidents (Distinct Suspected vs Verified markers)
    incidents.forEach((inc) => {
      if (inc.verification_status === 'REJECTED') return;
      const isSelected = inc.incident_id === selectedIncidentId;
      const isVerified = inc.verification_status === 'VERIFIED';
      const fill = isVerified ? '#DC2626' : '#EA580C';

      if (isSelected) {
        L.circle([inc.latitude, inc.longitude], {
          radius: 420,
          color: fill,
          fillColor: fill,
          fillOpacity: 0.12,
          weight: 1.5,
          dashArray: '4,4',
        }).addTo(group);
      }

      const icon = L.divIcon({
        className: 'resq-inc-marker',
        html: `<div style="background:${fill};color:#FFFFFF;border:2px solid #FFFFFF;border-radius:9999px;padding:2px 7px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${
          isVerified ? 'VERIFIED' : 'SUSPECTED'
        }</div>`,
        iconSize: [78, 22],
        iconAnchor: [39, 11],
      });

      const m = L.marker([inc.latitude, inc.longitude], { icon });
      m.bindTooltip(`${inc.incident_id} · ${inc.source} · ${inc.location}`);
      if (onSelectIncident) {
        m.on('click', () => onSelectIncident(inc.incident_id));
      }
      m.addTo(group);
    });

    // Location picker pin
    if (pickerCoords) {
      const pickIcon = L.divIcon({
        className: 'resq-pick-marker',
        html: `<div style="background:#EA580C;color:#FFFFFF;border:2px solid #FFFFFF;border-radius:9999px;padding:2px 8px;font-size:10px;font-weight:700;white-space:nowrap;box-shadow:0 2px 6px rgba(0,0,0,0.3);">Selected Pin</div>`,
        iconSize: [80, 22],
        iconAnchor: [40, 11],
      });
      L.marker([pickerCoords.lat, pickerCoords.lng], { icon: pickIcon }).addTo(group);
    }
  }, [incidents, ambulances, hospitals, cameras, selectedIncidentId, pickerCoords, onSelectIncident]);

  return (
    <div className="border border-slate-200 rounded-xl overflow-hidden bg-white">
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 border-b border-slate-200 bg-slate-50 text-xs">
        <div className="flex flex-wrap items-center gap-3 text-slate-600">
          <span className="font-semibold text-slate-900">Leaflet + OpenStreetMap</span>
          <span aria-hidden="true">·</span>
          <span>Orange: Suspected</span>
          <span>Red: Verified</span>
          <span>Green: Sample Ambulance</span>
          <span>Navy H: Sample Hospital</span>
          <span>Blue: CCTV</span>
        </div>
        <div className="flex items-center gap-1 p-0.5 bg-slate-200/70 rounded-lg">
          <button
            type="button"
            onClick={() => setTileMode('osm')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              tileMode === 'osm' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            OpenStreetMap
          </button>
          <button
            type="button"
            onClick={() => setTileMode('grid')}
            className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap ${
              tileMode === 'grid' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
            }`}
          >
            Offline Grid
          </button>
        </div>
      </div>
      <div ref={containerRef} className={`w-full ${heightClass} bg-slate-100`} />
    </div>
  );
}
