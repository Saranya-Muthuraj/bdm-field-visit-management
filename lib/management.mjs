import { queryAll, queryOne } from "./db.mjs";

export async function getManagementOverview() {
  const [
    outletStats,
    billingTotals,
    visitCounts,
    bdmRows,
    monthlyBillingRows,
    unvisitedOutlets,
    nonBillingVisitedRows,
    highValueUnderVisitedRows,
    contractionRow,
    remarkBreakdownRows,
    suspiciousSampleRows,
  ] = await Promise.all([
    queryOne(`
      SELECT
        COUNT(*) AS total_outlets,
        SUM(CASE WHEN latitude IS NOT NULL AND longitude IS NOT NULL THEN 1 ELSE 0 END) AS geocoded_outlets,
        SUM(CASE WHEN latitude IS NULL OR longitude IS NULL THEN 1 ELSE 0 END) AS missing_gps_outlets,
        SUM(CASE WHEN outlet_name IS NULL THEN 1 ELSE 0 END) AS missing_name_outlets,
        SUM(CASE WHEN shared_phone_flag = 1 THEN 1 ELSE 0 END) AS shared_phone_outlets
      FROM outlets
    `),
    queryOne(`
      SELECT
        COUNT(DISTINCT outlet_code) AS billing_outlets,
        COALESCE(SUM(units), 0) AS total_units,
        COALESCE(SUM(value), 0) AS total_value
      FROM billing_monthly
    `),
    queryOne(`
      SELECT
        SUM(CASE WHEN source = 'csv_import' THEN 1 ELSE 0 END) AS historical_visits,
        SUM(CASE WHEN source = 'live_checkin' THEN 1 ELSE 0 END) AS live_visits,
        SUM(CASE WHEN source = 'live_checkin' AND visit_status = 'completed' THEN 1 ELSE 0 END) AS live_completed_visits,
        SUM(CASE WHEN source = 'live_checkin' AND visit_status = 'in_progress' THEN 1 ELSE 0 END) AS live_in_progress_visits,
        SUM(CASE WHEN source = 'live_checkin' AND gps_verification_status = 'gps_assisted_confirmed' THEN 1 ELSE 0 END) AS live_gps_assisted_confirmed,
        SUM(CASE WHEN source = 'csv_import' AND anomaly_flags LIKE '%after_hours%' THEN 1 ELSE 0 END) AS historical_after_hours,
        SUM(CASE WHEN source = 'csv_import' AND anomaly_flags LIKE '%closed_with_duration%' THEN 1 ELSE 0 END) AS historical_closed_with_duration,
        SUM(CASE WHEN source = 'csv_import' AND anomaly_flags LIKE '%missing_duration%' THEN 1 ELSE 0 END) AS historical_missing_duration,
        SUM(CASE WHEN source = 'csv_import' AND anomaly_flags LIKE '%cross_territory%' THEN 1 ELSE 0 END) AS historical_cross_territory
      FROM visits
    `),
    queryAll(`
      SELECT
        b.bdm_code,
        b.name,
        b.territory,
        (SELECT COUNT(*) FROM outlet_bdm_links l WHERE l.bdm_code = b.bdm_code AND l.is_territory_match = 1) AS territory_outlets,
        (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import') AS historical_visits,
        (SELECT COUNT(DISTINCT v.outlet_code) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import') AS historical_unique_outlets,
        (SELECT ROUND(AVG(v.duration_mins), 1) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import' AND v.duration_mins IS NOT NULL) AS historical_avg_duration,
        (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import' AND v.remarks IN ('shop closed', 'owner not available')) AS historical_unproductive_visits,
        (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'csv_import' AND v.anomaly_flags LIKE '%cross_territory%') AS historical_cross_territory_visits,
        (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'live_checkin') AS live_visits,
        (SELECT COUNT(*) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'live_checkin' AND v.gps_verification_status = 'gps_assisted_confirmed') AS live_gps_assisted_visits,
        (SELECT COALESCE(SUM(v.payment_collected), 0) FROM visits v WHERE v.bdm_code = b.bdm_code AND v.source = 'live_checkin' AND v.payment_collected IS NOT NULL) AS live_payments_collected_sum
      FROM bdms b
      ORDER BY b.bdm_code ASC
    `),
    queryAll(`
      SELECT
        month,
        COUNT(*) AS billing_rows,
        SUM(CASE WHEN value > 0 THEN 1 ELSE 0 END) AS active_billing_outlets,
        COALESCE(SUM(units), 0) AS total_units,
        COALESCE(SUM(value), 0) AS total_value
      FROM billing_monthly
      GROUP BY month
      ORDER BY month ASC
    `),
    queryAll(`
      SELECT o.outlet_code, o.display_name, o.town, o.outlet_type, o.status
      FROM outlets o
      WHERE NOT EXISTS (SELECT 1 FROM visits v WHERE v.outlet_code = o.outlet_code)
      ORDER BY o.outlet_code ASC
    `),
    queryAll(`
      SELECT
        o.outlet_code,
        o.display_name,
        o.town,
        o.outlet_type,
        o.status,
        COUNT(v.visit_id) AS total_visits
      FROM outlets o
      JOIN visits v ON v.outlet_code = o.outlet_code
      WHERE NOT EXISTS (SELECT 1 FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code)
      GROUP BY o.outlet_code
      ORDER BY total_visits DESC, o.outlet_code ASC
      LIMIT 15
    `),
    queryAll(`
      SELECT
        o.outlet_code,
        o.display_name,
        o.town,
        o.status,
        bm.value AS july_value,
        (SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code) AS total_visits
      FROM billing_monthly bm
      JOIN outlets o ON o.outlet_code = bm.outlet_code
      WHERE bm.month = '2026-07'
        AND bm.value >= 2000000
        AND (SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code) <= 3
      ORDER BY bm.value DESC
    `),
    queryOne(`
      SELECT
        COUNT(*) AS early_active_outlets,
        SUM(CASE WHEN late_month_value = 0 THEN 1 ELSE 0 END) AS stopped_in_jun_jul,
        SUM(CASE WHEN early_value > 0 AND late_value < early_value * 0.5 THEN 1 ELSE 0 END) AS declined_gt_50_pct
      FROM (
        SELECT
          outlet_code,
          SUM(CASE WHEN month IN ('2026-02','2026-03','2026-04') THEN value ELSE 0 END) AS early_value,
          SUM(CASE WHEN month IN ('2026-06','2026-07') THEN value ELSE 0 END) AS late_month_value,
          SUM(CASE WHEN month IN ('2026-05','2026-06','2026-07') THEN value ELSE 0 END) AS late_value
        FROM billing_monthly
        GROUP BY outlet_code
        HAVING early_value > 0
      )
    `),
    queryAll(`
      SELECT
        COALESCE(remarks, '(blank)') AS remark,
        COUNT(*) AS total_count,
        SUM(CASE WHEN source = 'csv_import' THEN 1 ELSE 0 END) AS historical_count,
        SUM(CASE WHEN source = 'live_checkin' THEN 1 ELSE 0 END) AS live_count
      FROM visits
      GROUP BY COALESCE(remarks, '(blank)')
      ORDER BY total_count DESC
    `),
    queryAll(`
      SELECT
        v.visit_id,
        v.source,
        v.visit_status,
        v.bdm_code,
        b.name AS bdm_name,
        v.outlet_code,
        o.display_name AS outlet_name,
        o.town,
        v.visit_date,
        v.check_in_time,
        v.duration_mins,
        v.remarks,
        v.gps_verification_status,
        v.anomaly_flags
      FROM visits v
      JOIN bdms b ON b.bdm_code = v.bdm_code
      JOIN outlets o ON o.outlet_code = v.outlet_code
      WHERE
        (v.source = 'csv_import' AND (
          v.anomaly_flags LIKE '%after_hours%'
          OR v.anomaly_flags LIKE '%closed_with_duration%'
          OR v.anomaly_flags LIKE '%cross_territory%'
        ))
        OR (v.source = 'live_checkin' AND v.gps_verification_status IN (
          'gps_low_accuracy', 'gps_outside_radius', 'gps_unavailable_or_denied', 'outlet_gps_missing'
        ))
      ORDER BY
        CASE WHEN v.source = 'live_checkin' THEN 0 ELSE 1 END,
        v.visit_date DESC,
        v.visit_id DESC
      LIMIT 40
    `),
  ]);

  const nonBillingSummary = await queryOne(`
    SELECT
      COUNT(*) AS zero_billing_outlets,
      COALESCE(SUM(visit_cnt), 0) AS visits_to_zero_billing_outlets
    FROM (
      SELECT
        o.outlet_code,
        (SELECT COUNT(*) FROM visits v WHERE v.outlet_code = o.outlet_code) AS visit_cnt
      FROM outlets o
      WHERE NOT EXISTS (SELECT 1 FROM billing_monthly bm WHERE bm.outlet_code = o.outlet_code)
    )
  `);

  return {
    dataProvenance: {
      historicalCsvNote:
        "Historical figures come strictly from outlets.csv, billing-monthly.csv (Feb–Jul 2026), visit-log.csv (May–Jul 2026), and bdms.csv. Historical CSV visits lack GPS coordinates and are marked unverified_historical.",
      liveVisitsNote:
        "Live visits come exclusively from check-ins recorded in this application. GPS-assisted check-ins require explicit BDM outlet confirmation and never claim conclusive verification by GPS alone.",
    },
    summary: {
      totalOutlets: outletStats.total_outlets,
      geocodedOutlets: outletStats.geocoded_outlets,
      missingGpsOutlets: outletStats.missing_gps_outlets,
      missingNameOutlets: outletStats.missing_name_outlets,
      sharedPhoneOutlets: outletStats.shared_phone_outlets,
      billingOutlets: billingTotals.billing_outlets,
      zeroBillingOutlets: nonBillingSummary.zero_billing_outlets,
      unvisitedOutletsCount: unvisitedOutlets.length,
      totalSixMonthUnits: billingTotals.total_units,
      totalSixMonthValue: billingTotals.total_value,
      historicalVisitsCount: visitCounts.historical_visits ?? 0,
      liveVisitsCount: visitCounts.live_visits ?? 0,
      liveCompletedVisitsCount: visitCounts.live_completed_visits ?? 0,
      liveInProgressVisitsCount: visitCounts.live_in_progress_visits ?? 0,
      liveGpsAssistedConfirmedCount: visitCounts.live_gps_assisted_confirmed ?? 0,
    },
    bdmPerformance: bdmRows.map((r) => ({
      bdmCode: r.bdm_code,
      name: r.name,
      territory: r.territory,
      territoryOutlets: r.territory_outlets,
      historicalVisits: r.historical_visits,
      historicalUniqueOutlets: r.historical_unique_outlets,
      historicalAvgDurationMins: r.historical_avg_duration,
      historicalUnproductiveVisits: r.historical_unproductive_visits,
      historicalCrossTerritoryVisits: r.historical_cross_territory_visits,
      liveVisits: r.live_visits,
      liveGpsAssistedVisits: r.live_gps_assisted_visits,
      livePaymentsCollectedSum: r.live_payments_collected_sum,
    })),
    outletCoverage: {
      unvisitedOutlets: unvisitedOutlets.map((o) => ({
        outletCode: o.outlet_code,
        outletName: o.display_name,
        town: o.town,
        outletType: o.outlet_type,
        status: o.status,
      })),
      zeroBillingOutletsCount: nonBillingSummary.zero_billing_outlets,
      visitsToZeroBillingOutlets: nonBillingSummary.visits_to_zero_billing_outlets,
      topVisitedZeroBillingOutlets: nonBillingVisitedRows.map((r) => ({
        outletCode: r.outlet_code,
        outletName: r.display_name,
        town: r.town,
        outletType: r.outlet_type,
        status: r.status,
        totalVisits: r.total_visits,
      })),
      highValueUnderVisitedOutlets: highValueUnderVisitedRows.map((r) => ({
        outletCode: r.outlet_code,
        outletName: r.display_name,
        town: r.town,
        status: r.status,
        julyValue: r.july_value,
        totalVisits: r.total_visits,
      })),
    },
    billingTrends: {
      monthly: monthlyBillingRows.map((r) => ({
        month: r.month,
        billingRows: r.billing_rows,
        activeBillingOutlets: r.active_billing_outlets,
        totalUnits: r.total_units,
        totalValue: r.total_value,
      })),
      contraction: {
        earlyActiveOutletsFebToApr: contractionRow?.early_active_outlets ?? 0,
        stoppedInJunJulCount: contractionRow?.stopped_in_jun_jul ?? 0,
        declinedOver50PctCount: contractionRow?.declined_gt_50_pct ?? 0,
      },
    },
    unproductiveVisits: {
      remarkBreakdown: remarkBreakdownRows.map((r) => ({
        remark: r.remark,
        totalCount: r.total_count,
        historicalCount: r.historical_count,
        liveCount: r.live_count,
      })),
      visitsToZeroBillingOutlets: nonBillingSummary.visits_to_zero_billing_outlets,
    },
    suspiciousAndUnverifiableVisits: {
      counts: {
        unverifiedHistoricalGps: visitCounts.historical_visits ?? 0,
        afterHours: visitCounts.historical_after_hours ?? 0,
        closedWithDuration: visitCounts.historical_closed_with_duration ?? 0,
        missingDuration: visitCounts.historical_missing_duration ?? 0,
        crossTerritory: visitCounts.historical_cross_territory ?? 0,
      },
      sampleRecords: suspiciousSampleRows.map((r) => {
        let flags = [];
        try {
          flags = JSON.parse(r.anomaly_flags || "[]");
        } catch {
          flags = [];
        }
        return {
          visitId: r.visit_id,
          source: r.source,
          visitStatus: r.visit_status,
          bdmCode: r.bdm_code,
          bdmName: r.bdm_name,
          outletCode: r.outlet_code,
          outletName: r.outlet_name,
          town: r.town,
          visitDate: r.visit_date,
          checkInTime: r.check_in_time,
          durationMins: r.duration_mins,
          remarks: r.remarks,
          gpsVerificationStatus: r.gps_verification_status,
          anomalyFlags: flags,
        };
      }),
    },
  };
}
