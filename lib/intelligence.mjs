import { queryAll, queryOne } from "./db.mjs";
import { getChecklistForOutletType } from "./checklists.mjs";

const COLLECTION_DISCLAIMER =
  "Collection indicator derived from historical visit remarks and credit terms only. Actual outstanding balance amounts are not present in the supplied CSV files.";

/**
 * Compute deterministic pre-visit intelligence strictly from recorded database data.
 * Never fabricates outstanding balances or draws conclusions when data is insufficient.
 */
export async function getOutletPreVisitIntelligence(outletCode) {
  const code = (outletCode ?? "").trim();
  if (!code) {
    return null;
  }

  const outlet = await queryOne(
    `SELECT * FROM outlets WHERE outlet_code = ?`,
    [code]
  );
  if (!outlet) {
    return null;
  }

  const billingRows = await queryAll(
    `SELECT month, units, value, asp
     FROM billing_monthly
     WHERE outlet_code = ?
     ORDER BY month ASC`,
    [code]
  );

  const latestDatasetMonthRow = await queryOne(
    `SELECT MAX(month) AS max_month FROM billing_monthly`
  );
  const latestDatasetMonth = latestDatasetMonthRow?.max_month ?? null;

  const bdmLinks = await queryAll(
    `SELECT
       l.bdm_code,
       b.name AS bdm_name,
       b.territory AS bdm_territory,
       l.is_territory_match,
       l.historical_visit_count,
       l.last_historical_visit_date
     FROM outlet_bdm_links l
     JOIN bdms b ON b.bdm_code = l.bdm_code
     WHERE l.outlet_code = ?
     ORDER BY l.is_territory_match DESC, l.historical_visit_count DESC`,
    [code]
  );

  const allVisits = await queryAll(
    `SELECT
       v.visit_id,
       v.source,
       v.visit_status,
       v.bdm_code,
       b.name AS bdm_name,
       v.visit_date,
       v.check_in_time,
       v.check_out_time,
       v.duration_mins,
       v.purpose,
       v.remarks,
       v.notes,
       v.issues_flagged,
       v.payment_collected,
       v.next_order_units,
       v.next_order_value,
       v.gps_verification_status,
       v.anomaly_flags
     FROM visits v
     JOIN bdms b ON b.bdm_code = v.bdm_code
     WHERE v.outlet_code = ?
     ORDER BY v.visit_date DESC, COALESCE(v.check_in_time, '') DESC, v.visit_id DESC`,
    [code]
  );

  const historicalVisits = allVisits.filter((v) => v.source === "csv_import");
  const liveVisits = allVisits.filter((v) => v.source === "live_checkin");

  const billingSummary = buildBillingSummary(billingRows, latestDatasetMonth);
  const visitSummary = buildHistoricalVisitSummary(historicalVisits);
  const collectionIndicator = buildCollectionIndicator(
    outlet,
    historicalVisits,
    liveVisits
  );
  const recommendations = buildRecommendations({
    outlet,
    billingSummary,
    visitSummary,
    collectionIndicator,
  });

  return {
    outlet: {
      outletCode: outlet.outlet_code,
      outletName: outlet.outlet_name,
      displayName: outlet.display_name,
      isNameMissing: outlet.outlet_name === null,
      outletType: outlet.outlet_type,
      town: outlet.town,
      rawTown: outlet.raw_town,
      ownerName: outlet.owner_name,
      phone: outlet.phone,
      onboardedDate: outlet.onboarded_date,
      creditDays: outlet.credit_days,
      creditLabel: outlet.credit_label,
      latitude: outlet.latitude,
      longitude: outlet.longitude,
      hasGps: outlet.latitude !== null && outlet.longitude !== null,
      status: outlet.status,
      rawStatus: outlet.raw_status,
      sharedPhoneFlag: Boolean(outlet.shared_phone_flag),
      possibleBranchNote: outlet.possible_branch_note,
      hasCloseNeighbor: Boolean(outlet.has_close_neighbor),
    },
    bdmRelationships: bdmLinks.map((l) => ({
      bdmCode: l.bdm_code,
      bdmName: l.bdm_name,
      bdmTerritory: l.bdm_territory,
      relationshipType: l.is_territory_match
        ? "Territory-based outlet"
        : "Historically visited (outside BDM territory)",
      isTerritoryMatch: Boolean(l.is_territory_match),
      historicalVisitCount: l.historical_visit_count,
      lastHistoricalVisitDate: l.last_historical_visit_date,
    })),
    checklist: getChecklistForOutletType(outlet.outlet_type),
    billing: billingSummary,
    historicalVisits: {
      sourceLabel: "Historical CSV log (visit-log.csv)",
      totalCount: historicalVisits.length,
      recentVisits: historicalVisits.slice(0, 5).map(formatVisitRow),
      repeatedIssues: visitSummary.repeatedIssues,
      remarkCounts: visitSummary.remarkCounts,
    },
    liveVisits: {
      sourceLabel: "Newly captured live visits",
      totalCount: liveVisits.length,
      recentVisits: liveVisits.slice(0, 5).map(formatVisitRow),
    },
    collectionIndicator,
    recommendations,
    provenanceNote:
      "Billing history and historical visits come from the original CSV files. Live visits reflect records captured inside this app. Checklists are proposed workflow assumptions.",
  };
}

function buildBillingSummary(billingRows, latestDatasetMonth) {
  if (billingRows.length === 0) {
    return {
      hasBillingData: false,
      latestDatasetMonth,
      latestAvailable: null,
      previousAvailable: null,
      comparison: {
        status: "Insufficient data",
        summary: "No billing records exist in billing-monthly.csv for this outlet.",
        valueDelta: null,
        unitsDelta: null,
        percentChange: null,
      },
      trendIndicator: "Insufficient data",
      trendDetails: "Insufficient data (0 billing months recorded).",
      billedInLatestDatasetMonth: false,
      totalSixMonthUnits: 0,
      totalSixMonthValue: 0,
      history: [],
    };
  }

  const totalSixMonthUnits = billingRows.reduce((acc, r) => acc + r.units, 0);
  const totalSixMonthValue = billingRows.reduce((acc, r) => acc + r.value, 0);

  const latest = billingRows[billingRows.length - 1];
  const previous =
    billingRows.length >= 2 ? billingRows[billingRows.length - 2] : null;

  const billedInLatestDatasetMonth = Boolean(
    latestDatasetMonth &&
      billingRows.some(
        (r) => r.month === latestDatasetMonth && r.value > 0
      )
  );

  let comparison;
  let trendIndicator;
  let trendDetails;

  if (!previous) {
    comparison = {
      status: "Insufficient data",
      summary:
        "Insufficient data for period comparison (only 1 billing month recorded).",
      valueDelta: null,
      unitsDelta: null,
      percentChange: null,
    };
    trendIndicator = "Insufficient data";
    trendDetails = "Insufficient data (fewer than 2 billing months recorded).";
  } else {
    const valueDelta = latest.value - previous.value;
    const unitsDelta = latest.units - previous.units;
    const percentChange =
      previous.value > 0
        ? Math.round((valueDelta / previous.value) * 1000) / 10
        : null;

    let direction = "Stable";
    if (valueDelta < 0 && (percentChange === null || percentChange <= -10)) {
      direction = "Declining";
    } else if (
      valueDelta > 0 &&
      (percentChange === null || percentChange >= 10)
    ) {
      direction = "Growing";
    }

    comparison = {
      status: "Compared",
      summary: `${latest.month} vs ${previous.month}: ${valueDelta >= 0 ? "+" : ""}${valueDelta} value (${unitsDelta >= 0 ? "+" : ""}${unitsDelta} units)`,
      valueDelta,
      unitsDelta,
      percentChange,
    };

    trendIndicator = direction;
    if (latestDatasetMonth && latest.month < latestDatasetMonth) {
      trendIndicator = "Declining / Stopped";
      trendDetails = `Last billed in ${latest.month}; no billing recorded in ${latestDatasetMonth}.`;
    } else if (
      latestDatasetMonth &&
      latest.month === latestDatasetMonth &&
      latest.value === 0
    ) {
      trendIndicator = "Declining / Zero Latest Billing";
      trendDetails = `Recorded 0 value in ${latest.month} compared to ${previous.value} in ${previous.month}.`;
    } else {
      trendDetails = `${direction} (${latest.month} vs ${previous.month}${percentChange !== null ? `: ${percentChange >= 0 ? "+" : ""}${percentChange}%` : ""}).`;
    }
  }

  return {
    hasBillingData: true,
    latestDatasetMonth,
    latestAvailable: {
      month: latest.month,
      units: latest.units,
      value: latest.value,
      asp: latest.asp,
    },
    previousAvailable: previous
      ? {
          month: previous.month,
          units: previous.units,
          value: previous.value,
          asp: previous.asp,
        }
      : null,
    comparison,
    trendIndicator,
    trendDetails,
    billedInLatestDatasetMonth,
    totalSixMonthUnits,
    totalSixMonthValue,
    history: billingRows.map((r) => ({
      month: r.month,
      units: r.units,
      value: r.value,
      asp: r.asp,
    })),
  };
}

function buildHistoricalVisitSummary(historicalVisits) {
  const remarkCountsMap = new Map();
  for (const v of historicalVisits) {
    if (v.remarks) {
      remarkCountsMap.set(v.remarks, (remarkCountsMap.get(v.remarks) ?? 0) + 1);
    }
  }

  const remarkCounts = Array.from(remarkCountsMap.entries())
    .map(([remark, count]) => ({ remark, count }))
    .sort((a, b) => b.count - a.count || a.remark.localeCompare(b.remark));

  const repeatedIssues = remarkCounts.filter((r) => r.count >= 2);

  return {
    remarkCounts,
    repeatedIssues,
  };
}

function buildCollectionIndicator(outlet, historicalVisits, liveVisits) {
  const collectionVisits = historicalVisits.filter(
    (v) => v.remarks === "collection pending"
  );
  const livePayments = liveVisits.filter(
    (v) => v.payment_collected !== null && v.payment_collected > 0
  );

  return {
    hasCollectionRemarkIndicator: collectionVisits.length > 0,
    collectionPendingRemarkCount: collectionVisits.length,
    latestCollectionRemarkDate: collectionVisits[0]?.visit_date ?? null,
    creditDays: outlet.credit_days,
    creditLabel: outlet.credit_label,
    liveVisitPaymentsCount: livePayments.length,
    disclaimer: COLLECTION_DISCLAIMER,
  };
}

function buildRecommendations({
  outlet,
  billingSummary,
  visitSummary,
  collectionIndicator,
}) {
  const items = [];

  if (
    !billingSummary.hasBillingData &&
    visitSummary.remarkCounts.length === 0
  ) {
    return [
      {
        priority: "info",
        reason: "Insufficient data",
        recommendation:
          "Insufficient data in billing and visit remarks. Start with baseline discovery using the outlet-type checklist.",
      },
    ];
  }

  if (!billingSummary.hasBillingData) {
    items.push({
      priority: "high",
      reason: "Zero billing history across Feb–Jul 2026",
      recommendation:
        "Verify whether the counter is actively stocking Apple iPhones and identify the primary blocker before investing repeat visits.",
    });
  } else if (
    billingSummary.trendIndicator === "Declining" ||
    billingSummary.trendIndicator === "Declining / Stopped" ||
    billingSummary.trendIndicator === "Declining / Zero Latest Billing"
  ) {
    items.push({
      priority: "high",
      reason: billingSummary.trendDetails,
      recommendation:
        "Review recent month-over-month drop with the owner and address stock, pricing, or competitive obstacles.",
    });
  }

  if (
    outlet.status !== "Active" &&
    billingSummary.billedInLatestDatasetMonth
  ) {
    items.push({
      priority: "medium",
      reason: `Master status is '${outlet.status}' despite active billing in ${billingSummary.latestDatasetMonth}`,
      recommendation:
        "Confirm active shop operations on site and verify whether master outlet status needs updating.",
    });
  }

  if (collectionIndicator.hasCollectionRemarkIndicator) {
    items.push({
      priority: "high",
      reason: `'collection pending' appeared in ${collectionIndicator.collectionPendingRemarkCount} historical visit remark(s) (Credit terms: ${collectionIndicator.creditLabel})`,
      recommendation:
        "Follow up with the owner on pending payment status before committing new credit orders (note: actual balance amount is not in CSV data).",
    });
  }

  for (const issue of visitSummary.repeatedIssues) {
    if (issue.remark === "collection pending") {
      continue;
    }
    if (issue.remark === "shop closed" || issue.remark === "owner not available") {
      items.push({
        priority: "medium",
        reason: `Repeated visit remark: '${issue.remark}' (${issue.count} times)`,
        recommendation:
          "Confirm shop opening hours or call ahead to align with owner availability.",
      });
    } else if (issue.remark === "asked for better margin") {
      items.push({
        priority: "medium",
        reason: `Repeated commercial remark: 'asked for better margin' (${issue.count} times)`,
        recommendation:
          "Prepare current volume/slab scheme details to address margin concerns constructively.",
      });
    } else if (issue.remark === "display not as per norms") {
      items.push({
        priority: "medium",
        reason: `Repeated merchandising remark: 'display not as per norms' (${issue.count} times)`,
        recommendation:
          "Audit counter/demo display placement during this visit and agree on corrective steps.",
      });
    } else if (issue.remark === "will order next week") {
      items.push({
        priority: "medium",
        reason: `Repeated remark: 'will order next week' (${issue.count} times)`,
        recommendation:
          "Convert prior promise into a concrete model and unit commitment today.",
      });
    }
  }

  if (outlet.shared_phone_flag || outlet.has_close_neighbor) {
    items.push({
      priority: "low",
      reason:
        outlet.possible_branch_note ||
        "Located within 100m of another outlet in master data",
      recommendation:
        "Verify signage and outlet code carefully at the counter before confirming GPS check-in.",
    });
  }

  if (items.length === 0) {
    items.push({
      priority: "low",
      reason: billingSummary.hasBillingData
        ? billingSummary.trendDetails
        : "No repeated negative remarks recorded",
      recommendation:
        "Run the standard outlet-type conversation checklist and confirm next replenishment requirement.",
    });
  }

  return items;
}

function formatVisitRow(row) {
  let anomalyFlags = [];
  try {
    anomalyFlags = JSON.parse(row.anomaly_flags || "[]");
  } catch {
    anomalyFlags = [];
  }

  return {
    visitId: row.visit_id,
    source: row.source,
    visitStatus: row.visit_status,
    bdmCode: row.bdm_code,
    bdmName: row.bdm_name,
    visitDate: row.visit_date,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
    durationMins: row.duration_mins,
    purpose: row.purpose,
    remarks: row.remarks,
    notes: row.notes,
    issuesFlagged: row.issues_flagged,
    paymentCollected: row.payment_collected,
    nextOrderUnits: row.next_order_units,
    nextOrderValue: row.next_order_value,
    gpsVerificationStatus: row.gps_verification_status,
    anomalyFlags,
  };
}
