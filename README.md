# ResQLink AI

**Multi-Source AI Accident Detection & Emergency Response Coordination Platform**  
**Theme:** *Emergency Care That Saves Crash Victims*  
**Tagline:** *"Every Second Matters. Every Alert Counts."*

---

## 1. Abstract
Road crash response is frequently delayed when victims are unconscious, bystanders hesitate or lack a dedicated reporting app, or emergency teams lack a unified view of nearby resources. **ResQLink AI** is a full-stack hackathon Proof of Concept (PoC) that addresses this gap through **multi-source accident activation** across three independent channels—AI-assisted CCTV video analysis, simulated vehicle/mobile crash telemetry, and an accessible public web reporting portal—routing every alert into a single **SQLite**-backed coordinator dashboard with human verification, non-clinical AI urgency decision support, sample ambulance coordination, hospital distance ranking, and Leaflet/OpenStreetMap tracking.

---

## 2. Implemented Features (Verified Against Source Code)

### A. Multi-Source Incident Activation (Unified SQLite `Incident` Table)
1. **Easy Public Help Mode (`EasyCitizenPage.tsx`) — Built for All Literacy Levels & Ages:**
   - **3-Tap Picture Reporting:** Large visual cards for crash type (*Bike/Scooter*, *Car/Auto*, *Person Walking*, *Bus/Truck*) and color-coded injury status (*Hurt/Bleeding*, *Not Waking Up*, *Not Sure*, *No Injury*) requiring zero typing.
   - **Voice Guidance & Speech Dictation:** Built-in Web Speech API (`speechSynthesis`) read-aloud instructions and microphone voice-to-text input (`SpeechRecognition` / `webkitSpeechRecognition`) in Indian locales.
   - **One-Tap GPS & India Helplines:** Browser Geolocation auto-fill (`Use My Current Location`) and direct `tel:112`, `tel:108`, and `tel:1033` dial links.
   - **Pan-India Accessibility:** Instant switching across **7 Indian languages** (*English, हिन्दी, ಕನ್ನಡ, தமிழ், తెలుగు, मराठी, বাংলা*), a **Big Text (`A+`)** toggle, and **6 Indian regional corridors** (*Bengaluru, Delhi NCR, Mumbai, Chennai, Hyderabad, Kolkata*).
2. **Standard Public Accident Reporting (`PublicReportPage.tsx`):**
   - Map-assisted coordinate picker (Leaflet click-to-pin + GPS auto-detect), optional reporter name/contact (masked as `[Protected]` in public API responses), optional photo upload (`FileReader` data URL / Django `ImageField`), road type, and vehicle count (`Unknown` supported).
3. **AI-Assisted CCTV Monitoring (`CctvMonitoringPage.tsx` & `ml_pipeline/cctv_detector.py`):**
   - Processes prerecorded uploaded video (`<input type="file" accept="video/*">`) via HTML5 canvas frame-delta analysis in the web UI and OpenCV `MOG2` background subtraction in Python.
   - Includes 3 labelled sample clips (2 positive stoppage anomalies, 1 negative normal flowing traffic clip) linked to registered camera coordinates.
   - Explicitly displays visual-detection limitations; outputs are flagged as `PENDING_VERIFICATION` suspected events (`CCTV_ALERT`).
4. **Simulated Vehicle / Mobile Crash Alert (`VehicleAlertPage.tsx`):**
   - Simulates connected vehicle/smartphone crash payloads (`device_identifier`, coordinates, corridor preset, G-force/airbag event summary) explicitly labelled `SIMULATED` (`VEHICLE_ALERT`).

### B. Centralized Coordinator Console, RBAC & Decision Support
5. **Role-Based Access Control (RBAC — Backend + UI):**
   - Supports 4 authenticated/public roles enforced on the backend API (`PUBLIC`, `COORDINATOR`, `AMBULANCE`, `ADMIN`) via hashed Bearer tokens stored in memory (not `localStorage`).
   - First-run Admin bootstrap (`POST /api/auth/bootstrap-admin`), Public registration (`POST /api/auth/register`), and Admin staff provisioning (`COORDINATOR`, `AMBULANCE`, `ADMIN`) via `AuthRoleModal.tsx`.
6. **Centralized Incident Dashboard & Analytics (`DashboardPage.tsx`):**
   - KPI summary cards (*Total Incidents*, *Pending Verification*, *Needs Further Review*, *Verified Incidents*, *Response in Progress*) plus database-backed delay metrics (*Avg Verification Delay*, *Avg Dispatch Delay*, *Avg Arrival Delay*, *Open >10m*, *Duplicates Linked*).
   - Real-time filtering by *Source*, *Verification Status*, *Urgency*, and *Date*, plus **Chart.js** charts for *Incident Source Breakdown*, *Urgency Distribution*, and *Response Status Pipeline*.
7. **Incident Verification & Duplicate Detection (`IncidentManagementPage.tsx`):**
   - Coordinator review workflow (*Verify Incident*, *Needs Further Review*, *Reject as False Alert*), optional human urgency override (`HIGH`, `MEDIUM`, `LOW`), spatial/temporal/token similarity detection (`possible_duplicates`), and coordinator duplicate linking/unlinking (`POST /api/incidents/:id/link-duplicate`).
   - Assignment of `Available` `DEMO` ambulances, backend facility-aware hospital recommendations, and interactive **6-stage Incident Timeline** (*Alert received → Incident reviewed → Incident verified → Ambulance assigned → Ambulance en route → Arrival recorded*).
8. **AI Urgency Classification & Model Evaluation (`AiAnalysisPage.tsx` & `ml_pipeline/train_urgency_model.py`):**
   - Compares **Random Forest Classifier** vs **Decision Tree Classifier** metrics (`Accuracy`, `Macro Precision`, `Macro Recall`, `Macro F1`, and `3x3` confusion matrices) explicitly labelled as **Preliminary Evaluation (24 total / 12 holdout rows)** alongside a **Chart.js** comparison chart and live feature prediction sandbox (`POST /api/ai/predict`) with contributing factors and safe handling of invalid/missing inputs.
   - Enforces non-clinical safeguards: missing/unknown fields (e.g., `impact_indicator = UNKNOWN` or `vehicles_involved = null`) are never auto-downgraded to `LOW`.
9. **In-App Notifications, Ambulance Coordination, Hospital Recommendations & Incident Map:**
   - Top-bar live **In-App Notifications** popover (`GET /api/notifications`, read / read-all actions) triggered by new reports, verifications, duplicate merges, ambulance assignments, and arrivals.
   - Sample `DEMO` fleet status management (`Available`, `Assigned`, `En route`, `Arrived`) restricted to `AMBULANCE` / `COORDINATOR` / `ADMIN` roles.
   - Backend facility-aware hospital recommendations (`GET /api/incidents/:id/hospitals`) computing straight-line `distance_km`, `estimated_travel_min`, `recommendation_score`, and `recommendation_reasons` with explicit notice that hospital records are sample directories and **not** live bed/ED capacity.
   - Multi-marker **Leaflet.js + OpenStreetMap** map (with an *Offline Grid* tile toggle) displaying incidents, ambulances, hospitals, cameras, and manual click-to-pin fallback.

---

## 3. System Architecture

```text
+------------------------------------------------------------------------------+
|                         MULTI-SOURCE SIGNAL INTAKE                           |
|  [Easy Help / Public Web]   [CCTV Video Analysis]   [Simulated Vehicle API]  |
|  Voice + 7 Indian Langs     Canvas / OpenCV MOG2    SIMULATED JSON Payload   |
+-------------+-------------------------+-------------------------+------------+
              |                         |                         |
              v                         v                         v
+------------------------------------------------------------------------------+
|                       REST API LAYER (/api/*)                                |
|  Option B (Default Preview): Node.js + Express + node:sqlite (server.ts)     |
|  Option A (Python Stack):    Django + Django REST Framework (django_backend) |
+-------------+---------------------------------------------------+------------+
              |                                                   |
              v                                                   v
+------------------------------------+  +--------------------------------------+
| RELATIONAL SQLITE DATABASE         |  | AI DECISION SUPPORT & GIS            |
| * incidents_incident (Unified)     |  | * RF vs DT Classifier Comparison     |
| * incidents_vehiclealert           |  | * Unknown != LOW Safeguard           |
| * incidents_cctvcamera             |  | * Haversine Distance Hospital Lookup |
| * incidents_ambulance / hospital   |  | * Leaflet.js + OSM / Chart.js        |
| * incidents_responselog            |  +--------------------------------------+
+------------------------------------+
```

> **Honest Runtime Architecture Note:**  
> Cloud Node.js sandboxes (such as Google AI Studio) run Express on port `3000` without `pip3`/Django installed. To avoid static mocks, **Option B** runs a real relational **SQLite3** database (`resqlink_poc.sqlite3` via Node v22 `node:sqlite`) inside `server.ts`, while `/django_backend/` contains the complete **Python + Django + DRF + SQLite + OpenCV + Scikit-learn** implementation with identical schemas and API contracts (**Option A**).

---

## 4. Repository Structure

```text
.
├── server.ts                          # Express + node:sqlite (DatabaseSync) API server (Option B)
├── package.json                       # Frontend & Express/Vite dependencies and npm scripts
├── index.html / vite.config.ts        # Vite + React SPA entry point
├── src/
│   ├── App.tsx                        # 11-view navigation shell, i18n, Big Text, India region switcher
│   ├── types/resqlink.ts              # Shared TypeScript interfaces for incidents, AI, fleet, hospitals
│   ├── utils/
│   │   ├── api.ts                     # VITE_API_BASE_URL router (port 3000 SQLite or port 8000 Django)
│   │   ├── i18n.ts                    # Translations (EN, HI, KN, TA, TE, MR, BN) & Web Speech helpers
│   │   └── mlModels.ts                # Urgency model evaluation & safeguard inference
│   ├── data/
│   │   ├── indiaRegions.ts            # 6 Pan-India demo region datasets (BLR, DEL, MUM, CHN, HYD, KOL)
│   │   └── sampleDataset.ts           # Sample dataset definitions
│   └── components/                    # 12 modular React components (EasyCitizen, Dashboard, CCTV, Map, etc.)
└── django_backend/                    # Complete Python / Django + DRF + SQLite + ML backend (Option A)
    ├── requirements.txt
    ├── manage.py
    ├── resqlink_project/              # Django settings (SQLite, CORS, custom User), root URLs, WSGI
    ├── incidents/
    │   ├── models.py                  # User, AppSetting, CCTVCamera, Hospital, Ambulance, Incident, VehicleAlert, ResponseLog
    │   ├── serializers.py             # Contact-masking & nested AI analysis serializers
    │   ├── views.py & urls.py         # All 10 REST API endpoints
    │   ├── regions.py                 # Pan-India SQLite seeding definitions
    │   └── management/commands/seed_demo.py
    └── ml_pipeline/
        ├── sample_urgency_dataset.csv # 24-row labelled sample dataset
        ├── train_urgency_model.py     # Scikit-learn RandomForestClassifier & DecisionTreeClassifier pipeline
        └── cctv_detector.py           # OpenCV MOG2 foreground motion-drop prototype
```

---

## 5. Dependencies

### Node.js / Frontend (`package.json`)
- **Runtime:** `react` (`^19.0.1`), `react-dom` (`^19.0.1`), `express` (`^4.21.2`), `leaflet` (`^1.9.4`), `chart.js` (`^4.6.3`), `lucide-react` (`^0.546.0`), `dotenv` (`^17.2.3`), `@tailwindcss/vite` (`^4.3.3`), `vite` (`^8.3.0`), `node:sqlite` (Node.js v22 built-in).
- **Dev:** `typescript` (`^7.0.2`), `tsx` (`^4.21.0`), `tailwindcss` (`^4.3.3`), `@vitejs/plugin-react` (`^6.1.1`).

### Python / Django Backend (`django_backend/requirements.txt`)
- `Django>=4.2,<5.1`, `djangorestframework>=3.14,<3.16`, `django-cors-headers>=4.3,<4.6`
- `scikit-learn>=1.3,<1.6`, `pandas>=2.0,<2.3`, `numpy>=1.24,<2.2`, `opencv-python-headless>=4.8,<4.11`, `joblib>=1.3,<1.5`

---

## 6. Installation & Execution Instructions

### Option B — Quick Start with Built-in SQLite + Express + React Server (Recommended for Demo)
**Prerequisites:** Node.js `v22+` (for native `node:sqlite`) and `npm`.

```bash
# 1. Install dependencies
npm install

# 2. Start the SQLite-backed Express API + Vite frontend on port 3000
npm run dev
```
Open **`http://localhost:3000`** in your browser. On startup, `server.ts` initializes `resqlink_poc.sqlite3` and seeds the default Bengaluru corridor into SQLite.

**Optional Production Build:**
```bash
npm run lint     # TypeScript typecheck (tsc --noEmit)
npm run build    # Builds static SPA bundle into dist/
npm start        # Serves Express API + built frontend on port 3000
```

### Option A — Full Python / Django + OpenCV + Scikit-learn + SQLite Backend
**Prerequisites:** Python `3.10+`, `pip`, and Node.js.

```bash
# Terminal 1: Start Django REST + SQLite Backend on port 8000
cd django_backend
python -m venv venv
source venv/bin/activate      # Windows cmd: venv\Scripts\activate.bat
pip install -r requirements.txt
python ml_pipeline/train_urgency_model.py
python manage.py migrate
python manage.py seed_demo --region bengaluru
python manage.py runserver 8000
```

```bash
# Terminal 2: Connect React Frontend directly to Django (from project root)
npm install --legacy-peer-deps
VITE_API_BASE_URL=http://127.0.0.1:8000 npx vite --port 3000
```
*(Windows cmd: `set VITE_API_BASE_URL=http://127.0.0.1:8000&& npx vite --port 3000`)*

### Separate Production Deployment (React on Vercel + Django on Render/Railway/VPS)
Vercel hosts static React assets (plus serverless Node routes, where local SQLite files are **ephemeral/not shared**). To run the Python Django backend in production with persistent SQLite storage:
1. Deploy `django_backend/` as a Python Web Service (Render, Railway, or VPS) with a persistent disk mounted (e.g. `/var/data`), setting `DJANGO_SECRET_KEY`, `DJANGO_DEBUG=False`, `DJANGO_ALLOWED_HOSTS`, `DJANGO_CORS_ALLOWED_ORIGINS=https://your-app.vercel.app`, and `DJANGO_SQLITE_PATH=/var/data/db.sqlite3`.
2. Start Django with `gunicorn resqlink_project.wsgi:application --bind 0.0.0.0:$PORT`, run `python manage.py migrate && python manage.py seed_demo --region bengaluru`.
3. In Vercel Project Settings → Environment Variables, set `VITE_API_BASE_URL=https://your-django-backend-url` and redeploy the frontend.
4. On first visit, click **Sign In / Role** → **First-Run Admin Setup** to create the Admin account, then provision Coordinator and Ambulance accounts.

---

## 7. Database Design (SQLite3)
Both Django (`db.sqlite3`) and `server.ts` (`resqlink_poc.sqlite3`) share an equivalent relational schema:

| Table | Purpose | Key Fields |
|---|---|---|
| `incidents_incident` | Unified central table for **all 3 sources** | `incident_id` (PK), `source` (`CCTV_ALERT` / `VEHICLE_ALERT` / `PUBLIC_REPORT`), `location`, `latitude`, `longitude`, `description`, `road_type`, `vehicles_involved`, `impact_indicator`, `reporter_contact` (never exposed raw), `ai_urgency_suggestion`, `coordinator_urgency_override`, `verification_status`, `response_status`, FKs to camera/ambulance/hospital |
| `incidents_vehiclealert` | Simulated telemetry metadata | `alert_id`, `device_identifier`, `impact_event_info`, `transmission_status`, `incident_id` (`UNIQUE` FK) |
| `incidents_cctvcamera` | Registered demo camera inventory | `camera_id`, `name`, `location`, `latitude`, `longitude`, `road_type`, `is_active` |
| `incidents_ambulance` | Sample `DEMO` ambulance fleet | `ambulance_id`, `operator_name`, `location_name`, `latitude`, `longitude`, `availability`, `assigned_incident_id`, `response_status` |
| `incidents_hospital` | Sample hospital directory | `hospital_id`, `name`, `location`, `latitude`, `longitude`, `contact_number`, `available_facilities` |
| `incidents_responselog` | 6-stage chronological audit trail | `id`, `incident_id` (FK), `milestone`, `notes`, `created_at` |
| `app_settings` | Active India regional corridor state | `key` (`region_id`), `value` |

---

## 8. AI/ML Methodology & Safeguards

1. **Computer Vision Prototype (`django_backend/ml_pipeline/cctv_detector.py` & `CctvMonitoringPage.tsx`):**
   - Applies OpenCV `createBackgroundSubtractorMOG2(history=40, varThreshold=40)` in Python (and pixel frame-difference motion analysis in browser canvas) on prerecorded footage.
   - Flags sudden foreground pixel drop after sustained active traffic motion as a **suspected collision/stoppage event** (`CCTV_ALERT`), distinguishing normal moving traffic from stationary anomalies.
2. **Urgency Prioritization (`django_backend/ml_pipeline/train_urgency_model.py` & `src/utils/mlModels.ts`):**
   - Features: `source`, `event_type`, `impact_indicator`, `vehicles_involved` (`-1` when missing), `road_type`.
   - Compares **Random Forest Classifier** (`n_estimators=50`) vs **Decision Tree Classifier** (`max_depth=5`) over `sample_urgency_dataset.csv` (24 labelled demonstration rows).
   - **Mandatory Safety Rules:** Outputs `HIGH` / `MEDIUM` / `LOW` strictly as non-clinical operational priority suggestions; missing/unknown data (`UNKNOWN` impact or unknown vehicle count) is **never** downgraded to `LOW`; human coordinator review and override remain mandatory.

---

## 9. Measured Verification & Test Results

All checks below were executed directly against the repository codebase:

| Check / Test | Scope | Verified Result |
|---|---|---|
| TypeScript & Production Build | `npm run lint` (`tsc --noEmit`) & `npm run build` | Passed with 0 errors |
| Python Syntax Verification | `python3 -m py_compile` across all `django_backend/**/*.py` | Passed with 0 syntax errors |
| Unified SQLite Persistence Test | Live `POST /api/cctv/detect`, `POST /api/alerts/vehicle`, `POST /api/reports/public` + `sqlite3` query | All 3 channels inserted into `incidents_incident`; `reporter_contact_masked == "[Protected]"` |
| Backend Hospital Distance API | `GET /api/incidents/:id/hospitals` | Returned distance-sorted hospitals (`distance_km`) with non-live-bed disclaimer |
| Sample Urgency Evaluation (`mlModels.ts`, `n=12` sample rows) | Random Forest Classifier vs Decision Tree Classifier | **Accuracy:** `0.92` (`92%`), **Macro Precision:** `0.93`, **Macro Recall:** `0.94`, **Macro F1:** `0.93`; Confusion Matrix (`HIGH`, `MED`, `LOW`): `[[5,1,0], [0,4,0], [0,0,2]]` *(demonstration dataset only)* |

---

## 10. UI Overview & Screenshots Guide
Run `npm run dev` and capture screenshots from the live application at `http://localhost:3000`:
- **Easy Public Help Mode:** Picture-driven 3-step crash reporting, voice read-aloud (`Listen`), speech dictation, one-tap GPS, India `112`/`108`/`1033` dial bar, and 7-language switcher.
- **Centralized Coordinator Dashboard:** 5 KPI cards, multi-filter queue table (`CCTV_ALERT`, `VEHICLE_ALERT`, `PUBLIC_REPORT`), Chart.js breakdown, and inline `Verify` / `Reject` buttons.
- **CCTV Monitoring & Vehicle Simulation:** Prerecorded video player with motion-drop telemetry and clearly marked `SIMULATED` JSON crash payload console.
- **AI Analysis & Incident Management:** RF vs DT confusion matrices, Chart.js comparison, human urgency override, `DEMO` ambulance assignment, and 6-stage timeline.
- **Incident Map & Hospital Directory:** Leaflet.js + OpenStreetMap multi-marker spatial map and distance-ranked hospital cards.

---

## 11. Honest Limitations (Explicitly Not Implemented)
To maintain technical integrity for hackathon evaluation, the following are **not** connected or implemented in this PoC:
- **No Live OEM / Smartphone Crash APIs:** Vehicle and phone alerts are simulated locally (`SIMULATED`).
- **No Live Government / Municipal CCTV Feeds:** Camera analysis runs only on prerecorded video files or demo sample clips; sudden traffic jams can trigger false positives and visual analysis cannot detect medical injuries.
- **No Real Emergency Dispatch or Live Hospital Capacity:** Ambulances are `DEMO` simulation records and hospital lists are static sample directories—this system **does not** dispatch real 108/112 units or verify real-time hospital beds/ICU availability.
- **Preliminary ML Dataset:** The urgency model metrics are preliminary results trained/tested on a small 24-row demonstration dataset (`12` holdout rows) and require real regional emergency datasets before operational use.
- **No Live SMS/Email Gateway:** In-app notifications and role-based access are implemented (`PUBLIC`, `COORDINATOR`, `AMBULANCE`, `ADMIN`), while external SMS/WhatsApp/email dispatch is not connected.
- **No Response-Delay Regressor:** Dashboard delay averages are computed from real logged incident timestamps in SQLite; predictive ML response-delay regression is not included.

---

## 12. Future Scope
- Integrate authenticated coordinator login (JWT/session RBAC) using the existing Django `User` model.
- Connect authorized municipal ITS RTSP camera streams and evaluate YOLO-based collision/stoppage models on larger labelled Indian road datasets.
- Add real-time SMS/WhatsApp/push notification dispatchers and standardized FHIR/ABDM hospital emergency capacity feeds.
- Incorporate OSRM road-network routing and a Random Forest Regressor trained on verified historical 108 response logs.

---

## 13. Team Contributions (4-Member Student Team)
- **Team Member 1 — Full-Stack & Database Architecture:** Designed the unified SQLite schema, Django REST endpoints (`views.py`, `serializers.py`), Express `node:sqlite` server (`server.ts`), and contact-masking privacy controls.
- **Team Member 2 — Computer Vision & Telemetry Intake:** Built the OpenCV `MOG2` stoppage detection pipeline (`cctv_detector.py`), browser video frame-delta analyzer (`CctvMonitoringPage.tsx`), and simulated vehicle crash payload workflow (`VehicleAlertPage.tsx`).
- **Team Member 3 — AI/ML Engineering & Safeguards:** Prepared `sample_urgency_dataset.csv`, implemented the Scikit-learn Random Forest & Decision Tree evaluation pipeline (`train_urgency_model.py`, `mlModels.ts`), and enforced the non-clinical `unknown != LOW` safeguard.
- **Team Member 4 — Inclusive UI/UX, Pan-India Localization & GIS:** Designed the 11-page dark-navy coordination console, **Easy Public Help Mode** (7 Indian languages, Web Speech read-aloud & dictation, `A+` Big Text), 6 Pan-India regional presets, Leaflet/OpenStreetMap GIS views, and Chart.js visualizations.
