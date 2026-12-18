import { queryAll, queryOne, withWriteTransaction } from "./db.mjs";
import { normalizeDate } from "./normalize.mjs";

const VALID_PLAN_STATUSES = new Set([
  "planned",
  "in_progress",
  "completed",
  "skipped",
]);

function makeError(message, code) {
  const err = new Error(message);
  err.code = code;
  return err;
}

function assertValidIsoDate(value, fieldName = "planDate") {
  const str = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw makeError(`${fieldName} must be YYYY-MM-DD.`, "INVALID_INPUT");
  }
  try {
    normalizeDate(str);
  } catch {
    throw makeError(`${fieldName} is not a valid calendar date.`, "INVALID_INPUT");
  }
  return str;
}

export function getTodayIsoDate(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/**
 * List manually added outlets in a BDM's visit plan for a given date.
 * Returns an empty array by default — historical visits are never auto-converted into planned visits.
 */
export async function getBeatPlan({ bdmCode, planDate = getTodayIsoDate() }) {
  const code = (bdmCode ?? "").trim();
  const rawDate = (planDate ?? "").trim();
  if (!code || !rawDate) {
    throw makeError("bdmCode and planDate are required", "INVALID_INPUT");
  }
  const date = assertValidIsoDate(rawDate, "planDate");

  const rows = await queryAll(
    `SELECT
       bp.id,
       bp.bdm_code,
       bp.outlet_code,
       bp.plan_date,
       bp.sort_order,
       bp.status,
       o.display_name,
       o.outlet_type,
       o.town,
       o.status AS outlet_status,
       o.credit_label,
       o.latitude,
       o.longitude,
       COALESCE(l.is_territory_match, 0) AS is_territory_match,
       COALESCE(l.historical_visit_count, 0) AS historical_visit_count
     FROM beat_plan_items bp
     JOIN outlets o ON o.outlet_code = bp.outlet_code
     LEFT JOIN outlet_bdm_links l
       ON l.outlet_code = bp.outlet_code AND l.bdm_code = bp.bdm_code
     WHERE bp.bdm_code = ? AND bp.plan_date = ?
     ORDER BY bp.sort_order ASC, bp.id ASC`,
    [code, date]
  );

  return rows.map((r) => ({
    id: r.id,
    bdmCode: r.bdm_code,
    outletCode: r.outlet_code,
    planDate: r.plan_date,
    sortOrder: r.sort_order,
    status: r.status,
    outletName: r.display_name,
    outletType: r.outlet_type,
    town: r.town,
    outletStatus: r.outlet_status,
    creditLabel: r.credit_label,
    hasGps: r.latitude !== null && r.longitude !== null,
    isTerritoryMatch: Boolean(r.is_territory_match),
    historicalVisitCount: r.historical_visit_count,
  }));
}

/**
 * Manually add an outlet to a BDM's visit plan for a specific date.
 * Rejects duplicate entries for the same BDM + outlet + date.
 */
export async function addOutletToBeatPlan({
  bdmCode,
  outletCode,
  planDate = getTodayIsoDate(),
}) {
  const bCode = (bdmCode ?? "").trim();
  const oCode = (outletCode ?? "").trim();
  const date = (planDate ?? "").trim();

  if (!bCode || !oCode || !date) {
    throw makeError(
      "bdmCode, outletCode, and planDate are required",
      "INVALID_INPUT"
    );
  }
  assertValidIsoDate(date, "planDate");

  const bdm = await queryOne(
    `SELECT bdm_code FROM bdms WHERE bdm_code = ?`,
    [bCode]
  );
  if (!bdm) {
    throw makeError(`Unknown BDM code: ${bCode}`, "NOT_FOUND");
  }

  const outlet = await queryOne(
    `SELECT outlet_code FROM outlets WHERE outlet_code = ?`,
    [oCode]
  );
  if (!outlet) {
    throw makeError(`Unknown outlet code: ${oCode}`, "NOT_FOUND");
  }

  const existing = await queryOne(
    `SELECT id FROM beat_plan_items
     WHERE bdm_code = ? AND outlet_code = ? AND plan_date = ?`,
    [bCode, oCode, date]
  );
  if (existing) {
    throw makeError(
      `Outlet ${oCode} is already in ${bCode}'s visit plan for ${date}`,
      "DUPLICATE_BEAT_PLAN_ITEM"
    );
  }

  await withWriteTransaction((db) => {
    const orderStmt = db.prepare(
      `SELECT COALESCE(MAX(sort_order), 0) + 1 AS next_order
       FROM beat_plan_items
       WHERE bdm_code = ? AND plan_date = ?`
    );
    orderStmt.bind([bCode, date]);
    orderStmt.step();
    const { next_order: nextOrder } = orderStmt.getAsObject();
    orderStmt.free();

    db.run(
      `INSERT INTO beat_plan_items (bdm_code, outlet_code, plan_date, sort_order, status)
       VALUES (?, ?, ?, ?, 'planned')`,
      [bCode, oCode, date, nextOrder]
    );
  });

  const items = await getBeatPlan({ bdmCode: bCode, planDate: date });
  return items.find((item) => item.outletCode === oCode) ?? null;
}

/**
 * Remove a manually planned outlet from a BDM's visit plan for a given date.
 */
export async function removeOutletFromBeatPlan({
  bdmCode,
  outletCode,
  planDate = getTodayIsoDate(),
}) {
  const bCode = (bdmCode ?? "").trim();
  const oCode = (outletCode ?? "").trim();
  const date = (planDate ?? "").trim();

  if (!bCode || !oCode || !date) {
    throw makeError(
      "bdmCode, outletCode, and planDate are required",
      "INVALID_INPUT"
    );
  }
  assertValidIsoDate(date, "planDate");

  const removed = await withWriteTransaction((db) => {
    const stmt = db.prepare(
      `DELETE FROM beat_plan_items
       WHERE bdm_code = ? AND outlet_code = ? AND plan_date = ?`
    );
    stmt.run([bCode, oCode, date]);
    stmt.free();
    return db.getRowsModified();
  });

  return { removed: removed > 0 };
}

/**
 * Remove a manually planned outlet item by its beat_plan_items row id.
 */
export async function removeBeatPlanItemById(itemId) {
  const idStr = String(itemId ?? "").trim();
  if (!/^\d+$/.test(idStr) || Number.parseInt(idStr, 10) < 1) {
    throw makeError("Beat plan item id must be a positive integer.", "INVALID_INPUT");
  }
  const numericId = Number.parseInt(idStr, 10);

  const removed = await withWriteTransaction((db) => {
    const stmt = db.prepare(`DELETE FROM beat_plan_items WHERE id = ?`);
    stmt.run([numericId]);
    stmt.free();
    return db.getRowsModified();
  });

  if (removed === 0) {
    throw makeError(`Beat plan item ${numericId} not found.`, "NOT_FOUND");
  }

  return { id: numericId, removed: true };
}

/**
 * Update the status of a manually planned beat item.
 */
export async function updateBeatPlanItemStatus({
  bdmCode,
  outletCode,
  planDate = getTodayIsoDate(),
  status,
}) {
  const bCode = (bdmCode ?? "").trim();
  const oCode = (outletCode ?? "").trim();
  const date = (planDate ?? "").trim();
  const nextStatus = (status ?? "").trim();

  if (!VALID_PLAN_STATUSES.has(nextStatus)) {
    throw makeError(`Invalid beat plan status: ${status}`, "INVALID_INPUT");
  }

  const updated = await withWriteTransaction((db) => {
    const stmt = db.prepare(
      `UPDATE beat_plan_items
       SET status = ?
       WHERE bdm_code = ? AND outlet_code = ? AND plan_date = ?`
    );
    stmt.run([nextStatus, bCode, oCode, date]);
    stmt.free();
    return db.getRowsModified();
  });

  return { updated: updated > 0 };
}
