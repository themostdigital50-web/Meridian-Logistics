# Meridian Logistics Group — Operations Control

A web-based, multi-location shipment and warehouse management system for **Meridian Logistics Group**. It gives employees fast operational tools, managers a central view of performance, and administrators full control of access and configuration.

## Company documentation

The company mark is the navy-and-teal compass supplied as `comp logo.png`. It appears in the application sidebar, the login screen, the report masthead, exported reports, and the in-app **Company** page.

| Brand colour | Hex | Use |
| --- | --- | --- |
| Deep navy | `#16335A` | Primary — sidebar, headers, actions, navigation |
| Cool slate | slate palette | Secondary surfaces, borders and muted text |
| White | `#FFFFFF` | Main interface background |
| Teal | `#00B1A4` | Accent — successful operations, active states, indicators |
| Amber | amber palette | Warnings, pending shipments, low stock |
| Red | red palette | Critical alerts and delayed shipments |

Exported CSV reports are branded with the company name, report period, warehouse context and generation timestamp. The in-app Company page documents locations, brand standards and the role-based access guide.

## Architecture and communication

```
Browser (React SPA)
   │  JSON over HTTPS/HTTP  ·  Authorization: Bearer <JWT>
   ▼
Vite dev server (port 5173) ── /api/* proxy ──▶ Express API (port 5000)
                                                    │
                                                    │ Prisma ORM
                                                    ▼
                                              SQLite (prisma/dev.db)
```

- **Frontend → backend:** The React app calls REST endpoints under `/api`. In development, Vite proxies those calls to the Express API, so the browser only talks to one origin (no CORS surprises). In production the built `client/dist` can be served by any static host with `/api` routed to the API.
- **Backend → database:** All persistence goes through Prisma. The schema models warehouses, users, products, per-warehouse stock, shipments, shipment items, shipment history, activity logs, and an immutable stock-movement ledger.
- **Authentication:** `POST /api/auth/login` verifies a bcrypt hash and issues a signed JWT (12 hours). Every other endpoint verifies the token; role checks run on the server, not just in the UI.

## Technology choices and why

| Layer | Choice | Reason |
| --- | --- | --- |
| UI | React 19 + TypeScript + Vite | Fast, typed, component-based; quick iteration and a small production bundle. |
| Styling | Tailwind CSS v4 | Consistent enterprise design tokens; light theme, navy primary, restrained borders/shadows; responsive without custom CSS frameworks. |
| Icons | lucide-react | Clean, uniform icon set that suits an enterprise UI. |
| API | Node.js + Express 5 + TypeScript | Simple, explicit REST surface; easy to host anywhere Node runs. |
| Data access | Prisma 6 | Typed queries, migrations, and portable schema — the same model can later target PostgreSQL/MySQL without rewriting queries. |
| Database | SQLite | Zero setup for this deployment; can be swapped for a server database via `DATABASE_URL` when the client scales. |
| Auth | JWT + bcryptjs | Stateless sessions, role claims in the token, no server-side session store. |

## Roles and permissions

| Capability | Administrator | Manager | Employee |
| --- | --- | --- | --- |
| Manager dashboard (all metrics) | ✅ | ✅ | ✅ (operational metrics/alerts only) |
| Employee activity, audit logs, warehouse performance | ✅ | ✅ | ❌ |
| Register / track / update shipments | ✅ | ✅ | ✅ |
| Adjust stock, view movement ledger | ✅ | ✅ | ✅ (own warehouse) |
| Register products | ✅ | ✅ | ❌ |
| View employees | ✅ | ✅ (own warehouse) | ❌ |
| Create / edit users, roles and permissions | ✅ | ❌ | ❌ |
| Reports and CSV export | ✅ | ✅ | ❌ |
| Warehouse context switching | All warehouses | Own warehouse | Own warehouse |

Employees are always scoped to their own warehouse on the server; changing a URL or token cannot grant access to sensitive reports or management settings.

## Features delivered

1. **Manager dashboard** — total/incoming/outgoing shipments, pending/in-transit/delayed/completed, on-time rate, total inventory units, low-stock alerts, warehouse activity, employee activity, recent audit log, and a 14-day shipment trend chart. Auto-refreshes every 15 seconds.
2. **Shipment management** — register shipments with auto-generated `SHP-YYYY-NNNN` references, destination address/warehouse, line items, status updates with notes, full history timeline, delayed filter, search, sorting and pagination.
3. **Inventory management** — product registration, per-warehouse stock, IN/OUT/SET adjustments with reasons, low-stock badges and alerts, and a stock movement ledger.
4. **Employee management** — staff list, create accounts, change roles/warehouses (admin only), activity overview, and an explicit permissions matrix.
5. **Reporting** — daily/monthly shipment reports, status breakdown, inventory movement summary, delayed shipment report with days overdue, warehouse performance statistics, audit log, and CSV export.
6. **Access control** — enforced by middleware on every protected endpoint and reflected in the sidebar navigation.

## Running locally

```bash
# First time
npm --prefix server install
npm --prefix client install
cp server/.env.example server/.env # create local env; replace the JWT secret
npm --prefix server run seed        # creates warehouses, users, products, stock, shipments

# Terminal 1 - API (http://127.0.0.1:5000)
npm --prefix server run dev

# Terminal 2 - Web app (http://127.0.0.1:5173)
npm --prefix client run dev
```

Demo accounts (password `password123`): `admin@logistics.com`, `manager.jnb@logistics.com`, `employee.jnb@logistics.com`.

You can also run these from the project root: `npm run dev` (API), `npm run dev:client` (web), `npm start` (API in production mode), `npm run seed`, `npm run build`.

Production build: `npm run build`. Then serve `client/dist` statically and run `npm start`.

**If the API prints "running on port 5000" and immediately exits:** another process is already listening on port 5000. Find and stop it with `Get-NetTCPConnection -LocalPort 5000 -State Listen` (PowerShell) or `netstat -ano | findstr :5000`, then `Stop-Process -Id <PID> -Force`.

## Automated testing

```bash
# Frontend unit/component tests (Vitest + React Testing Library)
npm --prefix client test

# Backend API/integration tests (Vitest + Supertest + isolated SQLite test DB)
npm --prefix server test

# Everything unit + integration
npm test

# Full-stack end-to-end tests (Playwright + seeded isolated SQLite DB)
npx playwright install chromium   # once per machine
npm run test:e2e
```

Backend integration tests use `server/prisma/test.db`; Playwright uses `server/prisma/e2e.db`. Neither uses `server/prisma/dev.db`. Test databases are recreated, synchronized from the Prisma schema, and seeded automatically. E2E tests run against a production build and start temporary API/web servers on ports 5000/5173, so stop any existing processes on those ports first.

### GitHub Actions

`.github/workflows/ci.yml` runs three jobs on pushes to `main`/`master`, pull requests, and manual dispatches:

1. **Lint, typecheck, and build**
2. **Frontend and backend tests**
3. **Playwright full-stack E2E**, installing Chromium and uploading failure artifacts

CI uses Node from `.nvmrc`, `npm ci`, committed lockfiles, and non-production test secrets. No `.env` file is required in GitHub; configure production secrets in the hosting platform, not in this repository.

## Main endpoints

- `POST /api/auth/login`, `GET /api/auth/me`
- `GET /api/events` — Server-Sent Events stream (JWT via `?token=`; admins receive all warehouses, others only their own)
- `GET /api/warehouses`
- `GET /api/dashboard/stats`
- `GET/POST /api/shipments`, `GET /api/shipments/delayed`, `GET /api/shipments/:id`, `PATCH /api/shipments/:id/status`
- `GET /api/inventory`, `GET /api/inventory/low-stock`, `GET /api/inventory/movements`, `GET/POST /api/products`, `PATCH /api/inventory/:id`
- `GET/POST /api/employees`, `GET /api/employees/activity`, `PATCH /api/employees/:id`
- `GET /api/reports/summary`, `/inventory-movement`, `/delayed-shipments`, `/warehouse-performance`

## Using this for additional warehouses

The data model is warehouse-aware from the start: users, stock, shipments and activity logs all carry a warehouse scope, every query applies that scope, and registering a product automatically creates a zero-quantity stock row in **every** warehouse. To onboard another site, add a `Warehouse` record (via Prisma/seed, or the admin API in a later iteration), assign employees to it, and register products — no frontend redesign is needed.

If the client later needs hosted databases, change `DATABASE_URL` and the Prisma `provider`, run `prisma migrate dev`, and the application code stays the same.

## Suggested next milestones

- **M1 — Foundation (done):** schema, auth, RBAC, API shell, design system.
- **M2 — Operations (done):** shipment lifecycle, inventory ledger, dashboard, employee management.
- **M3 — Insight (done):** reporting suite, trend/status analytics, CSV export.
- **M4 — Hardening:** automated tests, rate limiting, configurable CORS, secret management, audit retention rules.
- **M5 — Deployment:** containerisation, hosted PostgreSQL, CI pipeline, admin UI for adding warehouses.
- **M6 — Integration:** barcode scanning, carrier tracking webhooks, email/SMS notifications.

## Notes

- Change `JWT_SECRET` in `server/.env` before any real deployment.
- CORS is restricted via `CORS_ORIGIN` in `server/.env` (comma-separated). It defaults to the local Vite origins; set it to your production frontend URL, e.g. `CORS_ORIGIN="https://logistics.example.com"`. Requests without an `Origin` header (mobile apps, curl, server-to-server) are still allowed.
#   M e r i d i a n - L o g i s t i c s  
 #   M e r i d i a n - L o g i s t i c s  
 