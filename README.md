# Meridian Logistics Group — Operations Control

A practical warehouse and shipment control app for **Meridian Logistics Group**. It gives employees the day-to-day tools, managers a live view of performance, and administrators control over people and permissions.

The app is built with React + Vite on the front and Express + Prisma + SQLite on the back. It runs locally with almost no setup, and it is structured so the SQLite database can later be swapped for PostgreSQL or MySQL.

---

## What you can do

- Register and track shipments with automatic `SHP-YYYY-NNNN` references.
- Update shipment status and keep a full history of every change.
- Watch **live tracking** on a map, with a GPS trail, milestone progress, and an automatically refreshed ETA.
- Share GPS from a driver's browser, or use **Send demo ping** when you do not have a device handy.
- Manage stock per warehouse, record IN/OUT/SET movements, and see low-stock alerts.
- Create users, change roles, and keep warehouse access scoped.
- Run daily/monthly reports and export CSV files.
- See live updates across open screens using Server-Sent Events (SSE).

The dashboard refreshes every 15 seconds. Shipments, inventory, and tracking use SSE so other people's changes show up without a manual refresh. Reports stay on demand because they are heavier to calculate.

---

## Quick start

You need **Node 24** (see `.nvmrc`).

```bash
# Install dependencies
npm --prefix server install
npm --prefix client install

# Create your local environment file
cp server/.env.example server/.env
# Then replace JWT_SECRET with a long random value.

# Create demo data
npm run seed

# Terminal 1 — API on http://127.0.0.1:5000
npm run dev

# Terminal 2 — web app on http://127.0.0.1:5173
npm run dev:client
```

Open `http://127.0.0.1:5173` and sign in with one of these demo accounts:

| Role | Email | Password |
| --- | --- | --- |
| Administrator | `admin@logistics.com` | `password123` |
| Manager | `manager.jnb@logistics.com` | `password123` |
| Employee | `employee.jnb@logistics.com` | `password123` |

On Windows PowerShell, use `Copy-Item server\.env.example server\.env` instead of `cp`.

---

## Environment

`server/.env` is not committed. A starting template lives at `server/.env.example`.

```env
PORT=5000
JWT_SECRET=replace-with-a-long-random-secret
DATABASE_URL=file:./dev.db
CORS_ORIGIN=http://127.0.0.1:5173,http://localhost:5173
```

In production, set these as environment variables on your host rather than committing them.

---

## Roles, briefly

- **Admin** can see every warehouse and manage users.
- **Manager** is tied to one warehouse and can view staff, reports, and create products.
- **Employee** is tied to one warehouse and works with shipments and stock.

The server enforces access. Hiding a button in the UI is never the only protection. Non-admin tracking reads are allowed for shipments that either leave or arrive at their warehouse; GPS writes are limited to the origin warehouse.

---

## How the pieces talk

```text
Browser (React SPA)
   │  REST + Bearer JWT
   ▼
Vite dev server  ── /api/* proxy ──▶  Express API
                                       │
                                       ▼
                                  Prisma / SQLite
```

The browser talks only to the Vite origin during development. Vite proxies `/api/*` to Express, so there are no CORS surprises locally. In production, serve `client/dist` from any static host and route `/api/*` to the API.

For live updates, the browser opens one SSE stream at `GET /api/events?token=...`. `EventSource` cannot set an Authorization header, so the JWT is passed in the query string. The server validates it before opening the stream and scopes events by warehouse.

---

## Live tracking

Open **Shipments → View** on a shipment and scroll to **Live tracking**.

You will see:

- an OpenStreetMap map with origin, destination, GPS trail, and current position
- a moving marker that updates as new pings arrive
- a milestone progress bar: registered → picked up → on the road → arrived → delivered
- an ETA calculated from the planned delivery time and observed speed
- a short confidence label, because estimates are estimates

Two ways to feed it:

1. **Share my GPS** uses `navigator.geolocation.watchPosition()` in the driver's browser. Browsers require HTTPS for this, except on `localhost`.
2. **Send demo ping** advances the shipment along its route using the seeded warehouse coordinates. This is useful for demos, tests, and environments without a GPS device.

GPS pings are throttled in the browser and coalesced on the client. The server keeps the full trail, recalculates progress and ETA, infers milestones from status changes and geofences, then broadcasts small SSE events to viewers.

Real background tracking on mobile is limited by browser rules. For a driver who needs location updates while the screen is off, use a native wrapper or a telematics provider. The API shape is the same: just POST to `/api/shipments/:id/location`.

Map tiles come from OpenStreetMap, so the browser needs internet access to draw the map. The rest of the app works offline from the local API.

---

## Main endpoints

```text
POST   /api/auth/login
GET    /api/auth/me
GET    /api/events                         SSE stream (JWT via ?token=)

GET    /api/warehouses
GET    /api/dashboard/stats

GET    /api/shipments
POST   /api/shipments
GET    /api/shipments/delayed
GET    /api/shipments/:id
PATCH  /api/shipments/:id/status
GET    /api/shipments/:id/tracking
POST   /api/shipments/:id/location
POST   /api/shipments/:id/tracking/simulate

GET    /api/inventory
GET    /api/inventory/low-stock
GET    /api/inventory/movements
GET    /api/products
POST   /api/products
PATCH  /api/inventory/:id

GET    /api/employees
GET    /api/employees/activity
POST   /api/employees
PATCH  /api/employees/:id

GET    /api/reports/summary
GET    /api/reports/inventory-movement
GET    /api/reports/delayed-shipments
GET    /api/reports/warehouse-performance
```

---

## Tests

```bash
# Frontend unit/component tests
npm --prefix client test

# Backend API and integration tests
npm --prefix server test

# Both together
npm test

# Full-stack browser tests (first time only)
npx playwright install chromium
npm run test:e2e
```

Backend tests use `server/prisma/test.db`. Playwright uses `server/prisma/e2e.db`. Both are recreated from the Prisma schema and seeded automatically; neither touches your `dev.db`.

E2E tests cover login by role, live inventory updates between two users, CSV export, map/progress/ETA updates, and browser GPS sharing. Playwright starts temporary API and web servers on ports 5000 and 5173, so stop anything already using those ports first.

---

## GitHub Actions

`.github/workflows/ci.yml` runs on pushes to `main`/`master`, pull requests, and manual dispatch:

1. lint, typecheck, and production build
2. frontend and backend tests
3. Playwright full-stack E2E, with failure artifacts uploaded

CI uses Node 24 from `.nvmrc` and the committed lockfiles. It supplies test-only secrets; real production secrets belong in your hosting platform.

---

## Production notes

```bash
npm run build
npm start
```

Before going live:

- set a strong `JWT_SECRET`, real `DATABASE_URL`, and your production origin in `CORS_ORIGIN`
- apply migrations with `npx prisma migrate deploy` in `server/`
- serve `client/dist` as static files and proxy `/api/*` to the API
- allow location permissions on the driver-facing origin
- for SSE behind nginx, disable proxy buffering and keep the read timeout above the 25-second heartbeat

A tiny nginx example:

```nginx
location /api/events {
    proxy_pass http://127.0.0.1:5000;
    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_buffering off;
    proxy_cache off;
    proxy_read_timeout 300s;
}
```

---

## Project layout

```text
client/
  src/components/       UI screens and the tracking map
  src/lib/              API client, live events, table + tracking helpers
  src/test/             frontend test setup
server/
  prisma/               schema, migrations, seed
  src/index.ts          Express routes and auth
  src/events.ts         SSE hub
  src/tracking.ts       distance, progress, ETA, milestone logic
  test/                 backend tests
e2e/                    Playwright specs and database setup
.github/workflows/      CI pipeline
```

---

## Brand notes

The navy-and-teal compass in `comp logo.png` is the company mark. Navy is the primary colour, teal marks live/successful states, amber warns, and red is reserved for delayed or critical states. The in-app **Company** page documents locations and the role guide.
