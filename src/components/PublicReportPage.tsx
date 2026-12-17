import { useEffect, useState } from 'react';
import { CheckCircle2, Crosshair, MapPin, Mic, Send, Upload, Volume2 } from 'lucide-react';
import { LeafletMap } from './LeafletMap';
import {
  INDIAN_LANGUAGES,
  speakAloud,
  UI_TRANSLATIONS,
  type IndianLanguageCode,
} from '../utils/i18n';

interface PublicReportPageProps {
  lang?: IndianLanguageCode;
  regionCenter?: [number, number];
  onSubmitReport: (payload: {
    reporter_name: string;
    contact_number: string;
    location: string;
    latitude: number;
    longitude: number;
    description: string;
    category: string;
    road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
    vehicles_involved: number | null;
    evidence_image_name?: string;
    evidence_image_url?: string;
  }) => Promise<string | null>;
  onOpenDashboard: () => void;
}

export function PublicReportPage({
  lang = 'en',
  regionCenter = [12.9612, 77.6388],
  onSubmitReport,
  onOpenDashboard,
}: PublicReportPageProps) {
  const t = UI_TRANSLATIONS[lang];
  const langConfig = INDIAN_LANGUAGES.find((l) => l.code === lang) || INDIAN_LANGUAGES[0];

  const [reporterName, setReporterName] = useState('');
  const [contactNumber, setContactNumber] = useState('');
  const [location, setLocation] = useState('');
  const [latitude, setLatitude] = useState(regionCenter[0]);
  const [longitude, setLongitude] = useState(regionCenter[1]);
  const [gpsNotice, setGpsNotice] = useState('');
  const [listening, setListening] = useState(false);

  useEffect(() => {
    setLatitude(regionCenter[0]);
    setLongitude(regionCenter[1]);
  }, [regionCenter[0], regionCenter[1]]);
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Road Collision');
  const [roadType, setRoadType] = useState<'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD'>(
    'INTERSECTION',
  );
  const [vehiclesInvolved, setVehiclesInvolved] = useState<string>('unknown');
  const [imageName, setImageName] = useState('');
  const [imageUrl, setImageUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    if (!location.trim() || !description.trim()) {
      setFormError('Accident location and accident description are required.');
      return;
    }
    setSubmitting(true);
    try {
      const id = await onSubmitReport({
        reporter_name: reporterName.trim(),
        contact_number: contactNumber.trim(),
        location: location.trim(),
        latitude,
        longitude,
        description: description.trim(),
        category,
        road_type: roadType,
        vehicles_involved: vehiclesInvolved === 'unknown' ? null : parseInt(vehiclesInvolved, 10),
        evidence_image_name: imageName || undefined,
        evidence_image_url: imageUrl || undefined,
      });
      if (id) {
        setSubmittedId(id);
        setLocation('');
        setDescription('');
        setReporterName('');
        setContactNumber('');
        setImageName('');
        setImageUrl('');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDetectGps = () => {
    if (!navigator.geolocation) {
      setGpsNotice('GPS unavailable; click on the map to pin location.');
      return;
    }
    setGpsNotice('Detecting GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(5)));
        setLongitude(Number(pos.coords.longitude.toFixed(5)));
        setGpsNotice('Current GPS coordinates filled.');
        if (!location.trim()) {
          setLocation(
            `GPS Pin (${pos.coords.latitude.toFixed(4)}, ${pos.coords.longitude.toFixed(4)})`,
          );
        }
      },
      () => {
        setGpsNotice('Could not read GPS; click the map or enter nearest landmark.');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleVoiceSpeak = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;

    interface SimpleRec {
      lang: string;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onend: (() => void) | null;
      onerror: (() => void) | null;
      start: () => void;
    }
    const rec = new SpeechRec() as SimpleRec;
    rec.lang = langConfig.speechLocale;
    setListening(true);
    rec.onresult = (ev) => {
      const txt = ev.results?.[0]?.[0]?.transcript || '';
      if (txt) setDescription((prev) => (prev ? `${prev} ${txt}` : txt));
      setListening(false);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    rec.start();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            Module 1 — {t.navLabels.public_report}
          </h1>
          <p className="text-xs text-slate-600 mt-0.5">
            Submit a crash report without installing a mobile app. Reporter contact numbers are kept
            private and masked on coordinator dashboards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => speakAloud(t.easyWelcomeVoice, lang)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-900 rounded-lg"
          >
            <Volume2 className="w-4 h-4 text-orange-600" />
            {t.listenAloud}
          </button>
          <button
            type="button"
            onClick={handleDetectGps}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg"
          >
            <Crosshair className="w-4 h-4" />
            {t.useMyGps}
          </button>
        </div>
      </div>

      {gpsNotice && (
        <div className="text-xs text-slate-700 bg-slate-100 border border-slate-200 rounded-lg px-3 py-2">
          {gpsNotice}
        </div>
      )}

      {submittedId && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs text-emerald-900">
          <div className="inline-flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
            <span>
              <strong>Report Submitted:</strong> Unique Incident ID{' '}
              <span className="font-mono font-bold">{submittedId}</span> saved as{' '}
              <span className="font-mono">PUBLIC_REPORT</span> with status{' '}
              <span className="font-mono">PENDING_VERIFICATION</span>.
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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 space-y-4 text-xs"
        >
          {formError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-800 rounded-lg">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Reporter Name (Optional)</span>
              <input
                type="text"
                value={reporterName}
                onChange={(e) => setReporterName(e.target.value)}
                placeholder="Your name"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">
                Contact Number (Optional, Kept Private)
              </span>
              <input
                type="tel"
                value={contactNumber}
                onChange={(e) => setContactNumber(e.target.value)}
                placeholder="Not exposed publicly"
                className="w-full px-3 py-2 border border-slate-300 rounded-lg"
              />
            </label>
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">Accident Location *</span>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g., Silk Board Eastbound Bus Bay or Nearest Landmark"
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Latitude *</span>
              <input
                type="number"
                step="0.00001"
                required
                value={latitude}
                onChange={(e) => setLatitude(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Longitude *</span>
              <input
                type="number"
                step="0.00001"
                required
                value={longitude}
                onChange={(e) => setLongitude(parseFloat(e.target.value) || 0)}
                className="w-full px-3 py-2 font-mono border border-slate-300 rounded-lg"
              />
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Accident Category</span>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option>Road Collision</option>
                <option>Two-Wheeler Skid</option>
                <option>Pedestrian Impact</option>
                <option>Multi-Vehicle Pileup</option>
                <option>Cyclist Fall</option>
              </select>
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
                <option value="INTERSECTION">Intersection</option>
                <option value="HIGHWAY">Highway</option>
                <option value="URBAN_ROAD">Urban Road</option>
              </select>
            </label>

            <label className="space-y-1">
              <span className="font-medium text-slate-700 block">Vehicles Involved</span>
              <select
                value={vehiclesInvolved}
                onChange={(e) => setVehiclesInvolved(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg bg-white"
              >
                <option value="unknown">Unknown</option>
                <option value="1">1</option>
                <option value="2">2</option>
                <option value="3">3</option>
                <option value="4">4+</option>
              </select>
            </label>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-medium text-slate-700">Accident Description *</span>
              <button
                type="button"
                onClick={handleVoiceSpeak}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-800 font-medium"
              >
                <Mic className="w-3.5 h-3.5 text-red-600" />
                {listening ? t.listening : t.speakInstead}
              </button>
            </div>
            <textarea
              rows={3}
              required
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe what you observed or tap Speak Instead of Typing..."
              className="w-full px-3 py-2 border border-slate-300 rounded-lg"
            />
          </div>

          <label className="space-y-1 block">
            <span className="font-medium text-slate-700 block">Upload Image (Optional)</span>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 rounded-lg bg-slate-50 hover:bg-slate-100 cursor-pointer font-medium text-slate-800">
                <Upload className="w-3.5 h-3.5" />
                Choose Photo
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
              <span className="text-slate-500">{imageName || 'No image selected'}</span>
            </div>
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-red-600 hover:bg-red-700 rounded-lg transition-colors"
          >
            <Send className="w-4 h-4" />
            {submitting ? 'Submitting...' : 'Submit Accident Report'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-3">
          <div className="bg-white border border-slate-200 rounded-xl p-4 text-xs text-slate-700 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-orange-600 shrink-0" />
            <span>
              Click anywhere on the map below to set Latitude & Longitude automatically (current:{' '}
              <span className="font-mono font-semibold text-slate-900">
                {latitude}, {longitude}
              </span>
              ).
            </span>
          </div>
          <LeafletMap
            center={[latitude, longitude]}
            pickerCoords={{ lat: latitude, lng: longitude }}
            onPickCoords={(lat, lng) => {
              setLatitude(lat);
              setLongitude(lng);
            }}
            heightClass="h-[420px]"
          />
        </div>
      </div>
    </div>
  );
}
