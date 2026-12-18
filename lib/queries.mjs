import { getDb, queryAll, queryOne } from "./db.mjs";
import { getBeatPlan, getTodayIsoDate } from "./beatPlan.mjs";
import { makeDomainError, parsePositiveInt } from "./apiHelpers.mjs";
import { normalizeDate, normalizeStatus, normalizeTown } from "./normalize.mjs";

export async function getHealthStatus() {
  await getDb();

  const [
    bdmsRow,
    outletsRow,
    billingRow,
    historicalVisitsRow,
    liveVisitsRow,
    beatPlanRow,
    metaRow,
  ] = await Promise.all([
    queryOne("SELECT COUNT(*) AS c FROM bdms"),
    queryOne("SELECT COUNT(*) AS c FROM outlets"),
    queryOne("SELECT COUNT(*) AS c FROM billing_monthly"),
    queryOne("SELECT COUNT(*) AS c FROM visits WHERE source = 'csv_import'"),
    queryOne("SELECT COUNT(*) AS c FROM visits WHERE source = 'live_checkin'"),
    queryOne("SELECT COUNT(*) AS c FROM beat_plan_items"),
    queryOne("SELECT value FROM import_meta WHERE key = 'imported_at'"),
  ]);

  return {
    status: "healthy",
    importedAt: metaRow?.value ?? null,
    counts: {
      bdms: bdmsRow.c,
      outlets: outletsRow.c,
      billingMonthly: billingRow.c,
      historicalVisits: historicalVisitsRow.c,
      liveVisits: liveVisitsRow.c,
      beatPlanItems: beatPlanRow.c,
    },
  };
}

export async function listBdms() {
  const rows = await queryAll(`
    SELECT
      b.bdm_code,
      b.name,
      b.raw_territory,
      b.territory,
      b.phone,
      b.joined_date,
      (SELECT COUNT(*) FROM outlet_bdm_links l WHERE l.bdm_code = b.bdm_code AND l.is_territory_match = 1) AS territory_outlet_count,
      (SELECT COUNT(*) FROM outlet_bdm_links l WHERE l.bdm_code = b.bdm_code AND l.is_territory_match = 0 AND l.historical_visit_count > 0) AS non_territory_visited_count,
      (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import') AS historical_visit_count,
      (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'live_checkin') AS live_visit_count
    FROM bdms b
    ORDER BY b.bdm_code ASC
  `);

  return rows.map((r) => ({
    bdmCode: r.bdm_code,
    name: r.name,
    rawTerritory: r.raw_territory,
    territory: r.territory,
    phone: r.phone,
    joinedDate: r.joined_date,
    territoryOutletCount: r.territory_outlet_count,
    nonTerritoryVisitedCount: r.non_territory_visited_count,
    historicalVisitCount: r.historical_visit_count,
    liveVisitCount: r.live_visit_count,
  }));
}

export async function getBdmDashboard(bdmCode, planDate = getTodayIsoDate()) {
  const code = (bdmCode ?? "").trim();
  if (!code) {
    throw makeDomainError("bdmCode is required.", "INVALID_INPUT");
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
    throw makeDomainError("planDate must be YYYY-MM-DD.", "INVALID_INPUT");
  }
  try {
    normalizeDate(planDate);
  } catch {
    throw makeDomainError(
      "planDate is not a valid calendar date.",
      "INVALID_INPUT"
    );
  }

  const bdm = await queryOne(`SELECT * FROM bdms WHERE bdm_code = ?`, [code]);
  if (!bdm) {
    throw makeDomainError(`Unknown BDM code: ${code}`, "NOT_FOUND");
  }

  const latestMonthRow = await queryOne(
    `SELECT MAX(month) AS max_month FROM billing_monthly`
  );
  const latestMonth = latestMonthRow?.max_month ?? "2026-07";

  const linkedOutlets = await queryAll(
    `SELECT
       o.outlet_code,
       o.outlet_name,
       o.display_name,
       o.outlet_type,
       o.town,
       o.owner_name,
       o.phone,
       o.credit_days,
       o.credit_label,
       o.latitude,
       o.longitude,
       o.status,
       o.shared_phone_flag,
       o.possible_branch_note,
       o.has_close_neighbor,
       l.is_territory_match,
       l.historical_visit_count,
       l.last_historical_visit_date,
       COALESCE((SELECT SUM(bm.value) FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code), 0) AS total_six_month_value,
       COALESCE((SELECT bm.value FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code AND bm.month = ?), 0) AS latest_month_value,
       COALESCE((SELECT SUM(bm.value) FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code AND bm.month IN ('2026-02','2026-03','2026-04')), 0) AS early_quarter_value,
       COALESCE((SELECT SUM(bm.value) FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code AND bm.month IN ('2026-05','2026-06','2026-07')), 0) AS late_quarter_value,
       COALESCE((SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code AND v.source = 'csv_import' AND v.remarks = 'collection pending'), 0) AS collection_pending_count,
       (SELECT v.remarks FROM visits v WHERE v.outlet_code = o.outlet_code ORDER BY v.visit_date DESC, COALESCE(v.check_in_time, '') DESC, v.visit_id DESC LIMIT 1) AS last_remark,
       (SELECT v.visit_date FROM visits v WHERE v.outlet_code = o.outlet_code ORDER BY v.visit_date DESC, COALESCE(v.check_in_time, '') DESC, v.visit_id DESC LIMIT 1) AS last_visit_date,
       (SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code AND v.source = 'live_checkin') AS live_visit_count
     FROM outlet_bdm_links l
     JOIN outlets o ON o.outlet_code = l.outlet_code
     WHERE l.bdm_code = ?
     ORDER BY o.outlet_code ASC`,
    [latestMonth, code]
  );

  const territoryOutlets = [];
  const historicallyVisitedOutsideTerritory = [];
  const priorityOutlets = [];

  for (const row of linkedOutlets) {
    const mapped = {
      outletCode: row.outlet_code,
      outletName: row.display_name,
      isNameMissing: row.outlet_name === null,
      outletType: row.outlet_type,
      town: row.town,
      ownerName: row.owner_name,
      phone: row.phone,
      creditLabel: row.credit_label,
      hasGps: row.latitude !== null && row.longitude !== null,
      status: row.status,
      sharedPhoneFlag: Boolean(row.shared_phone_flag),
      possibleBranchNote: row.possible_branch_note,
      hasCloseNeighbor: Boolean(row.has_close_neighbor),
      isTerritoryMatch: Boolean(row.is_territory_match),
      relationshipLabel: row.is_territory_match
        ? "Territory-based outlet"
        : "Historically visited (outside territory — not confirmed ownership)",
      historicalVisitCount: row.historical_visit_count,
      liveVisitCount: row.live_visit_count,
      lastVisitDate: row.last_visit_date,
      lastRemark: row.last_remark,
      totalSixMonthValue: row.total_six_month_value,
      latestMonthValue: row.latest_month_value,
      collectionPendingCount: row.collection_pending_count,
    };

    if (row.is_territory_match) {
      territoryOutlets.push(mapped);

      const reasons = [];
      let score = 0;

      if (row.early_quarter_value > 0 && row.latest_month_value === 0) {
        reasons.push(`Stopped billing in ${latestMonth} after prior Feb–Apr billing`);
        score += 40;
      } else if (
        row.early_quarter_value > 0 &&
        row.late_quarter_value < row.early_quarter_value * 0.5
      ) {
        reasons.push("Billing declined >50% (Feb–Apr vs May–Jul)");
        score += 30;
      }

      if (row.latest_month_value >= 2000000 && row.historical_visit_count <= 3) {
        reasons.push(
          `High ${latestMonth} billing with only ${row.historical_visit_count} historical visit(s)`
        );
        score += 35;
      }

      if (row.collection_pending_count > 0) {
        reasons.push(
          `'collection pending' remark indicator (${row.collection_pending_count}x)`
        );
        score += 20;
      }

      if (row.status !== "Active" && row.latest_month_value > 0) {
        reasons.push(`Status '${row.status}' despite active ${latestMonth} billing`);
        score += 15;
      }

      if (reasons.length > 0) {
        priorityOutlets.push({
          ...mapped,
          priorityScore: score,
          priorityReasons: reasons,
        });
      }
    } else if (row.historical_visit_count > 0) {
      historicallyVisitedOutsideTerritory.push(mapped);
    }
  }

  priorityOutlets.sort(
    (a, b) =>
      b.priorityScore - a.priorityScore ||
      b.totalSixMonthValue - a.totalSixMonthValue
  );

  const pendingFollowupsRows = await queryAll(
    `SELECT
       v.visit_id,
       v.source,
       v.visit_status,
       v.outlet_code,
       o.display_name AS outlet_name,
       o.town,
       o.outlet_type,
       v.visit_date,
       v.purpose,
       v.remarks,
       l.is_territory_match
     FROM visits v
     JOIN outlets o ON o.outlet_code = v.outlet_code
     LEFT JOIN outlet_bdm_links l
       ON l.outlet_code = v.outlet_code AND l.bdm_code = v.bdm_code
     WHERE v.bdm_code = ?
       AND (
         v.visit_status = 'in_progress'
         OR v.remarks IN (
           'will order next week',
           'collection pending',
           'asked for better margin',
           'display not as per norms'
         )
       )
     ORDER BY
       CASE WHEN v.visit_status = 'in_progress' THEN 0 ELSE 1 END,
       v.visit_date DESC,
       v.visit_id DESC
     LIMIT 25`,
    [code]
  );

  const todaysBeatPlan = await getBeatPlan({ bdmCode: code, planDate });

  return {
    bdm: {
      bdmCode: bdm.bdm_code,
      name: bdm.name,
      territory: bdm.territory,
      rawTerritory: bdm.raw_territory,
      phone: bdm.phone,
      joinedDate: bdm.joined_date,
    },
    planDate,
    latestDatasetMonth: latestMonth,
    summary: {
      territoryOutletsCount: territoryOutlets.length,
      historicallyVisitedOutsideTerritoryCount:
        historicallyVisitedOutsideTerritory.length,
      territoryBilledLatestMonthCount: territoryOutlets.filter(
        (o) => o.latestMonthValue > 0
      ).length,
      priorityOutletsCount: priorityOutlets.length,
      todaysPlanCount: todaysBeatPlan.length,
    },
    todaysBeatPlan,
    todaysPlanNote:
      "Today's Visit Plan starts empty because no official weekly beat plan exists in the CSV data. Add outlets manually.",
    priorityOutlets: priorityOutlets.slice(0, 20),
    pendingFollowups: pendingFollowupsRows.map((r) => ({
      visitId: r.visit_id,
      source: r.source,
      visitStatus: r.visit_status,
      outletCode: r.outlet_code,
      outletName: r.outlet_name,
      town: r.town,
      outletType: r.outlet_type,
      visitDate: r.visit_date,
      purpose: r.purpose,
      remarks: r.remarks,
      isTerritoryMatch: Boolean(r.is_territory_match),
    })),
    territoryOutlets,
    historicallyVisitedOutsideTerritory,
  };
}

export async function searchOutlets({
  search = "",
  town = "",
  outletType = "",
  status = "",
  bdmCode = "",
  scope = "all",
  page = 1,
  limit = 25,
} = {}) {
  const safePage = parsePositiveInt(page, 1, 10000);
  const safeLimit = parsePositiveInt(limit, 25, 100);
  const offset = (safePage - 1) * safeLimit;

  const whereClauses = [];
  const params = [];

  const q = (search ?? "").trim();
  if (q) {
    whereClauses.push(
      "(LOWER(o.outlet_code) LIKE LOWER(?) OR LOWER(o.display_name) LIKE LOWER(?))"
    );
    const pattern = `%${q}%`;
    params.push(pattern, pattern);
  }

  const rawTown = (town ?? "").trim();
  if (rawTown) {
    const canonicalTown = normalizeTown(rawTown);
    whereClauses.push("LOWER(o.town) = LOWER(?)");
    params.push(canonicalTown);
  }

  const typeFilter = (outletType ?? "").trim();
  if (typeFilter) {
    whereClauses.push("LOWER(o.outlet_type) = LOWER(?)");
    params.push(typeFilter);
  }

  const rawStatus = (status ?? "").trim();
  if (rawStatus) {
    const canonicalStatus = normalizeStatus(rawStatus);
    whereClauses.push("LOWER(o.status) = LOWER(?)");
    params.push(canonicalStatus);
  }

  const bCode = (bdmCode ?? "").trim();
  let joinClause = "";
  if (bCode) {
    joinClause =
      "JOIN outlet_bdm_links l ON l.outlet_code = o.outlet_code AND l.bdm_code = ?";
    params.unshift(bCode);
    if (scope === "territory") {
      whereClauses.push("l.is_territory_match = 1");
    } else if (scope === "historical") {
      whereClauses.push(
        "l.is_territory_match = 0 AND l.historical_visit_count > 0"
      );
    }
  }

  const whereSql =
    whereClauses.length > 0 ? `WHERE ${whereClauses.join(" AND ")}` : "";

  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM outlets o ${joinClause} ${whereSql}`,
    params
  );
  const total = countRow?.total ?? 0;

  const rows = await queryAll(
    `SELECT
       o.outlet_code,
       o.outlet_name,
       o.display_name,
       o.outlet_type,
       o.town,
       o.raw_town,
       o.owner_name,
       o.phone,
       o.onboarded_date,
       o.credit_days,
       o.credit_label,
       o.latitude,
       o.longitude,
       o.status,
       o.shared_phone_flag,
       o.possible_branch_note,
       o.has_close_neighbor,
       COALESCE((SELECT SUM(bm.value) FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code), 0) AS total_six_month_value,
       (SELECT bm.month FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code ORDER BY bm.month DESC LIMIT 1) AS latest_billing_month,
       (SELECT bm.value FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code ORDER BY bm.month DESC LIMIT 1) AS latest_billing_value,
       COALESCE((SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code AND v.source = 'csv_import'), 0) AS historical_visit_count,
       COALESCE((SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code AND v.source = 'live_checkin'), 0) AS live_visit_count,
       COALESCE((SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code AND v.remarks = 'collection pending'), 0) AS collection_pending_count
     FROM outlets o
     ${joinClause}
     ${whereSql}
     ORDER BY o.outlet_code ASC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    items: rows.map((r) => ({
      outletCode: r.outlet_code,
      outletName: r.display_name,
      isNameMissing: r.outlet_name === null,
      outletType: r.outlet_type,
      town: r.town,
      rawTown: r.raw_town,
      ownerName: r.owner_name,
      phone: r.phone,
      onboardedDate: r.onboarded_date,
      creditDays: r.credit_days,
      creditLabel: r.credit_label,
      hasGps: r.latitude !== null && r.longitude !== null,
      latitude: r.latitude,
      longitude: r.longitude,
      status: r.status,
      sharedPhoneFlag: Boolean(r.shared_phone_flag),
      possibleBranchNote: r.possible_branch_note,
      hasCloseNeighbor: Boolean(r.has_close_neighbor),
      totalSixMonthValue: r.total_six_month_value,
      latestBillingMonth: r.latest_billing_month,
      latestBillingValue: r.latest_billing_value,
      historicalVisitCount: r.historical_visit_count,
      liveVisitCount: r.live_visit_count,
      collectionPendingCount: r.collection_pending_count,
    })),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}
