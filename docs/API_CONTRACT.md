# Ambulance Dispatch System — API & WebSocket Contract

## 1. Roles & Security Rules (RBAC)
- **Staff Roles:** `admin`, `dispatcher`, `crew`, `hospital`
- **No public staff registration:** Only `admin` can create staff accounts (`POST /api/crew/register`).
- **Callers / Patients:** No login required. Creating an incident returns a unique `trackingCode` (e.g. `EMG-4829A1`) used to track the assigned ambulance live.
- **Auth Header (for protected routes):** `Authorization: Bearer <jwt_token>`

---

## 2. MongoDB Schemas (6 CRUD Entities)

### 1. `Incident` (Member 1 — `server/src/modules/incidents`)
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

### 2. `Ambulance` (Member 2 — `server/src/modules/ambulances`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `vehicleNumber` | String (unique, required) | e.g., `WP-NA-1990` |
| `status` | String (enum) | `Available`, `Dispatched`, `On Scene`, `Transporting`, `Maintenance` |
| `currentLocation` | `{ lat: Number, lng: Number }` | Updated live via WebSockets |
| `isTrafficDelayed` | Boolean | Default `false` |
| `assignedCrew` | [ObjectId (`CrewMember`)] | |
| `medicalSupplies` | `[{ name: String, quantity: Number, unit: String }]` | Embedded equipment/supplies |

### 3. `CrewMember` / Staff Auth (Member 3 — `server/src/modules/crew`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `fullName` | String (required) | |
| `email` | String (unique, required) | Used for staff login |
| `passwordHash` | String (required) | Hashed with `bcryptjs` |
| `role` | String (enum, required) | `admin`, `dispatcher`, `crew`, `hospital` |
| `staffRole` | String (enum) | `Driver`, `Paramedic`, `Dispatcher`, `HospitalStaff`, `Admin` |
| `shiftStatus` | String (enum) | `On Duty`, `Off Duty` |
| `assignedAmbulance` | ObjectId (`Ambulance`) | Nullable (for `crew`) |
| `assignedHospital` | ObjectId (`Hospital`) | Nullable (for `hospital`) |

### 4. `Hospital` (Member 4 — `server/src/modules/hospitals`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `name` | String (required) | e.g., `National Hospital Colombo` |
| `location` | `{ lat: Number, lng: Number, address: String }` | Required |
| `emergencyHotline` | String | |
| `capabilities` | [String] | e.g., `["General ETU", "Trauma", "Cardiac", "Maternity"]` |
| `etuLoadStatus` | String (enum) | `Normal`, `Busy`, `Critical` (informational only) |

### 5. `PatientRecord` (Member 5 — `server/src/modules/patientRecords`)
| Field | Type | Notes |
| :--- | :--- | :--- |
| `incident` | ObjectId (`Incident`, required) | |
| `patientName` | String | Default `"Unknown"` |
| `age` | Number | Optional |
| `vitals` | `{ heartRate: Number, bloodPressure: String, spo2: Number, consciousness: String }` | Logged by Crew |
| `allergies` | String | Optional |
| `handoverNotes` | String | Viewed by Hospital ETU |
| `recordedBy` | ObjectId (`CrewMember`) | |

### 6. `DispatchLog` (Member 6 — `server/src/modules/dispatchLogs`)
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

---

## 3. REST API Endpoints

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

---

## 4. Socket.io Real-Time Events

### Rooms (joined via `socket.emit('room:join', roomName)`)
- `dispatcher` — All logged-in Dispatchers
- `crew:<ambulanceId>` — Specific Ambulance Crew
- `hospital:<hospitalId>` — Specific Hospital ETU Portal
- `incident:<trackingCode>` — Caller live tracker for that emergency

### Event Payloads
| Event Name | Direction | Payload |
| :--- | :--- | :--- |
| `incident:created` | Server → `dispatcher` | `{ incident }` |
| `dispatch:assigned` | Server → `crew:<id>`, `incident:<code >`, `dispatcher` | `{ incidentId, trackingCode, ambulance, dispatchLog }` |
| `dispatch:reassigned` | Server → old `crew`, new `crew`, `incident:<code >`, `dispatcher` | `{ incidentId, oldAmbulanceId, newAmbulance, reason }` |
| `ambulance:location` | Crew → Server → `dispatcher`, `incident:<code >`, `hospital:<id>` | `{ ambulanceId, trackingCode, hospitalId, lat, lng, etaMinutes }` |
| `ambulance:statusUpdated` | Crew → Server → `dispatcher`, `incident:<code >`, `hospital:<id>` | `{ incidentId, ambulanceId, status, trackingCode }` |
| `ambulance:trafficDelay` | Crew → Server → `dispatcher`, `incident:<code >` | `{ ambulanceId, incidentId, isDelayed, updatedEtaMinutes }` |
| `hospital:preArrivalAlert` | Server → `hospital:<id>` | `{ incident, ambulance, patientRecord, etaMinutes }` |
| `hospital:etuReady` | Hospital → Server → `crew:<id>`, `dispatcher` | `{ incidentId, hospitalId, bayNote, confirmedAt }` |
| `hospital:handoverConfirmed` | Hospital → Server → `crew:<id>`, `dispatcher`, `incident:<code >` | `{ incidentId, ambulanceId, completedAt }` |