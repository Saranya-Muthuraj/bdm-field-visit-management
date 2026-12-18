# AI Usage & Deterministic Intelligence Disclosure

This document explains honestly how AI was used during development, what deterministic rule-based intelligence is implemented inside the application, what is **not** powered by AI/ML, and where human review caught and corrected AI mistakes.

---

## 1. Where AI Is Used (Development vs. Runtime)

- **During Software Development (Used):** AI coding assistance (**Antigravity** agentic coding assistant) was used throughout Steps 1–5 to analyze the four CSV files, design the SQLite schema and normalization pipeline, write backend modules, API routes, React UI components, automated tests, and documentation.
- **Inside the Running Application (Not Used):** Inspection of the application codebase (`package.json`, `app/`, `components/`, and `lib/`) confirms **no AI models, LLM SDKs, or external AI API integrations are used at runtime**. Every score, recommendation, trend label, anomaly flag, checklist, and management count in the application is computed by deterministic JavaScript and SQL rules over the imported CSV data and live check-ins.

---

## 2. External AI APIs or Models Integrated

**None found in the codebase.**
- `package.json` declares runtime dependencies only on `next`, `react`, `react-dom`, and `sql.js` (plus `tailwindcss`, `@tailwindcss/turbopack`, `eslint`, and `eslint-config-next` in `devDependencies`).
- No AI provider SDKs are listed in `package.json`, no AI API keys are read via `process.env` (the only `process.env` key referenced in `lib/` is optional `BDM_DB_PATH` in `lib/db.mjs`), and every `fetch(...)` call in `components/` targets internal `/api/*` routes rather than external AI endpoints.

---

## 3. AI-Assisted Development Activities

During the build, AI was directed by the engineer to perform the following scoped steps, each verified against the actual codebase and tests:
1. **CSV Data Quality Audit:** Inspected `data/outlets.csv` (`820` rows), `data/billing-monthly.csv` (`2,142` rows), `data/visit-log.csv` (`5,904` rows), and `data/bdms.csv` (`12` rows) to identify mixed date formats (`YYYY-MM-DD`, `DD/MM/YYYY`, `DD-Mon-YY`), town aliases (`Madras`, `CBE`, `Trichy`, `MDU`, `Tanjore`, `Nellai`, `Tirupur`), blank names (`9`), missing GPS (`108`), `"0"` phone placeholders, shared phone numbers (`24` outlets), co-located GPS pins, and historical log anomalies.
2. **Database & Normalization (`lib/schema.mjs`, `lib/normalize.mjs`, `lib/importCsv.mjs`, `lib/db.mjs`):** Generated `sql.js` schema, strict date/phone/coordinate/status/credit normalizers, atomic disk persistence (`temp file` → `fsyncSync` → `renameSync`), and row-count/persistence verification tests (`tests/step1-db.test.mjs`).
3. **Core Business Logic (`lib/checklists.mjs`, `lib/geo.mjs`, `lib/intelligence.mjs`, `lib/beatPlan.mjs`, `lib/visits.mjs`):** Authored the proposed 5-question checklists for the 4 actual outlet types, Haversine nearby search + honest GPS verification statuses, deterministic pre-visit intelligence, empty-default beat plan functions, live check-in/check-out workflow, and unit tests (`tests/step2-logic.test.mjs`).
4. **API Route Handlers (`app/api/**`):** Implemented REST endpoints with consistent JSON envelopes, validation, immutable CSV visit protection, and API tests (`tests/step3-api.test.mjs`).
5. **Frontend UI & Theme Refinement (`app/**`, `components/**`):** Built the BDM-first responsive UI and management dashboard, iterated through visual refinements to establish the Enterprise Blue sidebar layout and requested status badge styling, and verified UI data providers (`tests/step4-ui.test.mjs`).
6. **Documentation (`README.md`, `AI-USAGE.md`):** Documented verified architecture, routes, counts, assumptions, and limitations.

---

## 4. Rule-Based Intelligence Implemented (Not Machine Learning)

The application provides structured "intelligence" and prioritization using transparent, deterministic thresholds rather than statistical or AI inference:

### A. Outlet Pre-Visit Intelligence (`lib/intelligence.mjs`)
- **Billing Comparison & Trend (`buildBillingSummary`):**
  - Orders `billing_monthly` rows chronologically (`2026-02` to `2026-07`).
  - With `0` or `1` billing months, returns `"Insufficient data"` explicitly rather than guessing a trend.
  - With `>= 2` months, compares `latest` vs. `previous` recorded month:
    - `"Declining / Stopped"` if `latest.month < latestDatasetMonth`.
    - `"Declining / Zero Latest Billing"` if `latest.value === 0` in the latest dataset month.
    - `"Declining"` if `valueDelta < 0` and `percentChange <= -10%` (or `previous.value === 0` check).
    - `"Growing"` if `valueDelta > 0` and `percentChange >= +10%`.
    - `"Stable"` otherwise.
- **Repeated Visit Issues (`buildHistoricalVisitSummary`):** Counts historical `remarks` on `csv_import` visits and surfaces any remark appearing `>= 2` times.
- **Collection Indicator (`buildCollectionIndicator`):** Counts historical `'collection pending'` remarks and surfaces `credit_label` plus a mandatory disclaimer that actual outstanding balances are absent from the CSVs.
- **Pre-Visit Recommendations (`buildRecommendations`):** Triggered deterministically from having no billing records across Feb–Jul 2026 (`!billingSummary.hasBillingData`), declining billing trend, non-Active status with latest-month billing, `'collection pending'` remarks, repeated remarks (`shop closed`, `owner not available`, `asked for better margin`, `display not as per norms`, `will order next week`), and shared phone / ≤100m neighbor flags. Falls back to `"Insufficient data"` when both billing history and remarks are empty.

### B. Priority Outlet Scoring (`lib/queries.mjs` — `getBdmDashboard`)
Only outlets matching the BDM's normalized territory (`is_territory_match = 1`) are scored using fixed point additions:
- `+40`: Billed in Feb–Apr (`early_quarter_value > 0`) and `0` in latest month (`2026-07`).
- `+30`: May–Jul billing declined `> 50%` vs. Feb–Apr (`late_quarter_value < early_quarter_value * 0.5`).
- `+35`: Latest month billing `>= ₹20,00,000` with `<= 3` historical visits.
- `+20`: Has at least one historical `'collection pending'` remark.
- `+15`: Master `status !== 'Active'` despite positive billing in the latest month.

### C. Historical Visit Anomaly Detection (`lib/normalize.mjs`) & GPS Audit (`lib/geo.mjs`)
- Flags historical CSV visits (`visit-log.csv`) with: `unverified_gps` (all 5,904 rows), `after_hours` (`check_in_time` hour `< 8` or `>= 21`), `missing_checkin_time`, `missing_duration`, `closed_with_duration` (`duration_mins > 0` when remark is `'shop closed'` or `'owner not available'`), and `cross_territory` (BDM territory ≠ outlet town).
- Computes WGS84 Haversine distance (`findNearbyOutlets`, default radius `250m`) to surface co-located candidates and classifies live GPS honestly (`gps_assisted_confirmed`, `gps_low_accuracy` for `> 150m`, `gps_outside_radius`, `outlet_gps_missing`, `gps_unavailable_or_denied`) while always requiring `explicitOutletConfirmed: true`.

---

## 5. AI Limitations & Errors Caught During Human Review

Relying uncritically on AI-generated outputs in a field-operations app introduces concrete risks. Below are specific gaps and mistakes caught during human review and corrected in this codebase:

1. **Preventing Fabricated Financial Dues ("Outstanding Balance" Risk):**
   - *Where AI tends to overreach:* Translating `"collection pending"` remarks into synthetic "Outstanding Amount" fields or KPIs.
   - *How it was caught & fixed:* Inspection of `billing-monthly.csv` and `visit-log.csv` confirmed no receivables/dues column exists anywhere. Strict rules were enforced so `collectionIndicator` only reports remark frequency and `credit_label`, and `payment_collected` only accepts amounts entered live by a BDM at the counter.
2. **Preventing Overclaimed Checklist Authority & Category Invention:**
   - *How it was caught & fixed:* The four checklists (`General Trade`, `Mobile Specialist`, `Premium Reseller`, `Multi-Yard`) were constrained strictly to the 4 `Type` values actually present in `outlets.csv`, capped at 5 items each, tagged with `isProposedAssumption: true` and `CHECKLIST_DISCLAIMER`, and unknown types explicitly return `unsupported_outlet_type` for manual review.
3. **Preventing False Visit Proof from GPS or Historical Logs:**
   - *How it was caught & fixed:* Because co-located shops in towns like Madurai sit at 0m–100m apart and 108 outlets have no coordinates, GPS proximity alone cannot prove which counter was visited. The API and UI enforce `explicitOutletConfirmed: true`, keep `csv_import` rows immutable and visually separated from `live_checkin` rows, start `beat_plan_items` empty by default, and preserve suspected duplicate/branch records separately (`shared_phone_flag`, `has_close_neighbor`) instead of silently merging them.
4. **Catching Environment/Build & UI Consistency Issues:**
   - *Build/TLS tooling:* During `sql.js` setup and Next.js 16 production builds on Windows, human-guided debugging avoided insecure TLS workarounds (`NODE_TLS_REJECT_UNAUTHORIZED=0`) by configuring `NODE_EXTRA_CA_CERTS` properly and switching production compilation to `npx next build --webpack` where Windows Turbopack socket/junction restrictions occurred.
   - *Theme & Status Badge Audit:* When migrating the UI to the Enterprise Blue theme, initial file edits left legacy green status/banner utility classes across multiple client components and mixed `Active` badge colors; a full-repo hex/class scan caught every leftover occurrence so the palette and distinct badge specifications (`Active` `#E2F3EA`/`#27845D`/`#B8DEC9`, `Dormant` yellow, `Hold` red, `Inactive`/`Unknown` grey) were applied consistently.

### Human Verification Still Required in Production
- Field BDMs must visually verify shop signage and `OAxxxx` outlet codes before confirming check-in where nearby candidates exist.
- Operations staff must verify the 108 un-geocoded outlets, 9 unnamed outlet records, 24 shared-phone outlets, and whether non-Active outlets that still billed in July 2026 should be reactivated.
- Managers must treat anomaly flags (`closed_with_duration`, `after_hours`, `cross_territory`) as audit prompts for coaching, not automatic proof of misconduct.

---

## 6. Implemented Now vs. Proposed Future Enhancements

| Capability | Current Implementation Status | Future Enhancement (Not Implemented) |
| :--- | :--- | :--- |
| Pre-visit brief & billing comparison | **Implemented** (deterministic rules in `lib/intelligence.mjs`) | ERP receivables/aging sync for real outstanding dues |
| Outlet priority ranking | **Implemented** (fixed point weights in `lib/queries.mjs`) | Predictive churn scoring validated on larger historical windows |
| Counter checklists (max 5 items) | **Implemented** (proposed workflow templates in `lib/checklists.mjs`) | Official company-approved SOP management in admin settings |
| GPS check-in & co-located handling | **Implemented** (Haversine + explicit BDM confirmation in `lib/geo.mjs`) | Storefront photo verification or ERP order-time correlation |
| Natural-language AI / LLM features | **Not implemented** (zero AI runtime dependencies) | Optional visit-note summarization or voice-to-note capture for BDMs |
