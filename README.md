# BDM Field Visit Management System

A mobile-friendly, BDM-first field visit planning, pre-visit outlet intelligence, GPS-assisted check-in, and management audit web application built for an Apple iPhone distributor operating across Tamil Nadu (Microsystems Forward Deployed Engineer assignment).

---

## 1. Overview & Problem Statement

### Business Context
The distributor manages **820 retail outlets** across **12 Tamil Nadu territories**, covered by **12 Business Development Managers (BDMs)**. At each counter visit, a BDM is expected to review monthly iPhone billing trends with the store owner, work through a short outlet-type-specific conversation checklist (maximum 5 items), identify blockers, follow up on payment remarks, and book the next order.

### The Core Problem
Existing field reporting relies on an untrusted historical visit log (`visit-log.csv`) with critical operational blind spots:
- Historical logs contain **no GPS coordinates** (`5,904` unverified rows), **after-hours check-ins** (`31`), **missing durations** (`811`), **`shop closed` / `owner not available` entries logged with positive duration** (`787`), and **cross-territory visits** (`286`).
- **Co-located outlets** in dense markets (such as Madurai) share identical or sub-100m GPS coordinates, making passive GPS proximity insufficient to prove which specific counter was visited.
- **Billing contraction** is severe: across `billing-monthly.csv` (`2026-02` through `2026-07`), **492** outlets appear in `billing-monthly.csv` (**328** outlets have no billing records), and out of **491** outlets active in Feb–Apr 2026, **200** stopped billing in Jun–Jul 2026 and **216** declined by more than 50%.

### Project Objectives
1. **Build for the BDM first:** Surface actionable pre-visit briefs, billing history, repeated historical issues, and concise 5-item checklists before and during a counter visit.
2. **Capture trustworthy live visits without false precision:** Combine device GPS capture and nearby candidate disambiguation with **mandatory explicit BDM outlet confirmation** (`explicitOutletConfirmed: true`).
3. **Preserve strict data provenance:** Separate read-only historical CSV records (`source = 'csv_import'`) from newly recorded in-app visits (`source = 'live_checkin'`), and never fabricate missing master data, beat plans, or outstanding balances.

---

## 2. Key Features & Modules

### BDM Workflow
- **BDM Dashboard (`/bdm`):** Territory KPI summary cards (Territory Outlets, Today's Planned Visits, Pending Follow-ups, Priority Outlets) with quick navigation into each focused workflow.
- **Today's Visit Plan (`/beat-plan`):** Starts **empty by default** (no official beat plan exists in the CSV data). BDMs manually search and add/remove planned stops per date with duplicate prevention.
- **Pending Follow-ups (`/follow-ups`):** Filters and prioritizes unfinished `live_checkin` visits (`in_progress` ready to resume & check out) alongside historical CSV visits flagged with follow-up remarks (`will order next week`, `collection pending`, `asked for better margin`, `display not as per norms`).
- **Priority Outlets (`/priority-outlets`):** Ranks territory outlets needing attention using deterministic rules (billing drop/stoppage, high July billing with ≤ 3 historical visits, `'collection pending'` remarks, or non-Active status with active billing).
- **All Outlets (`/outlets`):** Search by outlet code or name; filter by canonical town (12), actual outlet type (4), status (`Active`, `Dormant`, `Hold`, `Inactive`, `Unknown`), and BDM scope (`All Outlets`, `Territory Outlets`, `Historical Outside Territory`), with pagination and `+ Plan` / `Visit` actions.
- **Outlet Details (`/outlets/[code]`):** Displays master profile, data-quality notices (missing GPS, missing name, shared phone), collection remark indicator (without fabricated dues), BDM territory vs. historical relationships, 6-month billing bar breakdown, proposed 5-item counter checklist, pre-visit recommendations, and separated **Live App Visits** vs. **Historical CSV Log** sections.
- **Start Visit, Live Execution & Check-out Summary (`/visit/new`, `/visit/[id]`):**
  1. Select BDM and outlet (from Today's Plan or search).
  2. Capture optional device browser GPS + accuracy (`navigator.geolocation`), inspect nearby co-located candidates within a configurable radius (`100m` / `250m` / `500m`), and check the **required explicit BDM outlet confirmation**.
  3. Record type-specific checklist responses (max 5 items), purpose, remarks, issues flagged, optional `paymentCollected` (only what was collected during this live visit), and `nextOrderUnits` / `nextOrderValue`, then save progress or check out to view the visit receipt.

### Management Oversight
- **Management Dashboard (`/management`):** Four focused tabs (`BDM Performance`, `Coverage & Billing`, `Unproductive Visits`, `Audit & Suspicious`) tracking historical vs. live metrics, unvisited outlets and outlets with no billing records, high-value under-visited outlets, monthly unit/value contraction, and flagged anomalies.
- **Persistent Navigation (`components/AppSidebar.js`):** Responsive left sidebar (collapsible on desktop, drawer on mobile) with an active BDM demo switcher (`BDM001`–`BDM012`).

---

## 3. System Architecture & Workflow

```text
+-------------------------------------------------------------------+
| Next.js 16 App Router (Server + Client Components, Tailwind v4)   |
|  Pages: /bdm, /beat-plan, /follow-ups, /priority-outlets,         |
|         /outlets, /outlets/[code], /visit/new, /visit/[id],       |
|         /management                                               |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Next.js Route Handlers (app/api/**)                               |
|  Consistent JSON envelopes ({ ok, data, meta } / { ok, error })   |
|  Input validation via lib/apiHelpers.mjs                          |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Domain & Normalization Layer (lib/*.mjs)                          |
|  importCsv.mjs · normalize.mjs · checklists.mjs · geo.mjs         |
|  intelligence.mjs · beatPlan.mjs · visits.mjs · queries.mjs       |
|  management.mjs · activeBdm.mjs                                   |
+---------------------------------+---------------------------------+
                                  |
                                  v
+-------------------------------------------------------------------+
| Persistent SQLite via sql.js (lib/db.mjs -> db/field-visit.db)    |
|  Serialized write transactions + atomic disk flush                |
|  (write temp file -> fsyncSync -> renameSync)                     |
+---------------------------------+---------------------------------+
                                  ^
                                  | (read-only bootstrap on first init)
                        data/*.csv (4 original CSVs)
```

---

## 4. Technology Stack

Exact versions from `package.json`:

| Layer | Package / Runtime | Version |
| :--- | :--- | :--- |
| Framework | `next` (App Router, JS/ESM) | `16.5.3` |
| UI Library | `react` / `react-dom` | `19.3.1` |
| Database | `sql.js` (SQLite compiled to WebAssembly) | `^1.17.0` |
| Styling | `tailwindcss` / `@tailwindcss/turbopack` | `4.3.3` |
| Linting | `eslint` / `eslint-config-next` | `^10` / `16.5.3` |
| Testing | Node.js built-in test runner (`node:test`) | Node.js built-in |

---

## 5. Project Folder Structure

```text
bdm-field-management/
├── app/
│   ├── api/
│   │   ├── bdm/[code]/dashboard/route.js
│   │   ├── bdms/route.js
│   │   ├── beat-plan/
│   │   │   ├── [id]/route.js
│   │   │   └── route.js
│   │   ├── health/route.js
│   │   ├── management/overview/route.js
│   │   ├── outlets/
│   │   │   ├── [code]/
│   │   │   │   ├── nearby/route.js
│   │   │   │   └── route.js
│   │   │   └── route.js
│   │   ├── session/route.js
│   │   └── visits/
│   │       ├── [id]/route.js
│   │       └── route.js
│   ├── bdm/page.js
│   ├── beat-plan/page.js
│   ├── follow-ups/page.js
│   ├── management/page.js
│   ├── outlets/
│   │   ├── [code]/page.js
│   │   └── page.js
│   ├── priority-outlets/page.js
│   ├── visit/
│   │   ├── [id]/page.js
│   │   └── new/page.js
│   ├── globals.css
│   ├── layout.js
│   └── page.js
├── components/
│   ├── bdm/
│   │   ├── PendingFollowupsClient.js
│   │   ├── PriorityOutletsClient.js
│   │   └── TodaysBeatPlanClient.js
│   ├── management/
│   │   └── ManagementDashboardClient.js
│   ├── outlets/
│   │   ├── OutletActionsBar.js
│   │   └── OutletsExplorerClient.js
│   ├── visit/
│   │   ├── LiveVisitExecutionForm.js
│   │   ├── StartVisitClient.js
│   │   └── VisitDetailClient.js
│   ├── AppSidebar.js
│   └── formatters.js
├── data/                         # Read-only original assignment CSV files
│   ├── bdms.csv                  # 12 rows
│   ├── billing-monthly.csv       # 2,142 rows (Feb–Jul 2026)
│   ├── outlets.csv               # 820 rows
│   └── visit-log.csv             # 5,904 rows (May–Jul 2026)
├── db/                           # Generated SQLite binary (gitignored)
│   └── field-visit.db
├── lib/
│   ├── activeBdm.mjs
│   ├── apiHelpers.mjs
│   ├── beatPlan.mjs
│   ├── checklists.mjs
│   ├── csv.mjs
│   ├── db.mjs
│   ├── geo.mjs
│   ├── importCsv.mjs
│   ├── intelligence.mjs
│   ├── management.mjs
│   ├── normalize.mjs
│   ├── queries.mjs
│   ├── schema.mjs
│   └── visits.mjs
├── tests/
│   ├── step1-db.test.mjs
│   ├── step2-logic.test.mjs
│   ├── step3-api.test.mjs
│   └── step4-ui.test.mjs
├── AI-USAGE.md
├── README.md
├── eslint.config.mjs
├── jsconfig.json
├── next.config.mjs
└── package.json
```

---

## 6. Database Design & CSV Data Sources

### Original CSV Inputs (`data/` — kept untouched)
1. `bdms.csv` (**12 rows**): `BDM Code`, `Name`, `Territory`, `Phone`, `Joined`
2. `outlets.csv` (**820 rows**): `Outlet Code`, `Outlet Name`, `Type`, `Town`, `Owner Name`, `Phone`, `Onboarded`, `Credit Days`, `Latitude`, `Longitude`, `Status`
3. `billing-monthly.csv` (**2,142 rows**): `Outlet Code`, `Month`, `Units`, `Value` (`2026-02` to `2026-07`, `22,961` units, ₹`2,00,03,69,000` total)
4. `visit-log.csv` (**5,904 rows**): `Visit ID`, `BDM Code`, `BDM Name`, `Outlet Code`, `Outlet Name`, `Visit Date`, `Check In`, `Duration (mins)`, `Purpose`, `Remarks` (`May–Jul 2026`)

### SQLite Schema (`lib/schema.mjs`)
- `bdms`: Normalized BDM profiles (`raw_territory` + canonical `territory`, ISO `joined_date`, normalized `phone`).
- `outlets`: Normalized master outlets (`outlet_name` nullable for 9 blank names with non-fabricated `display_name = "Unnamed Outlet (OAxxxx)"`, `raw_town` + canonical `town`, normalized `credit_days` + `credit_label`, nullable `latitude`/`longitude`, `raw_status` + `status`, plus `shared_phone_flag`, `possible_branch_note`, and `has_close_neighbor` for pins within 100m).
- `outlet_bdm_links`: Composite key `(outlet_code, bdm_code)` tracking `is_territory_match` separately from `historical_visit_count` and `last_historical_visit_date`.
- `billing_monthly`: Composite key `(outlet_code, month)` storing `units`, `value`, and derived `asp`.
- `visits`: Shared schema with explicit `source IN ('csv_import', 'live_checkin')` and `visit_status IN ('completed', 'in_progress')`, GPS fields (`checkin_lat`, `checkin_lng`, `checkin_accuracy_m`, `distance_to_outlet_m`, `nearby_candidates_json`, `explicit_outlet_confirmed`, `gps_verification_status`), `payment_collected`, `next_order_units`, `next_order_value`, and JSON `anomaly_flags`.
- `visit_checklist_responses`: Per-visit responses linked via `ON DELETE CASCADE` to `visits`.
- `beat_plan_items`: Manual per-BDM daily beat plan with `UNIQUE (bdm_code, outlet_code, plan_date)`. Starts empty.
- `import_meta`: Import timestamp and verified baseline row counts.

### Normalization Layer (`lib/normalize.mjs`)
- **Dates:** Parses `YYYY-MM-DD`, `DD/MM/YYYY`, and `DD-Mon-YY(YY)` strictly into ISO `YYYY-MM-DD`.
- **Towns / Territories:** Standardizes casing and aliases (`Madras` → `Chennai`, `CBE` → `Coimbatore`, `Trichy` → `Tiruchirappalli`, `MDU` → `Madurai`, `Tanjore` → `Thanjavur`, `Nellai` → `Tirunelveli`, `Tirupur` → `Tiruppur`).
- **Phones:** Strips `+91`/formatting to 10 digits; turns `"0"` placeholders and blanks into `null`.
- **Coordinates:** Validates numeric WGS84 bounds and rejects `(0, 0)` or blanks as `null` without inventing coordinates (`108` outlets lack valid GPS).
- **Status & Credit:** Maps blanks to `"Unknown"` status or `"Unspecified"` credit; normalizes `"COD"` / `"0"` to `0` days (`COD`) and `"30"` / `"30 days"` to `30` days.

---

## 7. Setup, Database Initialization & Commands

### Prerequisites
- Node.js 20+ and npm
- All four original CSV files placed in `data/` (`bdms.csv`, `outlets.csv`, `billing-monthly.csv`, `visit-log.csv`)

### Installation
```bash
npm install
```

### Environment Variables
No environment variables are required for normal local execution.
- `BDM_DB_PATH` *(optional)*: Overrides the SQLite database file path (defaults to `db/field-visit.db`). Primarily used by automated tests to run against isolated temporary databases.

### Database Initialization / CSV Import
The SQLite file `db/field-visit.db` is created and populated automatically on first access by `getDb()` (`lib/db.mjs`) whenever the file does not yet exist or lacks imported rows. Every write transaction atomically flushes the database to disk (`temp file` → `fsyncSync` → `renameSync`).

To trigger initialization explicitly from the command line:
```bash
node -e "import('./lib/db.mjs').then(async ({ getDb }) => { await getDb(); console.log('Database ready'); })"
```

### Running the Development Server
```bash
npm run dev
```
Open [http://localhost:3000](http://localhost:3000) (redirects to `/bdm`).

### Running Tests, Linter, and Production Build
```bash
# Run all Step 1–4 automated tests
node --test tests/step1-db.test.mjs tests/step2-logic.test.mjs tests/step3-api.test.mjs tests/step4-ui.test.mjs

# Run ESLint
npm run lint

# Standard production build
npm run build

# Recommended on Windows (where Next.js 16 Turbopack encounters junction/socket restrictions):
npx next build --webpack

# Start production server
npm run start
```

---

## 8. Routes & API Endpoints

### Application Pages
| Route | Description |
| :--- | :--- |
| `/` | Redirects to `/bdm` |
| `/bdm` | BDM Field Overview (4 core summary cards + quick links) |
| `/beat-plan` | Today's Visit Plan (manual add/remove, empty by default) |
| `/follow-ups` | Pending Follow-ups (`in_progress` live visits + remark-flagged history) |
| `/priority-outlets` | Prioritized territory outlets with deterministic reason tags |
| `/outlets` | Searchable, filterable, paginated directory of all 820 outlets |
| `/outlets/[code]` | Outlet profile, pre-visit intelligence, billing chart, checklist, separated visit logs |
| `/visit/new` | GPS-assisted check-in, nearby candidate check, and explicit outlet confirmation |
| `/visit/[id]` | Live visit execution form (when `in_progress`) or completed visit summary receipt |
| `/management` | 4-tab management oversight & data quality audit dashboard |

### API Endpoints
All API routes return JSON envelopes (`{ ok: true, data, meta? }` or `{ ok: false, error: { code, message, details? } }`).

| Method & Path | Purpose | Key Parameters |
| :--- | :--- | :--- |
| `GET /api/health` | DB health status, CSV import timestamp, and row counts | None |
| `GET /api/bdms` | List all 12 BDMs with territory and historical/live visit counts | None |
| `GET /api/session` | Read active demo BDM & role from query or cookies | Query: `bdmCode`, `role` |
| `POST /api/session` | Switch active demo BDM or role via cookies | Body: `bdmCode`, `role` (`bdm` or `management`) |
| `GET /api/bdm/[code]/dashboard` | BDM dashboard summary, beat plan, follow-ups, priority & territory outlets | Path: `code`; Query: `date` |
| `GET /api/outlets` | Search, filter, and paginate outlets | Query: `q` / `search`, `town`, `type`, `status`, `bdmCode`, `scope`, `page`, `limit` |
| `GET /api/outlets/[code]` | Full outlet pre-visit intelligence, billing history, relationships, and checklist | Path: `code` |
| `GET /api/outlets/[code]/nearby` | Nearby geocoded outlets around an outlet's master coordinates | Path: `code`; Query: `radius` |
| `GET /api/beat-plan` | List manually planned stops for a BDM and date | Query: `bdmCode` (required), `planDate` / `date` |
| `POST /api/beat-plan` | Manually add an outlet to a BDM's plan (prevents duplicates with `409`) | Body: `bdmCode`, `outletCode`, `planDate` |
| `DELETE /api/beat-plan/[id]` | Remove a manually planned beat item by ID | Path: `id` |
| `GET /api/visits` | List historical CSV and live visits with filtering and pagination | Query: `source` (`all`, `csv_import`, `live_checkin`), `bdmCode`, `outletCode`, `status`, `anomaly`, `page`, `limit` |
| `POST /api/visits` | Start/check-in a live visit (prevents duplicate same-day active check-in) | Body: `bdmCode`, `outletCode`, `explicitOutletConfirmed: true`, optional GPS/checklist/payment/order fields |
| `GET /api/visits/[id]` | Retrieve single visit detail with checklist responses and definition | Path: `id` |
| `PATCH /api/visits/[id]` | Save progress or complete check-out (rejects edits to immutable `csv_import` rows) | Path: `id`; Body: `action` (`save` or `checkout`), checklist, notes, `paymentCollected`, order fields |
| `GET /api/management/overview` | Management KPIs, BDM breakdown, coverage gaps, billing trends, remarks, and anomalies | None |

---

## 9. Important Business Rules, Assumptions & Data Limitations

1. **No Outstanding Balance Data Exists:**
   The supplied CSV files contain no accounts-receivable or overdue rupee amounts. Collection follow-ups rely strictly on historical `'collection pending'` remarks and `credit_days` labels (`COD`, `15 days`, `30 days`, `45 days`, `Unspecified`). The optional `paymentCollected` input records **only** what a BDM actually collects during a newly logged live visit and is never displayed as an outstanding balance.
2. **Proposed Counter Checklists (Business Assumptions, Not Official SOP):**
   `lib/checklists.mjs` defines up to 5 practical conversation items for each of the **4 actual `Type` values** present in `outlets.csv`:
   - `General Trade`
   - `Mobile Specialist`
   - `Premium Reseller`
   - `Multi-Yard`
   These are **proposed workflow assumptions** covering stock availability, product display, sales/customer enquiries, business challenges, and next order requirements — not official company SOPs. Unknown outlet types return an explicit unsupported/manual-review state rather than silently defaulting to another category.
3. **Today's Visit Plan Starts Empty:**
   Because no official weekly beat plan exists in the CSVs, `beat_plan_items` starts empty and historical visits are never auto-converted into planned visits.
4. **GPS Assists Location — Never Conclusive Proof:**
   - **108 of 820 outlets** in `outlets.csv` have no valid GPS coordinates.
   - Co-located outlets (including wall-sharing shops in towns like Madurai) can share coordinates or lie within 100m of each other.
   - Check-ins label verification honestly (`gps_assisted_confirmed`, `gps_low_accuracy`, `gps_outside_radius`, `outlet_gps_missing`, `gps_unavailable_or_denied`) and always require explicit BDM outlet confirmation (`explicitOutletConfirmed: true`).
5. **Historical Visits Are Read-Only and Unverified:**
   All **5,904** records from `visit-log.csv` lack GPS coordinates and are tagged `gps_verification_status = 'unverified_historical'`. Specific anomaly flags (`after_hours`, `missing_checkin_time`, `missing_duration`, `closed_with_duration`, `cross_territory`) are applied only to records that meet those respective anomaly conditions. Historical CSV visits cannot be edited via `PATCH /api/visits/[id]` and remain separated from `live_checkin` visits in both APIs and UI.
6. **Suspected Duplicates / Branches Are Never Silently Merged:**
   `24` outlets share normalized phone numbers (`shared_phone_flag = 1`) and closely located pins are flagged (`has_close_neighbor = 1`), preserving all `820` master records intact.
7. **Territory Assignment vs. Historical Visits:**
   Territory ownership (`is_territory_match = 1` where normalized BDM territory matches normalized outlet town) is tracked separately from out-of-territory historical visits (`286` visits across `bdm` / `outlet` pairs).
8. **Demo Session Assumption:**
   Role/BDM switching (`/api/session`) uses browser cookies (`bdm_demo_code`, defaulting to `BDM001`) for local assignment demonstration rather than production SSO/password authentication.

---

## 10. Implementation Status & Future Enhancements

### Current Status
- **Step 1 (Database & CSV Normalization):** Complete and verified (`12` BDMs, `820` outlets, `2,142` billing rows, `5,904` historical visits).
- **Step 2 (Core Business Logic):** Complete and verified (4 outlet-type checklists, Haversine nearby search, deterministic pre-visit intelligence, empty default beat plan).
- **Step 3 (API Routes):** Complete and verified (12 route files / 16 HTTP endpoints with validation and provenance checks).
- **Step 4 (Frontend UI):** Complete and verified (BDM Enterprise Blue responsive sidebar workspace across all BDM, visit, outlet, and management screens).
- **Step 5 (Documentation):** Complete (`README.md` and `AI-USAGE.md`).

### Planned Next Enhancements (Out of Current Assignment Scope)
1. **Production Authentication & Authorization:** Replace the demo cookie persona switcher with authenticated BDM logins and role-based access control for management views.
2. **ERP Receivables Sync:** Integrate real invoice-level outstanding balances and ageing buckets so collection workflows move beyond historical remarks.
3. **Offline-First Field Capture:** Add local IndexedDB visit drafting/sync for low-connectivity retail counters across rural Tamil Nadu.
4. **Master Data Remediation Workflow:** Allow authorized operations staff to submit verified GPS coordinates for the 108 un-geocoded outlets, name the 9 unnamed outlets, and confirm/deactivate suspected duplicate branch records.
