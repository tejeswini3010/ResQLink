import { useState } from 'react';
import {
  AlertCircle,
  Bike,
  Bus,
  Camera,
  Car,
  CheckCircle2,
  Footprints,
  HeartPulse,
  HelpCircle,
  MapPin,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  INDIAN_LANGUAGES,
  speakAloud,
  stopSpeaking,
  UI_TRANSLATIONS,
  type IndianLanguageCode,
} from '../utils/i18n';
import type { IncidentRecord } from '../types/resqlink';

interface EasyCitizenPageProps {
  lang: IndianLanguageCode;
  regionLabel: string;
  regionCenter: [number, number];
  incidents: IncidentRecord[];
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
    impact_indicator?: string;
    evidence_image_name?: string;
    evidence_image_url?: string;
  }) => Promise<string | null>;
}

type VehicleChoice = 'bike' | 'car' | 'walk' | 'bus';
type HurtChoice = 'hurt' | 'unconscious' | 'unsure' | 'no_hurt';

export function EasyCitizenPage({
  lang,
  regionLabel,
  regionCenter,
  incidents,
  onSubmitReport,
}: EasyCitizenPageProps) {
  const t = UI_TRANSLATIONS[lang];
  const langConfig = INDIAN_LANGUAGES.find((l) => l.code === lang) || INDIAN_LANGUAGES[0];

  const [vehicleChoice, setVehicleChoice] = useState<VehicleChoice>('bike');
  const [hurtChoice, setHurtChoice] = useState<HurtChoice>('hurt');
  const [gpsStatus, setGpsStatus] = useState<'idle' | 'loading' | 'ready' | 'fallback'>('idle');
  const [latitude, setLatitude] = useState<number>(regionCenter[0]);
  const [longitude, setLongitude] = useState<number>(regionCenter[1]);
  const [landmark, setLandmark] = useState('');
  const [phone, setPhone] = useState('');
  const [imageName, setImageName] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const [speaking, setSpeaking] = useState(false);
  const [listening, setListening] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedId, setSubmittedId] = useState<string | null>(null);

  const toggleWelcomeVoice = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
    } else {
      setSpeaking(true);
      speakAloud(t.easyWelcomeVoice, lang, () => setSpeaking(false));
    }
  };

  const handleGetGps = () => {
    if (!navigator.geolocation) {
      setLatitude(regionCenter[0]);
      setLongitude(regionCenter[1]);
      setGpsStatus('fallback');
      return;
    }
    setGpsStatus('loading');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatitude(Number(pos.coords.latitude.toFixed(5)));
        setLongitude(Number(pos.coords.longitude.toFixed(5)));
        setGpsStatus('ready');
      },
      () => {
        setLatitude(regionCenter[0]);
        setLongitude(regionCenter[1]);
        setGpsStatus('fallback');
      },
      { enableHighAccuracy: true, timeout: 8000 },
    );
  };

  const handleVoiceDictation = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;

    if (!SpeechRec) {
      speakAloud(t.placeHint, lang);
      return;
    }

    interface SimpleRecognition {
      lang: string;
      interimResults: boolean;
      maxAlternatives: number;
      onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
      onerror: (() => void) | null;
      onend: (() => void) | null;
      start: () => void;
    }

    const recognition = new SpeechRec() as SimpleRecognition;
    recognition.lang = langConfig.speechLocale;
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    setListening(true);

    recognition.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      if (spoken) {
        setLandmark((prev) => (prev ? `${prev} · ${spoken}` : spoken));
      }
      setListening(false);
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);
    recognition.start();
  };

  const handlePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImageName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setImageUrl(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const handleSend = async () => {
    setSubmitting(true);
    try {
      const categoryMap: Record<VehicleChoice, string> = {
        bike: 'Two-Wheeler Skid',
        car: 'Road Collision',
        walk: 'Pedestrian Impact',
        bus: 'Multi-Vehicle Pileup',
      };
      const impactMap: Record<HurtChoice, string> = {
        hurt: 'INJURY_REPORTED',
        unconscious: 'UNCONSCIOUS_REPORTED',
        unsure: 'UNKNOWN',
        no_hurt: 'NO_INJURY',
      };
      const hurtSummary: Record<HurtChoice, string> = {
        hurt: 'People injured / bleeding reported via Easy Help Mode.',
        unconscious: 'Unconscious person reported via Easy Help Mode.',
        unsure: 'Injury status unsure — reported via Easy Help Mode.',
        no_hurt: 'No injury reported, road obstruction via Easy Help Mode.',
      };

      const lat = gpsStatus === 'ready' ? latitude : regionCenter[0];
      const lng = gpsStatus === 'ready' ? longitude : regionCenter[1];
      const locText =
        landmark.trim() ||
        (gpsStatus === 'ready'
          ? `GPS Location (${lat.toFixed(4)}, ${lng.toFixed(4)})`
          : `Near ${regionLabel}`);

      const id = await onSubmitReport({
        reporter_name: 'Public Citizen (Easy Mode)',
        contact_number: phone.trim(),
        location: locText,
        latitude: lat,
        longitude: lng,
        description: `${categoryMap[vehicleChoice]} — ${hurtSummary[hurtChoice]}${
          landmark.trim() ? ` Landmark: ${landmark.trim()}` : ''
        }`,
        category: categoryMap[vehicleChoice],
        road_type: vehicleChoice === 'bus' ? 'HIGHWAY' : 'INTERSECTION',
        vehicles_involved: vehicleChoice === 'bus' ? 3 : 1,
        impact_indicator: impactMap[hurtChoice],
        evidence_image_name: imageName || undefined,
        evidence_image_url: imageUrl || undefined,
      });

      if (id) {
        setSubmittedId(id);
        speakAloud(t.helpSentVoice, lang);
      }
    } finally {
      setSubmitting(false);
    }
  };

  const trackedIncident = submittedId
    ? incidents.find((i) => i.incident_id === submittedId)
    : null;

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Direct India Emergency Helplines + Voice Help Bar */}
      <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold">{t.easyTitle}</h1>
            <p className="text-sm text-slate-300 mt-1">{t.easySubtitle}</p>
          </div>
          <button
            type="button"
            onClick={toggleWelcomeVoice}
            className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-sm shadow-sm whitespace-nowrap shrink-0"
          >
            {speaking ? <VolumeX className="w-5 h-5" /> : <Volume2 className="w-5 h-5" />}
            {speaking ? t.stopVoice : t.listenAloud}
          </button>
        </div>

        {/* One-Tap India Emergency Dial Buttons */}
        <div className="border-t border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-300 mb-2.5">
            {t.callEmergencyBanner}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <a
              href="tel:112"
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm"
            >
              <PhoneCall className="w-4 h-4" />
              {t.call112}
            </a>
            <a
              href="tel:108"
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-sm"
            >
              <PhoneCall className="w-4 h-4" />
              {t.call108}
            </a>
            <a
              href="tel:1033"
              className="flex items-center justify-center gap-2 py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-sm border border-slate-700"
            >
              <PhoneCall className="w-4 h-4" />
              {t.call1033}
            </a>
          </div>
        </div>
      </div>

      {submittedId ? (
        <div className="bg-white border-2 border-emerald-600 rounded-2xl p-6 space-y-5 text-center">
          <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-10 h-10" />
          </div>
          <div>
            <h2 className="text-2xl font-bold text-slate-900">{t.helpSentTitle}</h2>
            <p className="text-sm text-slate-600 mt-1">
              Incident ID:{' '}
              <span className="font-mono font-bold text-slate-900">{submittedId}</span>
            </p>
          </div>

          {/* Visual 3-step live tracker */}
          <div className="grid grid-cols-3 gap-3 text-xs sm:text-sm max-w-xl mx-auto">
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 font-semibold text-emerald-900">
              1. Alert Sent ✓
            </div>
            <div
              className={`p-3 rounded-xl border font-semibold ${
                trackedIncident?.verification_status === 'VERIFIED'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              2. Team Checking
            </div>
            <div
              className={`p-3 rounded-xl border font-semibold ${
                trackedIncident?.assigned_ambulance_id
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-slate-50 border-slate-200 text-slate-600'
              }`}
            >
              3. Ambulance Help
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setSubmittedId(null);
              setLandmark('');
              setImageName('');
              setImageUrl('');
            }}
            className="px-6 py-3.5 rounded-xl bg-slate-900 text-white font-bold text-sm hover:bg-slate-800"
          >
            {t.sendAnother}
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* STEP 1: PICTURE CHOICE — WHAT CRASHED */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{t.step1Title}</h2>
              <button
                type="button"
                onClick={() => speakAloud(t.step1Title, lang)}
                aria-label="Read step 1 aloud"
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { id: 'bike' as VehicleChoice, label: t.vehBike, icon: Bike },
                { id: 'car' as VehicleChoice, label: t.vehCar, icon: Car },
                { id: 'walk' as VehicleChoice, label: t.vehWalk, icon: Footprints },
                { id: 'bus' as VehicleChoice, label: t.vehBus, icon: Bus },
              ].map((item) => {
                const Icon = item.icon;
                const active = vehicleChoice === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setVehicleChoice(item.id)}
                    className={`min-h-[112px] p-4 rounded-2xl border-2 flex flex-col items-center justify-center gap-2.5 text-center transition-colors ${
                      active
                        ? 'bg-slate-900 text-white border-slate-900'
                        : 'bg-slate-50 text-slate-900 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <Icon className={`w-10 h-10 ${active ? 'text-orange-400' : 'text-slate-700'}`} />
                    <span className="text-sm font-bold leading-snug">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 2: COLOR-CODED INJURY STATUS */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{t.step2Title}</h2>
              <button
                type="button"
                onClick={() => speakAloud(t.step2Title, lang)}
                aria-label="Read step 2 aloud"
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {[
                {
                  id: 'hurt' as HurtChoice,
                  label: t.hurtYes,
                  icon: HeartPulse,
                  selectedStyle: 'bg-red-600 text-white border-red-700',
                  idleStyle: 'bg-red-50 text-red-900 border-red-200 hover:bg-red-100',
                },
                {
                  id: 'unconscious' as HurtChoice,
                  label: t.hurtUnconscious,
                  icon: AlertCircle,
                  selectedStyle: 'bg-slate-900 text-white border-slate-900',
                  idleStyle: 'bg-orange-50 text-orange-950 border-orange-200 hover:bg-orange-100',
                },
                {
                  id: 'unsure' as HurtChoice,
                  label: t.hurtUnsure,
                  icon: HelpCircle,
                  selectedStyle: 'bg-orange-600 text-white border-orange-700',
                  idleStyle: 'bg-amber-50 text-amber-950 border-amber-200 hover:bg-amber-100',
                },
                {
                  id: 'no_hurt' as HurtChoice,
                  label: t.hurtNo,
                  icon: ShieldCheck,
                  selectedStyle: 'bg-emerald-700 text-white border-emerald-800',
                  idleStyle: 'bg-emerald-50 text-emerald-950 border-emerald-200 hover:bg-emerald-100',
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = hurtChoice === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setHurtChoice(opt.id)}
                    className={`min-h-[72px] px-5 py-4 rounded-2xl border-2 flex items-center gap-3.5 text-left transition-colors ${
                      active ? opt.selectedStyle : opt.idleStyle
                    }`}
                  >
                    <Icon className="w-8 h-8 shrink-0" />
                    <span className="text-base font-bold">{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* STEP 3: ONE-TAP GPS + VOICE + PHOTO + SEND */}
          <section className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-slate-900">{t.step3Title}</h2>
              <button
                type="button"
                onClick={() => speakAloud(t.step3Title, lang)}
                aria-label="Read step 3 aloud"
                className="p-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800"
              >
                <Volume2 className="w-5 h-5" />
              </button>
            </div>

            {/* GPS Button */}
            <button
              type="button"
              onClick={handleGetGps}
              className={`w-full min-h-[60px] px-5 py-4 rounded-2xl border-2 flex items-center justify-center gap-3 text-base font-bold transition-colors ${
                gpsStatus === 'ready'
                  ? 'bg-emerald-700 text-white border-emerald-800'
                  : 'bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100'
              }`}
            >
              <MapPin className="w-6 h-6 shrink-0" />
              {gpsStatus === 'loading'
                ? t.gpsLoading
                : gpsStatus === 'ready'
                  ? `${t.gpsReady} (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`
                  : gpsStatus === 'fallback'
                    ? `${t.gpsReady}: ${regionLabel}`
                    : t.useMyGps}
            </button>

            {/* Voice or Optional Landmark + Photo + Phone */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleVoiceDictation}
                className={`min-h-[54px] px-4 py-3 rounded-xl border-2 flex items-center justify-center gap-2 text-sm font-bold ${
                  listening
                    ? 'bg-red-600 text-white border-red-700'
                    : 'bg-slate-100 text-slate-900 border-slate-300 hover:bg-slate-200'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5 text-red-600" />}
                {listening ? t.listening : t.speakInstead}
              </button>

              <label className="min-h-[54px] px-4 py-3 rounded-xl border-2 border-slate-300 bg-slate-100 hover:bg-slate-200 flex items-center justify-center gap-2 text-sm font-bold text-slate-900 cursor-pointer">
                <Camera className="w-5 h-5 text-slate-700" />
                <span>{imageName || t.addPhotoOptional}</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handlePhoto}
                  className="hidden"
                />
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <input
                type="text"
                value={landmark}
                onChange={(e) => setLandmark(e.target.value)}
                placeholder={t.placeHint}
                className="w-full px-4 py-3.5 border border-slate-300 rounded-xl bg-white"
              />
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={t.phoneOptional}
                className="w-full px-4 py-3.5 border border-slate-300 rounded-xl bg-white"
              />
            </div>

            <button
              type="button"
              disabled={submitting}
              onClick={handleSend}
              className="w-full min-h-[68px] px-6 py-4 rounded-2xl bg-red-600 hover:bg-red-700 text-white text-lg font-extrabold flex items-center justify-center gap-3 shadow-sm disabled:opacity-50"
            >
              <Send className="w-6 h-6" />
              {submitting ? t.sending : t.sendHelpNow}
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
