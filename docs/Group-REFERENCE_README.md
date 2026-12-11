# Ambulance Dispatch System — Complete Project & Developer Reference (PUSL3120)

Real-time Emergency Medical Services (EMS) dispatch and live tracking platform combining a **1990 Suwa Seriya-style Control Room** with **PickMe-style live ambulance tracking**.

## 1. System Overview & End-to-End Workflow

1. **Emergency Request (Caller / Patient):** Callers do **not** need to register or log in. They submit their location, phone number, and emergency type directly and receive a unique `trackingCode` (e.g., `EMG-4829A1`) to track the ambulance live.
2. **Dispatcher Control Room:** Incoming incidents appear instantly on the live map via WebSockets. The system suggests the nearest available ambulance (Haversine distance), and the Dispatcher assigns it.
3. **Live Tracking (Ambulance Crew ↔ Caller):** Once the Crew accepts and goes `En Route`, live GPS coordinates stream every second via Socket.io (using a Route/GPS Simulator), moving the ambulance live on the Caller's and Dispatcher's maps with live ETA.
4. **Traffic Delay & Live Re-assignment:** If stuck in traffic, the Crew toggles **"Stuck in Traffic"**. The route turns orange/red, the Caller's ETA updates live, and the Dispatcher can immediately re-assign a closer available ambulance.
5. **Patient Vitals & Hospital Pre-Arrival Alert:** On scene, the Crew logs patient vitals (`PatientRecord`), selects the nearest hospital (auto-suggested by GPS/capability), and switches to `Transporting`. The Hospital Staff Portal instantly receives a **Pre-Arrival Alert** with live ETA and patient vitals.
6. **ETU Readiness & Handover:** Hospital staff click **"ETU Ready"** (notifying Crew & Dispatcher live) and confirm **Handover** upon arrival—closing the incident and freeing the ambulance back to `Available`.

## 2. Architecture & Tech Stack

- **Architecture:** Modular Monolith (3 Docker containers via Docker Compose: `client`, `server`, `mongodb`)
- **Frontend:** React (Vite), React Router, Leaflet + OpenStreetMap (free, no API key), Axios, Socket.io Client
- **Backend:** Node.js, Express, Socket.io, Mongoose, `bcryptjs`, `jsonwebtoken` (JWT)
- **Database:** MongoDB (`mongo:7`)
- **Testing & DevOps:** Jest + Supertest, ESLint (Static Code Analysis), Docker Compose, GitHub Actions CI/CD

## 3. Roles & Security Rules (RBAC)

- **Staff Roles:** `admin`, `dispatcher`, `crew`, `hospital`
- **Staff-Only Login:** No public self-registration for staff. Only an authenticated `admin` can register/provision staff accounts (`POST /api/crew/register`).
- **Guest Caller Access:** Callers submit emergencies without login (`POST /api/incidents`) and track only their own incident using their unique `trackingCode`.
- **Auth Header (protected routes):** `Authorization: Bearer <jwt_token>`

## 4. Team Module & Branch Ownership (6 Members)

| Slot | Entity (CRUD) | Branch Name | Backend Folder | Frontend Routes / Responsibility |
| :--- | :--- | :--- | :--- | :--- |
| **1** | Incidents | `feat/incidents` | `server/src/modules/incidents/` | Caller Emergency Form & Live Tracker (`/`) |
| **2** | Ambulances | `feat/ambulances` | `server/src/modules/ambulances/` | Ambulance Crew Dashboard (`/crew`), Route/Traffic Simulator & Admin Fleet |
| **3** | Crew Members (+ Auth) | `feat/crew-auth` | `server/src/modules/crew/` | Staff Login (`/login`), JWT/RBAC Middleware & Admin Crew/Shifts (`/admin`) |
| **4** | Hospitals | `feat/hospitals` | `server/src/modules/hospitals/` | Hospital Staff ETU Portal (`/hospital`) & Admin Hospitals |
| **5** | Patient Records | `feat/patient-records` | `server/src/modules/patientRecords/` | Crew Patient Vitals Form & Hospital Handover Summary |
| **6** | Dispatch Logs | `feat/dispatch-logs` | `server/src/modules/dispatchLogs/` | Dispatcher Control Room (`/dispatcher`), Nearest-Unit & Re-assignment |

## 5. MongoDB Schemas (6 CRUD Entities)

### 1. `Incident` (Member 1)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `trackingCode` | String (unique) | Auto-generated, e.g., `EMG-XXXXXX` |
| `callerName` | String (required) | |
| `callerPhone` | String (required) | |
| `emergencyType` | String (enum) | `Cardiac`, `Trauma`, `Accident`, `Maternity`, `Other` |
| `priority` | String (enum) | `Critical`, `High`, `Medium` |
| `location` | `{ lat: Number, lng: Number, address: String }` | Required |
| `status` | String (enum) | `Pending`, `Assigned`, `En Route`, `On Scene`, `Transporting`, `At Hospital`, `Completed`, `Cancelled` |
| `assignedAmbulance` | ObjectId (`Ambulance`) | Nullable until assigned |
| `destinationHospital` | ObjectId (`Hospital`) | Set when transporting |
| `timestamps` | Auto (`createdAt`, `updatedAt`) | |

### 2. `Ambulance` (Member 2)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `vehicleNumber` | String (unique, required) | e.g., `WP-NA-1990` |
| `status` | String (enum) | `Available`, `Dispatched`, `On Scene`, `Transporting`, `Maintenance` |
| `currentLocation` | `{ lat: Number, lng: Number }` | Updated live via WebSockets |
| `isTrafficDelayed` | Boolean | Default `false` |
| `assignedCrew` | `[ObjectId (CrewMember)]` | |
| `medicalSupplies` | `[{ name: String, quantity: Number, unit: String }]` | Embedded supplies/equipment |

### 3. `CrewMember` / Staff Auth (Member 3)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `fullName` | String (required) | |
| `email` | String (unique, required) | Staff login email |
| `passwordHash` | String (required) | Hashed with `bcryptjs` |
| `role` | String (enum, required) | `admin`, `dispatcher`, `crew`, `hospital` |
| `staffRole` | String (enum) | `Driver`, `Paramedic`, `Dispatcher`, `HospitalStaff`, `Admin` |
| `shiftStatus` | String (enum) | `On Duty`, `Off Duty` |
| `assignedAmbulance` | ObjectId (`Ambulance`) | Nullable (for `crew`) |
| `assignedHospital` | ObjectId (`Hospital`) | Nullable (for `hospital`) |

### 4. `Hospital` (Member 4)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `name` | String (required) | e.g., `National Hospital Colombo` |
| `location` | `{ lat: Number, lng: Number, address: String }` | Required |
| `emergencyHotline` | String | |
| `capabilities` | `[String]` | e.g., `["General ETU", "Trauma", "Cardiac", "Maternity"]` |
| `etuLoadStatus` | String (enum) | `Normal`, `Busy`, `Critical` (informational only) |

### 5. `PatientRecord` (Member 5)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `incident` | ObjectId (`Incident`, required) | |
| `patientName` | String | Default `"Unknown"` |
| `age` | Number | Optional |
| `vitals` | `{ heartRate: Number, bloodPressure: String, spo2: Number, consciousness: String }` | Logged by Crew |
| `allergies` | String | Optional |
| `handoverNotes` | String | Viewed by Hospital ETU |
| `recordedBy` | ObjectId (`CrewMember`) | |

### 6. `DispatchLog` (Member 6)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `incident` | ObjectId (`Incident`, required) | |
| `ambulance` | ObjectId (`Ambulance`, required) | |
| `dispatcher` | ObjectId (`CrewMember`, required) | |
| `actionType` | String (enum) | `Assigned`, `Reassigned`, `TrafficAlert`, `Completed` |
| `previousAmbulance` | ObjectId (`Ambulance`) | Set only on `Reassigned` |
| `reason` | String | e.g., `"Nearest unit"` or `"Traffic delay reassignment"` |
| `dispatchedAt` | Date | Default `Date.now` |
| `arrivedOnSceneAt` | Date | Nullable |
| `handoverCompletedAt` | Date | Nullable |
| `responseTimeSeconds` | Number | Auto-calculated (`arrivedOnSceneAt - dispatchedAt`) |

## 6. REST API Endpoints

| Module | Endpoints | Access |
| :--- | :--- | :--- |
| **Auth / Crew (M3)** | `POST /api/crew/login` | Public (Staff only) |
| | `POST /api/crew/register` | `admin` only |
| | `GET /api/crew`, `GET /api/crew/:id`, `PUT /api/crew/:id`, `DELETE /api/crew/:id` | `admin`, `dispatcher` |
| **Incidents (M1)** | `POST /api/incidents`, `GET /api/incidents/track/:trackingCode` | Public (Caller) |
| | `GET /api/incidents`, `PATCH /api/incidents/:id`, `DELETE /api/incidents/:id` | `dispatcher`, `crew`, `hospital`, `admin` |
| **Ambulances (M2)** | `GET /api/ambulances`, `GET /api/ambulances/:id` | Authenticated Staff |
| | `POST /api/ambulances`, `PUT /api/ambulances/:id`, `DELETE /api/ambulances/:id` | `admin` |
| | `PATCH /api/ambulances/:id/status`, `PATCH /api/ambulances/:id/traffic` | `crew`, `dispatcher` |
| **Hospitals (M4)** | `GET /api/hospitals`, `GET /api/hospitals/:id` | Public / Staff |
| | `POST /api/hospitals`, `PUT /api/hospitals/:id`, `DELETE /api/hospitals/:id` | `admin` |
| | `PATCH /api/hospitals/:id/etu-status`, `POST /api/hospitals/:id/etu-ready`, `POST /api/hospitals/:id/handover` | `hospital` |
| **Patient Records (M5)** | `POST /api/patient-records`, `GET /api/patient-records/incident/:incidentId`, `PUT /api/patient-records/:id`, `DELETE /api/patient-records/:id` | `crew`, `hospital`, `admin` |
| **Dispatch Logs (M6)** | `GET /api/dispatch-logs`, `GET /api/dispatch-logs/stats`, `GET /api/dispatch-logs/:id` | `dispatcher`, `admin` |
| | `POST /api/dispatch-logs/assign`, `POST /api/dispatch-logs/reassign`, `PUT /api/dispatch-logs/:id`, `DELETE /api/dispatch-logs/:id` | `dispatcher`, `admin` |

## 7. Socket.io Real-Time Events

### Rooms (`socket.emit('room:join', roomName)`)
- `dispatcher` — All logged-in Dispatchers
- `crew:<ambulanceId>` — Specific Ambulance Crew
- `hospital:<hospitalId>` — Specific Hospital ETU Portal
- `incident:<trackingCode>` — Caller live tracker

### Events & Payloads
| Event Name | Direction | Payload |
| :--- | :--- | :--- |
| `incident:created` | Server -> `dispatcher` | `{ incident }` |
| `dispatch:assigned` | Server -> `crew:<id>`, `incident:<code>`, `dispatcher` | `{ incidentId, trackingCode, ambulance, dispatchLog }` |
| `dispatch:reassigned` | Server -> old `crew`, new `crew`, `incident:<code>`, `dispatcher` | `{ incidentId, oldAmbulanceId, newAmbulance, reason }` |
| `ambulance:location` | Crew -> Server -> `dispatcher`, `incident:<code>`, `hospital:<id>` | `{ ambulanceId, trackingCode, hospitalId, lat, lng, etaMinutes }` |
| `ambulance:statusUpdated` | Crew -> Server -> `dispatcher`, `incident:<code>`, `hospital:<id>` | `{ incidentId, ambulanceId, status, trackingCode }` |
| `ambulance:trafficDelay` | Crew -> Server -> `dispatcher`, `incident:<code>` | `{ ambulanceId, incidentId, isDelayed, updatedEtaMinutes }` |
| `hospital:preArrivalAlert` | Server -> `hospital:<id>` | `{ incident, ambulance, patientRecord, etaMinutes }` |
| `hospital:etuReady` | Hospital -> Server -> `crew:<id>`, `dispatcher` | `{ incidentId, hospitalId, bayNote, confirmedAt }` |
| `hospital:handoverConfirmed` | Hospital -> Server -> `crew:<id>`, `dispatcher`, `incident:<code>` | `{ incidentId, ambulanceId, completedAt }` |

## 8. Local Setup & Running Guide

### Prerequisites
- **Node.js v20+** and **npm**
- **Git** (use your **real name** on your GitHub profile per the module brief)
- **MongoDB** (local install or **Docker Desktop**)

### First-Time Setup
```bash
git clone https://github.com/SenumiCosta/ambulance-dispatch-system.git
cd ambulance-dispatch-system
git checkout dev
git pull origin dev
git checkout -b <your-branch-name>
```

### Environment & Dependencies
```bash
# Backend
cd server
cp .env.example .env
npm install

# Frontend
cd ../client
cp .env.example .env
npm install
```

### Run the Application
- **Docker Compose (Full Stack):**
  ```bash
  docker compose up --build
  ```
  - Frontend: `http://localhost:3000`
  - Backend Health Check: `http://localhost:5000/api/health`

- **Local Dev Servers (Hot Reload):**
  - Terminal 1 (`server/`): `npm run dev`
  - Terminal 2 (`client/`): `npm run dev` (`http://localhost:5173`)

## 9. Testing, CI/CD & Pull Request Rules

Run these locally before pushing—**GitHub Actions** runs the exact same checks on every push and Pull Request:

```bash
# Inside server/
npm run lint
npm test

# Inside client/
npm run lint
npm run build
```

### Git Flow Rules
1. **Never push directly to `main` or `dev`**.
2. **Never** commit `node_modules/` or `.env` files.
3. Work strictly inside your own module folder (`server/src/modules/<entity>/`) and feature branch (`feat/*`).
4. Push your branch and open a **Pull Request -> `dev`**:
   ```bash
   git add .
   git commit -m "feat(<module>): short description"
   git push -u origin <your-branch-name>
   ```
5. Ensure all **3 GitHub Actions checks** (`Backend Lint & Tests`, `Frontend Lint & Build`, `Verify Docker Images`) pass green and make a pull request to dev branch.**Don't merge to dev brach**.
6. Sync with `dev` regularly:
   ```bash
   git checkout dev
   git pull origin dev
   git checkout <your-branch-name>
   
   ```

