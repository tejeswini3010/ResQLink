import { useState } from 'react';
import { CheckCircle2, Radio, Send } from 'lucide-react';
import type { CCTVCameraRecord } from '../types/resqlink';

interface VehicleAlertPageProps {
  cameras: CCTVCameraRecord[];
  onSimulateVehicleAlert: (payload: {
    device_identifier: string;
    latitude: number;
    longitude: number;
    impact_event_info: string;
    road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
    vehicles_involved: number;
    location: string;
  }) => Promise<string | null>;
  onOpenDashboard: () => void;
}

export function VehicleAlertPage({
  cameras,
  onSimulateVehicleAlert,
  onOpenDashboard,
}: VehicleAlertPageProps) {
  const [deviceId, setDeviceId] = useState('DEMO-VEH-404');
  const [latitude, setLatitude] = useState(13.0358);
  const [longitude, setLongitude] = useState(77.597);
  const [location, setLocation] = useState('Hebbal Flyover Northbound (NH-44)');
  const [roadType, setRoadType] = useState<'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD'>('HIGHWAY');
  const [vehiclesInvolved, setVehiclesInvolved] = useState(2);
  const [impactInfo, setImpactInfo] = useState('Simulated 7.1G longitudinal impact & airbag trigger');
  const [eventTime, setEventTime] = useState(new Date().toISOString());
  const [status, setStatus] = useState<'READY' | 'TRANSMITTING' | 'TRANSMITTED'>('READY');
  const [createdId, setCreatedId] = useState<string | null>(null);

  const handleSimulate = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatus('TRANSMITTING');
    const nowIso = new Date().toISOString();
    setEventTime(nowIso);
    const id = await onSimulateVehicleAlert({
      device_identifier: deviceId.trim(),
      latitude,
      longitude,
      impact_event_info: impactInfo.trim(),
      road_type: roadType,
      vehicles_involved: vehiclesInvolved,
      location: location.trim(),
    });
    if (id) {
      setCreatedId(id);
      setStatus('TRANSMITTED');
    } else {
      setStatus('READY');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Module 3 — Simulated Vehicle / Mobile Crash Alert
        </h1>
        <p className="text-xs text-slate-600 mt-0.5">
          Test simulated telemetry crash payloads routed directly to the centralized incident
          management system.
        </p>
      </div>

      <div className="p-3.5 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-950">
        <strong>SIMULATED INTEGRATION NOTICE:</strong> All telemetry events generated here are
        marked <span className="font-mono font-semibold">SIMULATED</span> and{' '}
        <span className="font-mono font-semibold">VEHICLE_ALERT</span>. No real smartphone sensor
        or vehicle manufacturer API is connected.
      </div>

      {createdId && status === 'TRANSMITTED' && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>
              <strong>Alert Transmitted (SIMULATED):</strong> Incident{' '}
              <span className="font-mono font-bold">{createdId}</span> created with source{' '}
              <span className="font-mono">VEHICLE_ALERT</span>.
            </span>
          </div>
          <button
            type="button"
            onClick={onOpenDashboard}
            className="px-3 py-1.5 bg-slate-900 text-white rounded-lg font-medium whitespace-nowrap"
          >
            View on Dashboard
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleSimulate}
          className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">
                Device / Vehicle Identifier (Demo ID)
              </span>
              <input
                type="text"
                required
                value={deviceId}
                onChange={(e) => setDeviceId(e.target.value)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Preset Corridor Coordinates</span>
              <select
                onChange={(e) => {
                  const cam = cameras.find((c) => c.camera_id === e.target.value);
                  if (cam) {
                    setLatitude(cam.latitude);
                    setLongitude(cam.longitude);
                    setLocation(cam.location);
                    setRoadType(cam.road_type);
                  }
                }}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                {cameras.map((c) => (
                  <option key={c.camera_id} value={c.camera_id}>
                    {c.location}
                  </option>
                ))}
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Latitude</span>
              <input
                type="number"
                step="0.0001"
                value={latitude}
                onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Longitude</span>
              <input
                type="number"
                step="0.0001"
                value={longitude}
                onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Road Type</span>
              <select
                value={roadType}
                onChange={(e) =>
                  setRoadType(e.target.value as 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD')
                }
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="HIGHWAY">HIGHWAY</option>
                <option value="INTERSECTION">INTERSECTION</option>
                <option value="URBAN_ROAD">URBAN_ROAD</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Vehicles Involved</span>
              <input
                type="number"
                min={1}
                max={10}
                value={vehiclesInvolved}
                onChange={(e) => setVehiclesInvolved(parseInt(e.target.value, 10) || 1)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">Location Label</span>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </label>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">Impact-Event Information</span>
            <input
              type="text"
              required
              value={impactInfo}
              onChange={(e) => setImpactInfo(e.target.value)}
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </label>

          <button
            type="submit"
            disabled={status === 'TRANSMITTING'}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
            {status === 'TRANSMITTING' ? 'Transmitting...' : 'Simulate Crash Alert'}
          </button>
        </form>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-900">Alert Transmission Status</span>
            <Radio className="w-4 h-4 text-orange-600" />
          </div>

          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-500">Transmission State</span>
              <span className="font-mono font-semibold text-slate-900">{status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Event Timestamp</span>
              <span className="font-mono text-slate-700">{eventTime}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Source Tag</span>
              <span className="font-mono text-slate-900">VEHICLE_ALERT (SIMULATED)</span>
            </div>
          </div>

          <pre className="p-3 bg-slate-900 text-slate-100 rounded-lg font-mono text-[11px] overflow-x-auto leading-relaxed">
            {JSON.stringify(
              {
                simulated: true,
                source: 'VEHICLE_ALERT',
                device_identifier: deviceId,
                latitude,
                longitude,
                impact_event_info: impactInfo,
                timestamp: eventTime,
              },
              null,
              2,
            )}
          </pre>
        </div>
      </div>
    </div>
  );
}
