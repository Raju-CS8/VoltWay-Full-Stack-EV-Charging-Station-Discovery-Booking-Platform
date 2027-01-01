<div align="center">

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:052e16,50:15803d,100:4ade80&height=220&section=header&text=VoltWay&fontSize=72&fontColor=ffffff&animation=fadeIn&fontAlignY=38&desc=EV%20charging%20discovery,%20booking%20and%20live%20sessions&descAlignY=60&descSize=18" width="100%" alt="VoltWay header" />

<img src="https://readme-typing-svg.demolab.com?font=Fira+Code&size=20&pause=1000&color=16A34A&center=true&vCenter=true&width=700&lines=Find+a+charger+on+a+live+map;Book+a+slot+that+cannot+be+double+booked;Watch+energy+and+cost+update+in+real+time;Built+end+to+end+with+FastAPI%2C+React+and+PostgreSQL" alt="Typing summary" />

<br/>

[![Live App](https://img.shields.io/badge/Live_App-Open-15803d?style=for-the-badge&logo=vercel&logoColor=white)](https://volt-way-full-stack-ev-charging-sta.vercel.app)
[![API Docs](https://img.shields.io/badge/API_Docs-Swagger-009688?style=for-the-badge&logo=swagger&logoColor=white)](https://chargeslot-api.onrender.com/docs)
[![CI](https://github.com/Raju-CS8/VoltWay-Full-Stack-EV-Charging-Station-Discovery-Booking-Platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Raju-CS8/VoltWay-Full-Stack-EV-Charging-Station-Discovery-Booking-Platform/actions)

![Python](https://img.shields.io/badge/Python-3.10-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![SQLAlchemy](https://img.shields.io/badge/SQLAlchemy-D71F00?logo=sqlalchemy&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Leaflet](https://img.shields.io/badge/Leaflet-199900?logo=leaflet&logoColor=white)

</div>

> **Demo notice:** charger availability, charging sessions and payments are simulated. No hardware is controlled and no money is collected.
> The backend runs on a free tier, so the **first request after a quiet period can take about a minute**.
> The application appears in the interface under its working name, **ChargeSlot**.

---

## ⚡ Beyond a basic booking app

A booking form that saves a row is easy. The harder questions are what happens when requests collide, messages repeat, devices go silent or a token is stolen. VoltWay is designed around those questions.

| Problem | How VoltWay handles it |
|---|---|
| Many drivers want the same slot at the same instant | Row locks, backed by a **PostgreSQL exclusion constraint** that rejects overlapping bookings inside the database |
| A double click or network retry | A per-driver **idempotency key** returns the original booking |
| A driver never arrives | The booking **expires** after the check-in window and frees the slot |
| A meter reading arrives twice or late | Readings are **running totals** with sequence numbers, so the bill does not change |
| A charger stops responding | A missed **heartbeat** marks it offline |
| A charger develops a fault mid-session | The session ends and **only recorded energy** is billed |
| Screens going stale | **Database triggers → LISTEN/NOTIFY → WebSocket**, sent after commit |
| A stolen refresh token is replayed | Tokens **rotate**, and reuse ends every session |

---

## 🎯 What it does

<table>
<tr>
<td width="33%" valign="top">

### 🚗 Driver
- Map search with connector, power, price and availability filters
- Slot booking, cancel and check-in
- Live session with energy, cost and time left
- Stop charging and printable receipt
- In-app notifications and reminders
- Report a charger problem

</td>
<td width="33%" valign="top">

### 🏢 Station owner
- Add and edit stations and chargers
- Set connector, power and price
- Mark chargers out of service
- Dashboard with today's bookings, live charger status and simulated revenue
- Resolve problem reports

</td>
<td width="33%" valign="top">

### 🛡️ Admin
- Approve or reject stations with a reason
- Search, suspend and restore users
- Audit log of admin decisions

</td>
</tr>
</table>

Every account has email verification, password reset, profile settings, light and dark themes, and log out of all devices. In this demo, email links are written to the server log instead of being sent.

---

## 🏗️ System design

```mermaid
flowchart LR
    U[Browser<br/>React + TypeScript] -->|REST /api/v1| V[Vercel<br/>static app + proxy]
    V --> API[FastAPI on Render]
    U <-->|WebSocket| API
    S[Charger simulator] -->|heartbeat and readings<br/>device key| API
    API --> SV[Services<br/>business rules]
    SV --> R[Data access]
    R --> DB[(PostgreSQL)]
    DB -->|LISTEN / NOTIFY| API
    M[Background monitor] --> SV
```

- **Routes** handle HTTP, validation and role checks.
- **Services** hold booking, charging, station and account rules.
- **Repositories** hold the main database queries.
- **The database** enforces invariants that application code alone cannot guarantee under concurrency.

---

## 🧠 Engineering deep dive

### 1. No double booking

```sql
ALTER TABLE bookings
ADD CONSTRAINT ex_bookings_no_overlap
EXCLUDE USING gist (
    charger_id WITH =,
    tstzrange(start_at, end_at) WITH &&
)
WHERE (status IN ('CONFIRMED', 'ACTIVE'));
```

```mermaid
sequenceDiagram
    participant A as Driver A
    participant B as Driver B
    participant API
    participant DB as PostgreSQL
    A->>API: Book 10:00
    B->>API: Book 10:00
    API->>DB: A locks the charger row
    API->>DB: B waits for the lock
    DB-->>API: A saved and committed
    API-->>A: 201 Confirmed
    DB-->>API: B now sees the overlap
    API-->>B: 409 Slot taken
```

Locks are always taken in the same order (driver, then charger), which avoids deadlocks between booking requests. The constraint remains as the final safety net.

**Verified by test:** 20 concurrent requests for one slot give exactly **one success and 19 rejections**.

### 2. Booking as a state machine

```mermaid
stateDiagram-v2
    [*] --> CONFIRMED
    CONFIRMED --> ACTIVE : check in
    CONFIRMED --> CANCELLED : driver cancels
    CONFIRMED --> EXPIRED : no check in
    ACTIVE --> COMPLETED : stop or time over
    ACTIVE --> FAILED : charger fault
```

Allowed transitions are declared in one table, not scattered through the code.

### 3. Billing that tolerates unreliable messages

- Money is stored in **whole paise** and calculated with integer arithmetic.
- The price is **saved at booking time**, so later price changes do not affect a booking.
- Pricing sits behind a **strategy interface**.
- `UNIQUE(session_id, sequence)` stops a repeated reading being stored twice.

### 4. Real-time updates

PostgreSQL triggers publish changes only when a transaction commits. The API forwards them over WebSocket, and private booking events reach only their owner. The browser treats an event as a signal to reload from the API, and reconnects with exponential backoff.

### 5. Security

| Area | Implementation |
|---|---|
| Passwords | Argon2 hashing |
| Access | Short-lived JWT held in memory |
| Sessions | Rotating refresh token in an HTTP-only, SameSite cookie, stored hashed |
| Concurrent refresh | One request at a time, using a shared promise and the Web Locks API |
| Abuse | Login attempt limit using an atomic PostgreSQL upsert |
| Enumeration | Same reply for unknown email and wrong password |
| Authorisation | Role and ownership checks on the server |
| Devices | Secret key compared in constant time |

---

## 🔌 Charger simulator

The simulator behaves like a charger: it sends a heartbeat every 10 seconds and energy readings while a session runs. It can also inject failures.

```powershell
.\backend\.venv\Scripts\python.exe simulator\simulator.py CHARGER_ID --speed 10
```

| Command | Scenario |
|---|---|
| `offline` | Stops sending heartbeats |
| `fault` | Reports a faulty charger |
| `duplicate` | Sends a reading again |
| `late` | Sends an older reading |
| `recover` | Returns to normal |

To target a deployed API, add `--api https://HOST/api/v1` and set `DEVICE_KEY` in the terminal.

---

## 🗄️ Data model

```mermaid
erDiagram
    USERS ||--o{ STATIONS : owns
    USERS ||--o{ BOOKINGS : makes
    USERS ||--o{ NOTIFICATIONS : receives
    STATIONS ||--o{ CHARGERS : has
    CHARGERS ||--o{ BOOKINGS : reserved_by
    BOOKINGS ||--o| SESSIONS : starts
    SESSIONS ||--o{ METER_READINGS : records
    CHARGERS ||--o{ FAULT_REPORTS : has
```

Supporting tables: `tokens`, `login_attempts` and `audit_logs`. Schema changes are versioned with **Alembic**.

---

## 🧪 Testing and quality

| Layer | Tool | Coverage |
|---|---|---|
| Backend | pytest, real PostgreSQL | 33 tests: auth, access, stations, booking concurrency, billing |
| Frontend | Vitest | 5 tests: token renewal, retries, errors |
| End to end | Playwright | 2 browser tests: route guard, book and cancel |
| Load | Locust | Public search and station pages |
| CI | GitHub Actions | Backend tests, frontend tests and build |

**Load test result** (local laptop, small dataset, 50 simulated users, 1 minute):

| Requests | Failures | Median | 95th percentile | 99th percentile |
|---:|---:|---:|---:|---:|
| 1,388 | 0 | 15 ms | 56 ms | 150 ms |

These figures describe that local run, not the hosted service.

---

## 📡 API overview

Base path: `/api/v1`. Interactive documentation: [Swagger UI](https://chargeslot-api.onrender.com/docs).

| Area | Endpoints |
|---|---|
| Auth | `/auth/signup`, `verify`, `login`, `refresh`, `logout`, `forgot`, `reset` |
| Discovery | `/stations`, `/stations/{id}` |
| Booking | `/bookings`, `cancel`, `check-in`, `/chargers/{id}/availability` |
| Charging | `/sessions/{bookingId}`, `stop`, `/ws` |
| Owner | `/owner/stations`, `/owner/dashboard`, `/owner/reports` |
| Admin | `/admin/stations`, `/admin/users` |
| Account | `/account`, `/notifications` |
| Device | `/device/chargers/{id}/heartbeat`, `readings` |

---

## 🚀 Run locally (Windows, PowerShell)

Requirements: Python 3.10+, Node.js 22, PostgreSQL, Git.

<details>
<summary><b>1. Database</b></summary>

Run in `psql` as the `postgres` user:

```sql
CREATE ROLE chargeslot LOGIN;
\password chargeslot
CREATE DATABASE chargeslot OWNER chargeslot;
CREATE DATABASE chargeslot_test OWNER chargeslot;
```
</details>

<details>
<summary><b>2. Backend</b></summary>

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
Copy-Item .env.example .env
```

Fill in `DATABASE_URL`, `JWT_SECRET_KEY`, `DEVICE_KEY` and any other empty or missing values. Then:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.create_admin
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app
```

Optional demo stations, after signing up a station owner:

```powershell
.\.venv\Scripts\python.exe -m app.seed OWNER_EMAIL
```
</details>

<details>
<summary><b>3. Frontend</b></summary>

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173
</details>

<details>
<summary><b>4. Tests</b></summary>

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
cd ..\frontend
npm test
npx playwright test
```

Playwright needs both servers running, `E2E_EMAIL`, `E2E_PASSWORD` and an approved station.
</details>

---

## 📁 Project structure

```text
backend/     FastAPI app, Alembic migrations, pytest tests
frontend/    React app, Vitest and Playwright tests
simulator/   Simulated charger
loadtest/    Locust scenario
.github/     CI workflow
render.yaml  Render infrastructure definition
```

---

## 🛣️ Roadmap

- Email delivery provider and payment gateway
- Real charger integration
- Docker setup

---

<div align="center">

## 👨‍💻 Author

**Raju** · Full Stack and AI/ML Engineering · MCA, CHRIST (Deemed to be University), Bengaluru

[![GitHub](https://img.shields.io/badge/GitHub-Raju--CS8-181717?style=for-the-badge&logo=github)](https://github.com/Raju-CS8)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-Connect-0A66C2?style=for-the-badge)](https://linkedin.com/in/raju-p-08737a2a5)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:4ade80,50:15803d,100:052e16&height=120&section=footer" width="100%" alt="" />

</div>