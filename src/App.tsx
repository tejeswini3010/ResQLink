/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  Ambulance,
  Bell,
  BrainCircuit,
  Building2,
  Camera,
  CheckCheck,
  ClipboardCheck,
  FilePlus2,
  Globe,
  HandHelping,
  Info,
  Languages,
  LayoutDashboard,
  LogIn,
  Map,
  Menu,
  Radio,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Type,
  X,
} from 'lucide-react';
import { EasyCitizenPage } from './components/EasyCitizenPage';
import { DashboardPage } from './components/DashboardPage';
import { PublicReportPage } from './components/PublicReportPage';
import { CctvMonitoringPage } from './components/CctvMonitoringPage';
import { VehicleAlertPage } from './components/VehicleAlertPage';
import { IncidentManagementPage } from './components/IncidentManagementPage';
import { AiAnalysisPage } from './components/AiAnalysisPage';
import { AmbulanceCoordinationPage } from './components/AmbulanceCoordinationPage';
import { HospitalInformationPage } from './components/HospitalInformationPage';
import { IncidentMapPage } from './components/IncidentMapPage';
import { AboutProjectPage } from './components/AboutProjectPage';
import { AuthRoleModal } from './components/AuthRoleModal';
import { apiUrl } from './utils/api';
import {
  INDIAN_LANGUAGES,
  UI_TRANSLATIONS,
  type IndianLanguageCode,
} from './utils/i18n';
import type {
  AmbulanceAvailability,
  AmbulanceRecord,
  AnalyticsSummary,
  CCTVCameraRecord,
  HospitalRecord,
  IncidentRecord,
  ModelMetricSummary,
  NotificationRecord,
  ResponseStatus,
  UrgencyPriority,
  UserProfile,
  UserRole,
} from './types/resqlink';

type PageId =
  | 'easy_help'
  | 'dashboard'
  | 'public_report'
  | 'cctv_monitoring'
  | 'vehicle_alert'
  | 'incident_management'
  | 'ai_analysis'
  | 'ambulance_coordination'
  | 'hospital_information'
  | 'incident_map'
  | 'about_project';

interface RegionSummary {
  id: string;
  label: string;
  state: string;
  center: [number, number];
}

interface DashboardPayload {
  region_id?: string;
  center?: [number, number];
  regions?: RegionSummary[];
  incidents: IncidentRecord[];
  ambulances: AmbulanceRecord[];
  hospitals: HospitalRecord[];
  cameras: CCTVCameraRecord[];
  notifications?: NotificationRecord[];
  analytics?: AnalyticsSummary;
  ai_metrics: ModelMetricSummary[];
}

interface AuthMePayload {
  authenticated: boolean;
  user: UserProfile | null;
  effective_role: UserRole;
  admin_claimed: boolean;
  env_admin_passcode_configured: boolean;
}

const ROLE_PAGES: Record<UserRole, PageId[]> = {
  PUBLIC: ['easy_help', 'public_report', 'hospital_information', 'incident_map', 'ai_analysis', 'about_project'],
  AMBULANCE: [
    'dashboard',
    'ambulance_coordination',
    'incident_management',
    'incident_map',
    'hospital_information',
    'easy_help',
    'public_report',
    'about_project',
  ],
  COORDINATOR: [
    'dashboard',
    'incident_management',
    'cctv_monitoring',
    'vehicle_alert',
    'ambulance_coordination',
    'hospital_information',
    'incident_map',
    'ai_analysis',
    'public_report',
    'easy_help',
    'about_project',
  ],
  ADMIN: [
    'dashboard',
    'incident_management',
    'cctv_monitoring',
    'vehicle_alert',
    'ambulance_coordination',
    'hospital_information',
    'incident_map',
    'ai_analysis',
    'public_report',
    'easy_help',
    'about_project',
  ],
};

export default function App() {
  const [activePage, setActivePage] = useState<PageId>('easy_help');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Authentication kept strictly in React memory (no token in localStorage)
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [effectiveRole, setEffectiveRole] = useState<UserRole>('PUBLIC');
  const [adminClaimed, setAdminClaimed] = useState(false);
  const [envPasscodeConfigured, setEnvPasscodeConfigured] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const [lang, setLang] = useState<IndianLanguageCode>(() => {
    const saved = localStorage.getItem('resqlink_lang') as IndianLanguageCode | null;
    return saved && UI_TRANSLATIONS[saved] ? saved : 'en';
  });

  const [largeText, setLargeText] = useState<boolean>(
    () => localStorage.getItem('resqlink_large_text') === 'true',
  );

  const [regionId, setRegionId] = useState<string>('bengaluru');
  const [regionCenter, setRegionCenter] = useState<[number, number]>([12.961, 77.638]);
  const [regions, setRegions] = useState<RegionSummary[]>([]);

  const [incidents, setIncidents] = useState<IncidentRecord[]>([]);
  const [ambulances, setAmbulances] = useState<AmbulanceRecord[]>([]);
  const [hospitals, setHospitals] = useState<HospitalRecord[]>([]);
  const [cameras, setCameras] = useState<CCTVCameraRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsSummary | undefined>(undefined);
  const [aiMetrics, setAiMetrics] = useState<ModelMetricSummary[]>([]);
  const [selectedIncidentId, setSelectedIncidentId] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const t = UI_TRANSLATIONS[lang];

  useEffect(() => {
    localStorage.setItem('resqlink_lang', lang);
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('resqlink_large_text', String(largeText));
    document.documentElement.style.fontSize = largeText ? '18.5px' : '16px';
  }, [largeText]);

  const authHeaders = useCallback(
    (extra?: Record<string, string>): Record<string, string> => {
      const h: Record<string, string> = { ...(extra || {}) };
      if (authToken) h.Authorization = `Bearer ${authToken}`;
      return h;
    },
    [authToken],
  );

  const refreshAuthState = useCallback(async (tokenOverride?: string | null) => {
    const tk = tokenOverride !== undefined ? tokenOverride : authToken;
    const headers: Record<string, string> = {};
    if (tk) headers.Authorization = `Bearer ${tk}`;
    const res = await fetch(apiUrl('/api/auth/me'), { headers });
    if (res.ok) {
      const data = (await res.json()) as AuthMePayload;
      setCurrentUser(data.user);
      setEffectiveRole(data.effective_role || 'PUBLIC');
      setAdminClaimed(Boolean(data.admin_claimed));
      setEnvPasscodeConfigured(Boolean(data.env_admin_passcode_configured));
    }
  }, [authToken]);

  const applyPayload = useCallback((data: DashboardPayload, focusId?: string) => {
    if (data.region_id) setRegionId(data.region_id);
    if (data.center) setRegionCenter(data.center);
    if (Array.isArray(data.regions) && data.regions.length > 0) {
      setRegions(data.regions);
    }
    setIncidents(data.incidents);
    setAmbulances(data.ambulances);
    setHospitals(data.hospitals);
    setCameras(data.cameras);
    if (Array.isArray(data.notifications)) setNotifications(data.notifications);
    if (data.analytics) setAnalytics(data.analytics);
    setAiMetrics(data.ai_metrics);
    if (focusId) {
      setSelectedIncidentId(focusId);
    } else if (data.incidents.length > 0) {
      setSelectedIncidentId((prev) =>
        prev && data.incidents.some((i) => i.incident_id === prev)
          ? prev
          : data.incidents[0].incident_id,
      );
    }
  }, []);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [dashRes] = await Promise.all([
        fetch(apiUrl('/api/dashboard'), { headers: authHeaders() }),
        refreshAuthState().catch(() => {}),
      ]);
      const contentType = dashRes.headers.get('content-type') || '';
      if (!dashRes.ok || !contentType.includes('application/json')) {
        throw new Error(
          'Unable to reach ResQLink AI backend (/api/dashboard). Start Django or Node server and check VITE_API_BASE_URL.',
        );
      }
      const data = (await dashRes.json()) as DashboardPayload;
      applyPayload(data);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Network error loading dashboard.');
    } finally {
      setLoading(false);
    }
  }, [applyPayload, authHeaders, refreshAuthState]);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Redirect to permitted home page if role changes and activePage is not allowed
  useEffect(() => {
    const allowed = ROLE_PAGES[effectiveRole] || ROLE_PAGES.PUBLIC;
    if (!allowed.includes(activePage)) {
      setActivePage(allowed[0]);
    }
  }, [effectiveRole, activePage]);

  const handleLogin = async (payload: {
    username?: string;
    password?: string;
    admin_passcode?: string;
  }): Promise<string | null> => {
    const res = await fetch(apiUrl('/api/auth/login'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: UserProfile;
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      return data.error || 'Sign-in failed.';
    }
    setAuthToken(data.token);
    setCurrentUser(data.user);
    setEffectiveRole(data.user.role);
    await refreshAuthState(data.token);
    if (data.user.role !== 'PUBLIC') setActivePage('dashboard');
    return null;
  };

  const handleRegister = async (payload: {
    username: string;
    password: string;
    full_name: string;
    phone: string;
  }): Promise<string | null> => {
    const res = await fetch(apiUrl('/api/auth/register'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: UserProfile;
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      return data.error || 'Registration failed.';
    }
    setAuthToken(data.token);
    setCurrentUser(data.user);
    setEffectiveRole(data.user.role);
    await refreshAuthState(data.token);
    return null;
  };

  const handleBootstrapAdmin = async (payload: {
    username: string;
    password: string;
    full_name: string;
  }): Promise<string | null> => {
    const res = await fetch(apiUrl('/api/auth/bootstrap-admin'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as {
      token?: string;
      user?: UserProfile;
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      return data.error || 'Admin initialization failed.';
    }
    setAuthToken(data.token);
    setCurrentUser(data.user);
    setEffectiveRole(data.user.role);
    setAdminClaimed(true);
    setActivePage('dashboard');
    return null;
  };

  const handleLogout = async () => {
    await fetch(apiUrl('/api/auth/logout'), {
      method: 'POST',
      headers: authHeaders(),
    }).catch(() => {});
    setAuthToken(null);
    setCurrentUser(null);
    setEffectiveRole('PUBLIC');
    setActivePage('easy_help');
    await refreshAuthState(null);
  };

  const handleFetchUsers = useCallback(async (): Promise<UserProfile[]> => {
    const res = await fetch(apiUrl('/api/auth/users'), { headers: authHeaders() });
    if (!res.ok) return [];
    const data = (await res.json()) as { users: UserProfile[] };
    return data.users || [];
  }, [authHeaders]);

  const handleCreateUser = async (payload: {
    username: string;
    password: string;
    role: UserRole;
    full_name: string;
    phone: string;
  }): Promise<string | null> => {
    const res = await fetch(apiUrl('/api/auth/users'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return res.ok ? null : data.error || 'Failed to create user.';
  };

  const handleUpdateUserRole = async (
    username: string,
    role: UserRole,
    isActive?: boolean,
  ): Promise<string | null> => {
    const res = await fetch(apiUrl(`/api/auth/users/${encodeURIComponent(username)}`), {
      method: 'PATCH',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ role, ...(typeof isActive === 'boolean' ? { is_active: isActive } : {}) }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string };
    return res.ok ? null : data.error || 'Failed to update user role.';
  };

  const handleResetDemo = async (targetRegion?: string) => {
    setErrorMsg(null);
    const res = await fetch(apiUrl('/api/reset'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ regionId: targetRegion || regionId }),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data, data.incidents[0]?.incident_id);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Administrator role required to reset database or switch corridor.');
      if (res.status === 401) setAuthModalOpen(true);
    }
  };

  const handleSubmitPublicReport = async (payload: {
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
  }): Promise<string | null> => {
    setErrorMsg(null);
    const res = await fetch(apiUrl('/api/reports/public'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Failed to submit public accident report.');
      return null;
    }
    const data = (await res.json()) as DashboardPayload & { created_id: string };
    applyPayload(data, data.created_id);
    return data.created_id;
  };

  const handleRaiseCctvAlert = async (payload: {
    camera_id: string;
    video_name: string;
    detection_summary: string;
    vehicles_tracked: number;
  }): Promise<string | null> => {
    setErrorMsg(null);
    const res = await fetch(apiUrl('/api/cctv/detect'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Coordinator or Admin sign-in required for CCTV detection intake.');
      if (res.status === 401) setAuthModalOpen(true);
      return null;
    }
    const data = (await res.json()) as DashboardPayload & { created_id: string };
    applyPayload(data, data.created_id);
    return data.created_id;
  };

  const handleSimulateVehicleAlert = async (payload: {
    device_identifier: string;
    latitude: number;
    longitude: number;
    impact_event_info: string;
    road_type: 'HIGHWAY' | 'INTERSECTION' | 'URBAN_ROAD';
    vehicles_involved: number;
    location: string;
  }): Promise<string | null> => {
    setErrorMsg(null);
    const res = await fetch(apiUrl('/api/alerts/vehicle'), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Authorized staff sign-in required to simulate vehicle alerts.');
      if (res.status === 401) setAuthModalOpen(true);
      return null;
    }
    const data = (await res.json()) as DashboardPayload & { created_id: string };
    applyPayload(data, data.created_id);
    return data.created_id;
  };

  const handleVerifyIncident = async (
    id: string,
    decision: 'VERIFIED' | 'REJECTED' | 'NEEDS_REVIEW',
    notes?: string,
    urgencyOverride?: UrgencyPriority | null,
  ) => {
    setErrorMsg(null);
    const res = await fetch(apiUrl(`/api/incidents/${encodeURIComponent(id)}/verify`), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({
        decision,
        notes,
        urgency_override: urgencyOverride ?? null,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data, id);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Coordinator or Admin sign-in required to update verification.');
      if (res.status === 401) setAuthModalOpen(true);
    }
  };

  const handleLinkDuplicate = async (id: string, duplicateOfId: string | null) => {
    setErrorMsg(null);
    const res = await fetch(apiUrl(`/api/incidents/${encodeURIComponent(id)}/link-duplicate`), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ duplicate_of_id: duplicateOfId }),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data, id);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Coordinator or Admin sign-in required to link duplicates.');
      if (res.status === 401) setAuthModalOpen(true);
    }
  };

  const handleUpdateResponse = async (
    id: string,
    payload: {
      ambulance_id?: string;
      hospital_id?: string;
      response_status?: ResponseStatus;
    },
  ) => {
    setErrorMsg(null);
    const res = await fetch(apiUrl(`/api/incidents/${encodeURIComponent(id)}/response`), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data, id);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Authorized role required to update response status.');
      if (res.status === 401) setAuthModalOpen(true);
    }
  };

  const handleUpdateAmbulanceStatus = async (
    ambulanceId: string,
    availability: AmbulanceAvailability,
  ) => {
    setErrorMsg(null);
    const res = await fetch(apiUrl(`/api/ambulances/${encodeURIComponent(ambulanceId)}/status`), {
      method: 'POST',
      headers: authHeaders({ 'Content-Type': 'application/json' }),
      body: JSON.stringify({ availability }),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data);
    } else {
      const err = (await res.json().catch(() => ({}))) as { error?: string };
      setErrorMsg(err.error || 'Ambulance/Coordinator/Admin role required to update fleet status.');
      if (res.status === 401) setAuthModalOpen(true);
    }
  };

  const handleMarkNotifRead = async (id?: string) => {
    const endpoint = id ? `/api/notifications/${encodeURIComponent(id)}/read` : '/api/notifications/read-all';
    const res = await fetch(apiUrl(endpoint), {
      method: 'POST',
      headers: authHeaders(),
    });
    if (res.ok) {
      const data = (await res.json()) as DashboardPayload;
      applyPayload(data);
    } else if (res.status === 401) {
      setAuthModalOpen(true);
    }
  };

  const ALL_NAV_ITEMS: Array<{
    id: PageId;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'easy_help', label: t.navLabels.easy_help, icon: HandHelping },
    { id: 'dashboard', label: t.navLabels.dashboard, icon: LayoutDashboard },
    { id: 'public_report', label: t.navLabels.public_report, icon: FilePlus2 },
    { id: 'cctv_monitoring', label: t.navLabels.cctv_monitoring, icon: Camera },
    { id: 'vehicle_alert', label: t.navLabels.vehicle_alert, icon: Radio },
    { id: 'incident_management', label: t.navLabels.incident_management, icon: ClipboardCheck },
    { id: 'ai_analysis', label: t.navLabels.ai_analysis, icon: BrainCircuit },
    { id: 'ambulance_coordination', label: t.navLabels.ambulance_coordination, icon: Ambulance },
    { id: 'hospital_information', label: t.navLabels.hospital_information, icon: Building2 },
    { id: 'incident_map', label: t.navLabels.incident_map, icon: Map },
    { id: 'about_project', label: t.navLabels.about_project, icon: Info },
  ];

  const allowedPages = ROLE_PAGES[effectiveRole] || ROLE_PAGES.PUBLIC;
  const NAV_ITEMS = ALL_NAV_ITEMS.filter((item) => allowedPages.includes(item.id));

  const activeRegion = regions.find((r) => r.id === regionId);
  const pendingCount = incidents.filter(
    (i) => i.verification_status === 'PENDING_VERIFICATION' || i.verification_status === 'NEEDS_REVIEW',
  ).length;
  const unreadNotifs = notifications.filter((n) => !n.is_read).length;
  const activeNav = NAV_ITEMS.find((item) => item.id === activePage) || NAV_ITEMS[0];

  const navigate = (page: PageId) => {
    setActivePage(page);
    setMobileMenuOpen(false);
    setNotifOpen(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 bg-slate-900 text-white border-r border-slate-800">
        <div className="px-5 py-5 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-red-600 flex items-center justify-center text-white shrink-0">
              <Activity className="w-4 h-4" />
            </div>
            <div>
              <div className="font-display text-base font-bold tracking-tight text-white">
                {t.appName}
              </div>
              <div className="text-[11px] text-slate-400 leading-tight">{t.tagline}</div>
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Main navigation">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activePage === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(item.id)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-xs font-medium text-left transition-colors whitespace-nowrap ${
                  isActive
                    ? 'bg-orange-600 text-white'
                    : item.id === 'easy_help'
                      ? 'bg-emerald-900/40 text-emerald-200 hover:bg-emerald-800/60'
                      : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.id === 'dashboard' && pendingCount > 0 && (
                  <span className="font-mono text-[10px] font-bold bg-red-600 text-white px-1.5 py-0.5 rounded tabular-nums">
                    {pendingCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800 text-[11px] text-slate-400 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-slate-200">Role: {effectiveRole}</span>
            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="text-orange-400 hover:underline font-semibold"
            >
              {currentUser ? 'Account' : 'Sign In'}
            </button>
          </div>
          <p className="leading-relaxed">
            SQLite Connected · {activeRegion?.state || 'India'}
          </p>
        </div>
      </aside>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-full bg-slate-900 text-white flex flex-col h-full">
            <div className="px-4 py-4 border-b border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-lg bg-red-600 flex items-center justify-center">
                  <Activity className="w-4 h-4" />
                </div>
                <span className="font-display font-bold text-sm">{t.appName}</span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-1.5 rounded-lg text-slate-300 hover:bg-slate-800"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const isActive = activePage === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => navigate(item.id)}
                    className={`w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-xs font-medium text-left ${
                      isActive ? 'bg-orange-600 text-white' : 'text-slate-300 hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-4 h-4 shrink-0" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="bg-white border-b border-slate-200 px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 relative">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2.5 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div>
              <div className="text-[11px] font-mono uppercase tracking-wider text-slate-500">
                India Multi-Language · Role: {effectiveRole}
              </div>
              <div className="text-sm font-bold text-slate-900">{activeNav?.label}</div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-lg border border-slate-300 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => navigate('easy_help')}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                  activePage === 'easy_help'
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t.easyModeBtn}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (effectiveRole === 'PUBLIC') {
                    setAuthModalOpen(true);
                  } else {
                    navigate('dashboard');
                  }
                }}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md whitespace-nowrap ${
                  activePage !== 'easy_help' && effectiveRole !== 'PUBLIC'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:text-slate-900'
                }`}
              >
                {t.coordinatorModeBtn}
              </button>
            </div>

            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs">
              <Languages className="w-3.5 h-3.5 text-orange-600 shrink-0" />
              <select
                aria-label="Select Indian Language"
                value={lang}
                onChange={(e) => setLang(e.target.value as IndianLanguageCode)}
                className="bg-transparent font-semibold text-slate-900 focus:outline-none"
              >
                {INDIAN_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.nativeName} ({l.englishName})
                  </option>
                ))}
              </select>
            </label>

            {regions.length > 0 && effectiveRole === 'ADMIN' && (
              <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 border border-slate-300 rounded-lg bg-white text-xs">
                <Globe className="w-3.5 h-3.5 text-slate-700 shrink-0" />
                <select
                  aria-label="Select India Region"
                  value={regionId}
                  onChange={(e) => handleResetDemo(e.target.value)}
                  className="bg-transparent font-semibold text-slate-900 focus:outline-none"
                >
                  {regions.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <button
              type="button"
              onClick={() => setLargeText((prev) => !prev)}
              aria-pressed={largeText}
              className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-lg border whitespace-nowrap ${
                largeText
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
              }`}
            >
              <Type className="w-3.5 h-3.5" />
              {largeText ? 'A+ On' : t.largeTextBtn}
            </button>

            {/* Notifications Bell */}
            <div className="relative">
              <button
                type="button"
                onClick={() => setNotifOpen((prev) => !prev)}
                aria-label="Toggle in-app notifications"
                className="relative inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg"
              >
                <Bell className="w-3.5 h-3.5" />
                {unreadNotifs > 0 && (
                  <span className="font-mono text-[10px] font-bold bg-red-600 text-white px-1.5 py-0.2 rounded-full tabular-nums">
                    {unreadNotifs}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                  <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-900">
                      Notifications ({unreadNotifs} unread)
                    </span>
                    {effectiveRole !== 'PUBLIC' && unreadNotifs > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMarkNotifRead()}
                        className="inline-flex items-center gap-1 text-orange-600 font-semibold hover:underline"
                      >
                        <CheckCheck className="w-3.5 h-3.5" />
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 text-xs">
                    {notifications.length === 0 ? (
                      <div className="p-4 text-center text-slate-500">No notifications yet.</div>
                    ) : (
                      notifications.map((n) => (
                        <div
                          key={n.notification_id}
                          className={`p-3 space-y-1 ${n.is_read ? 'bg-white' : 'bg-orange-50/50'}`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <span className="font-semibold text-slate-900">{n.title}</span>
                            <span
                              className={`text-[10px] font-mono px-1.5 py-0.5 rounded shrink-0 ${
                                n.severity === 'HIGH'
                                  ? 'bg-red-100 text-red-800'
                                  : n.severity === 'WARNING'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                              }`}
                            >
                              {n.severity}
                            </span>
                          </div>
                          <p className="text-slate-600">{n.message}</p>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 pt-1">
                            <span>
                              {new Date(n.created_at).toLocaleTimeString([], {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                            <div className="flex items-center gap-2">
                              {n.incident_id && effectiveRole !== 'PUBLIC' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedIncidentId(n.incident_id!);
                                    navigate('incident_management');
                                  }}
                                  className="text-slate-800 font-semibold hover:underline"
                                >
                                  Inspect
                                </button>
                              )}
                              {!n.is_read && effectiveRole !== 'PUBLIC' && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkNotifRead(n.notification_id)}
                                  className="text-orange-600 font-semibold hover:underline"
                                >
                                  Mark read
                                </button>
                              )}
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setAuthModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-slate-900 hover:bg-slate-800 text-white rounded-lg whitespace-nowrap shrink-0"
            >
              {currentUser ? <ShieldCheck className="w-3.5 h-3.5 text-orange-400" /> : <LogIn className="w-3.5 h-3.5" />}
              {currentUser ? `${currentUser.username} (${effectiveRole})` : 'Role Sign In'}
            </button>

            {effectiveRole === 'ADMIN' && (
              <button
                type="button"
                onClick={() => handleResetDemo()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto space-y-4">
          {errorMsg && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-4 py-3 text-xs text-red-800 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
              <button
                type="button"
                onClick={() => setErrorMsg(null)}
                className="font-semibold underline"
              >
                Dismiss
              </button>
            </div>
          )}

          {loading ? (
            <div className="bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-600">
              Loading ResQLink AI SQLite database...
            </div>
          ) : (
            <>
              {activePage === 'easy_help' && (
                <EasyCitizenPage
                  lang={lang}
                  regionLabel={activeRegion?.label || 'India'}
                  regionCenter={regionCenter}
                  incidents={incidents}
                  onSubmitReport={handleSubmitPublicReport}
                />
              )}

              {activePage === 'dashboard' && (
                <DashboardPage
                  incidents={incidents}
                  analytics={analytics}
                  userRole={effectiveRole}
                  onViewDetails={(id) => {
                    setSelectedIncidentId(id);
                    navigate('incident_management');
                  }}
                  onVerify={(id, decision) => handleVerifyIncident(id, decision)}
                  onResetDemo={() => handleResetDemo()}
                />
              )}

              {activePage === 'public_report' && (
                <PublicReportPage
                  lang={lang}
                  regionCenter={regionCenter}
                  onSubmitReport={handleSubmitPublicReport}
                  onOpenDashboard={() =>
                    navigate(effectiveRole === 'PUBLIC' ? 'incident_map' : 'dashboard')
                  }
                />
              )}

              {activePage === 'cctv_monitoring' && (
                <CctvMonitoringPage
                  cameras={cameras}
                  onRaiseCctvAlert={handleRaiseCctvAlert}
                  onOpenDashboard={() => navigate('dashboard')}
                />
              )}

              {activePage === 'vehicle_alert' && (
                <VehicleAlertPage
                  cameras={cameras}
                  onSimulateVehicleAlert={handleSimulateVehicleAlert}
                  onOpenDashboard={() => navigate('dashboard')}
                />
              )}

              {activePage === 'incident_management' && (
                <IncidentManagementPage
                  incidents={incidents}
                  ambulances={ambulances}
                  hospitals={hospitals}
                  cameras={cameras}
                  selectedIncidentId={selectedIncidentId}
                  userRole={effectiveRole}
                  onSelectIncident={setSelectedIncidentId}
                  onOpenAuth={() => setAuthModalOpen(true)}
                  onVerify={handleVerifyIncident}
                  onLinkDuplicate={handleLinkDuplicate}
                  onUpdateResponse={handleUpdateResponse}
                />
              )}

              {activePage === 'ai_analysis' && <AiAnalysisPage metrics={aiMetrics} />}

              {activePage === 'ambulance_coordination' && (
                <AmbulanceCoordinationPage
                  ambulances={ambulances}
                  incidents={incidents}
                  userRole={effectiveRole}
                  onAssignAmbulance={handleUpdateResponse}
                  onUpdateAmbulanceStatus={handleUpdateAmbulanceStatus}
                />
              )}

              {activePage === 'hospital_information' && (
                <HospitalInformationPage
                  hospitals={hospitals}
                  incidents={incidents}
                  selectedIncidentId={selectedIncidentId}
                  onSelectIncident={setSelectedIncidentId}
                />
              )}

              {activePage === 'incident_map' && (
                <IncidentMapPage
                  incidents={incidents}
                  ambulances={ambulances}
                  hospitals={hospitals}
                  cameras={cameras}
                  selectedIncidentId={selectedIncidentId}
                  regionCenter={regionCenter}
                  userRole={effectiveRole}
                  onSelectIncident={setSelectedIncidentId}
                  onUpdateStatus={handleUpdateResponse}
                />
              )}

              {activePage === 'about_project' && <AboutProjectPage />}
            </>
          )}
        </main>
      </div>

      <AuthRoleModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        currentUser={currentUser}
        effectiveRole={effectiveRole}
        adminClaimed={adminClaimed}
        envPasscodeConfigured={envPasscodeConfigured}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onBootstrapAdmin={handleBootstrapAdmin}
        onLogout={handleLogout}
        onFetchUsers={handleFetchUsers}
        onCreateUser={handleCreateUser}
        onUpdateUserRole={handleUpdateUserRole}
      />
    </div>
  );
}
