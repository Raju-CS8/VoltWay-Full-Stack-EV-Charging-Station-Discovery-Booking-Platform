# VoltWay (ChargeSlot): EV charging station discovery and booking

A web application where drivers find EV charging stations on a map, station owners
manage chargers, and admins approve stations. Slot booking, live charging sessions
and billing are planned.

> **Status: under development.** It does not control real chargers or take real
> money. Chargers, live status and payments are planned as simulations.

## Objectives

- Show approved charging stations on a map with search and filters.
- Let a driver reserve a charger slot without any double booking.
- Let owners manage stations, chargers and prices.
- Let admins review stations, with a record of their decisions.

## Progress

| Phase | Scope | Status |
|---|---|---|
| 1 | Setup, signup, email verification, login, password reset, roles | Built |
| 2 | Stations, chargers, admin approval, activity log | Built |
| 3 | Map, search, filters, station details | Built; search has no automated tests |
| 4 | Booking: slots, cancel, check-in, expiry | Built; owner booking view and reminders not built |
| 5 | Charger simulator, live sessions, billing | Built (simulated) |
| 6 | Dashboards, notifications, faults, settings | Built; notification preferences not built |
| 7 | Testing and deployment | CI, tests and load test done; Docker skipped; Vercel and Render pending |

## Tech stack

| Layer | Tools |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, React Router, Leaflet, OpenStreetMap |
| Backend | Python, FastAPI, Pydantic, SQLAlchemy, Alembic |
| Database | PostgreSQL with the `btree_gist` extension |
| Security | Argon2 password hashing, JWT access tokens, rotating refresh tokens |
| Testing | pytest |

## Architecture

```text
React app -> REST API (/api/v1) -> services -> repositories -> PostgreSQL
```

- **Routes** handle HTTP and role checks.
- **Services** hold the business rules.
- **Repositories** hold database queries.

## Design decisions

- **No double booking:** a PostgreSQL exclusion constraint rejects overlapping
  confirmed or active bookings for the same charger.
- **Sessions:** the access token stays in browser memory. The refresh token is in an
  HTTP-only cookie, works once, and reuse ends all sessions.
- **Login limit:** attempts are counted in PostgreSQL, keyed by address and email.
- **Approval:** changing a station's address or location sends it back for review.
- **Money:** stored as whole paise.

## User flow

- **Driver:** sign up, verify email, log in, search the map, view station details.
- **Owner:** sign up, add a station and chargers, wait for approval.
- **Admin:** review waiting stations, approve or reject with a reason.

## Run locally (Windows, PowerShell)

You need Python 3.10+, Node.js 20.19+ or 22.12+, PostgreSQL and Git.

### 1. Database

In `psql` as the `postgres` user:

```sql
CREATE ROLE chargeslot LOGIN;
\password chargeslot
CREATE DATABASE chargeslot OWNER chargeslot;
CREATE DATABASE chargeslot_test OWNER chargeslot;
```

### 2. Backend

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.lock
Copy-Item .env.example .env
```

In `.env`, set `DATABASE_URL`
(`postgresql+psycopg://chargeslot:PASSWORD@localhost:5432/chargeslot`) and
`JWT_SECRET_KEY` (at least 32 characters). Then:

```powershell
.\.venv\Scripts\python.exe -m alembic upgrade head
.\.venv\Scripts\python.exe -m app.create_admin
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --reload-dir app
```

API documentation: http://127.0.0.1:8000/docs

### 3. Frontend

```powershell
cd frontend
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173/login. In development, verification and reset links are
printed in the backend terminal instead of being emailed.

## Charger simulator

From the project root, with the backend running: `.\backend\.venv\Scripts\python.exe simulator\simulator.py CHARGER_ID`

## API overview (prefix `/api/v1`)

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/signup`, `verify`, `login`, `refresh`, `logout`, `forgot`, `reset` |
| User | `GET /users/me` |
| Public | `GET /stations`, `GET /stations/{id}` |
| Booking | `GET, POST /bookings`; `POST /bookings/{id}/cancel`, `check-in`; `GET /chargers/{id}/availability` |
| Owner | `GET, POST /owner/stations`; `PUT /owner/stations/{id}`; `POST .../chargers`; `PUT .../chargers/{chargerId}` |
| Admin | `GET /admin/stations/pending`; `POST /admin/stations/{id}/approve`, `reject` |

## Tests

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest
```

Tests cover authentication, access control, the login limit and station rules. They
use the `chargeslot_test` database and clear its tables. Frontend: `npm test` (API client) and `npx playwright test` (browser journey, needs both servers and `E2E_EMAIL`, `E2E_PASSWORD`).

## Git workflow

`feature/*` branches merge into `develop` through pull requests. `main` is for
releases.

## Before any real or public use

Real charger integration, a payment gateway, an email provider, legal terms and a
privacy policy, a security review, backups and monitoring are all still required.



## Load test (local laptop, little data, 2027-01-01)

50 users for 1 minute on public read endpoints: 1,388 requests, 0 failures, median 15 ms, 95th percentile 56 ms, 99th percentile 150 ms.


## Live demo

https://volt-way-full-stack-ev-charging-sta.vercel.app (simulated chargers and payments)
