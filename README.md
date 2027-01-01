# MP Swastik Doors ERP

Manufacturing ERP. **Stage 1: foundation and dashboard. Stage 2: master management.** All figures and records are fictional
sample data. Product specifications are illustrations, not verified company facts.

## Run

Needs Node.js 20.9 or newer.

```bash
npm install
npm run dev                  # development, http://localhost:3000
npm run build && npm start   # production
npm run lint
```

On the machine where this was set up, Node is a portable copy that is not on PATH.
In PowerShell, run this first in each new terminal:

```powershell
$env:Path = "$env:USERPROFILE\tools\node-v26.15.1-win-x64;$env:Path"
```

## API

| Endpoint | Returns |
| --- | --- |
| `GET /api/dashboard/summary` | KPIs, 12-month sales trend, order status counts |
| `GET /api/dashboard/production` | Totals for the eight production stages |
| `GET /api/dashboard/inventory` | Materials below minimum stock |
| `GET /api/dashboard/activity` | The eight latest activities |
| `GET /api/masters/seed` | The sample records used to fill empty browser storage |

`summary` accepts `range=last30` (default), `month`, `quarter`, `fy` (from 1 April) or
`custom&from=YYYY-MM-DD&to=YYYY-MM-DD` (up to one year). The range applies to sales, purchases
and completed orders; the other figures are current values.

Responses are `{ success, data, meta }` or `{ success: false, error: { code, message }, meta }`.
Invalid input returns 400, unexpected failures 500.

## Structure

```
src/
  app/(erp)/        pages inside the ERP shell
  app/api/          route handlers (thin)
  server/http/      response envelope and error handling
  server/services/  business calculations
  server/repositories/  DashboardRepository interface and mock implementation
  server/data/mock/ seeded sample data
  components/       layout, dashboard, shared, ui (shadcn-style)
  types/            domain, API and dashboard types
```

Flow: component → API route → service → repository interface → mock repository.

## Master records

Nine masters under `/masters`: products, raw materials, suppliers, customers, employees, machines,
warehouses, categories and units. There is no database, so records are kept in the browser's
localStorage under `mpsd.masters.v1`.

- Records belong to one browser on one device and address. Clearing site data removes them.
- There is no sign-in, so anyone using that browser can read and change them.
- Stored data that cannot be read is copied to a `.unreadable` key and replaced with the sample set.
  If storage is blocked, changes last only until the page is closed.
- **Settings > Reset sample data** discards all changes.
- The dashboard has its own sample data and does not read the master records.

```
src/
  types/masters.ts              record types
  masters/config/               one definition per master: fields, columns, filters
  masters/validation.ts         required, format, duplicate and reference checks
  masters/service.ts            save, status change, delete, code suggestion
  masters/repository.ts         MasterRepository interface
  masters/local-storage.repository.ts
  masters/store.ts              React binding and toasts
  components/masters/           generic list, form and detail screens
```

Records point to each other by ID. A referenced record can be deactivated but not deleted, and only
categories and units can be deleted at all.

To move to a database, implement `MasterRepository` and use it in `masters/store.ts`. The interface
is already asynchronous, but `load` returns every record at once, and the screens search, sort and
paginate in the browser. Large data volumes need that moved into queries. The checks in
`validation.ts` must then also run on the server.

## Adding a database later

For the dashboard, implement `DashboardRepository` (`src/server/repositories/dashboard.repository.ts`) and return it
from `createDashboardRepository` in `src/server/repositories/index.ts`. The UI, routes and
services stay as they are.

The service currently totals full record lists in memory. With real data volumes, move the date
filtering and totals into repository queries.

## Sample data

Dates are stored relative to today (India time), so the dashboard never goes stale. Calendar-month
chart figures shift slightly as the days move on.
