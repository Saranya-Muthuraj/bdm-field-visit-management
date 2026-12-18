import path from "node:path";
import { readCsvFile } from "./csv.mjs";
import {
  detectHistoricalVisitAnomalies,
  haversineMeters,
  normalizeCoordinates,
  normalizeCreditDays,
  normalizeDate,
  normalizeNullableInt,
  normalizeOutletName,
  normalizePhone,
  normalizePurpose,
  normalizeStatus,
  normalizeTime,
  normalizeTown,
} from "./normalize.mjs";

/**
 * Import and normalize all four original CSV files into the SQLite database.
 * Original CSV files in `data/` are only read and never modified.
 * Note: `beat_plan_items` intentionally starts empty (no official beat plan exists in CSVs).
 */
export function importAllCsvs(db, dataDir = path.join(process.cwd(), "data")) {
  const bdmsCsv = readCsvFile(path.join(dataDir, "bdms.csv"));
  const outletsCsv = readCsvFile(path.join(dataDir, "outlets.csv"));
  const billingCsv = readCsvFile(path.join(dataDir, "billing-monthly.csv"));
  const visitsCsv = readCsvFile(path.join(dataDir, "visit-log.csv"));

  const bdmRecords = bdmsCsv.rows.map((row) => ({
    bdmCode: row["BDM Code"].trim(),
    name: row["Name"].trim(),
    rawTerritory: row["Territory"].trim(),
    territory: normalizeTown(row["Territory"]),
    phone: normalizePhone(row["Phone"]),
    joinedDate: normalizeDate(row["Joined"]),
  }));

  const bdmTerritoryByCode = new Map(
    bdmRecords.map((b) => [b.bdmCode, b.territory])
  );

  // First pass: normalize outlets and track phone sharing without merging any records.
  const phoneFirstSeen = new Map();
  const phoneCounts = new Map();
  const rawOutletRecords = outletsCsv.rows.map((row) => {
    const outletCode = row["Outlet Code"].trim();
    const { outletName, displayName } = normalizeOutletName(
      row["Outlet Name"],
      outletCode
    );
    const phone = normalizePhone(row["Phone"]);
    if (phone) {
      phoneCounts.set(phone, (phoneCounts.get(phone) ?? 0) + 1);
      if (!phoneFirstSeen.has(phone)) {
        phoneFirstSeen.set(phone, outletCode);
      }
    }
    const credit = normalizeCreditDays(row["Credit Days"]);
    const coords = normalizeCoordinates(row["Latitude"], row["Longitude"]);

    return {
      outletCode,
      outletName,
      displayName,
      outletType: row["Type"].trim(),
      rawTown: row["Town"].trim(),
      town: normalizeTown(row["Town"]),
      ownerName: row["Owner Name"].trim(),
      phone,
      onboardedDate: normalizeDate(row["Onboarded"]),
      creditDays: credit.days,
      creditLabel: credit.label,
      latitude: coords.latitude,
      longitude: coords.longitude,
      rawStatus: row["Status"].trim(),
      status: normalizeStatus(row["Status"]),
    };
  });

  // Detect shared phones and close geographic neighbors (<= 100m, including 0m co-located shops).
  const closeNeighborSet = new Set();
  const geocoded = rawOutletRecords.filter(
    (o) => o.latitude !== null && o.longitude !== null
  );
  for (let i = 0; i < geocoded.length; i += 1) {
    for (let j = i + 1; j < geocoded.length; j += 1) {
      const a = geocoded[i];
      const b = geocoded[j];
      const d = haversineMeters(a.latitude, a.longitude, b.latitude, b.longitude);
      if (d <= 100) {
        closeNeighborSet.add(a.outletCode);
        closeNeighborSet.add(b.outletCode);
      }
    }
  }

  const outletTownByCode = new Map();
  const outletRecords = rawOutletRecords.map((o) => {
    outletTownByCode.set(o.outletCode, o.town);
    const isSharedPhone = o.phone ? (phoneCounts.get(o.phone) ?? 0) > 1 : false;
    const primaryCode = o.phone ? phoneFirstSeen.get(o.phone) : null;
    const possibleBranchNote =
      isSharedPhone && primaryCode && primaryCode !== o.outletCode
        ? `Shares normalized phone with ${primaryCode}`
        : isSharedPhone
          ? "Shares normalized phone with another outlet record"
          : null;

    return {
      ...o,
      sharedPhoneFlag: isSharedPhone ? 1 : 0,
      possibleBranchNote,
      hasCloseNeighbor: closeNeighborSet.has(o.outletCode) ? 1 : 0,
    };
  });

  const billingRecords = billingCsv.rows.map((row) => {
    const units = Number.parseInt(row["Units"].trim(), 10);
    const value = Number.parseInt(row["Value"].trim(), 10);
    return {
      outletCode: row["Outlet Code"].trim(),
      month: row["Month"].trim(),
      units,
      value,
      asp: units > 0 ? value / units : null,
    };
  });

  const linkStats = new Map();
  const ensureLink = (outletCode, bdmCode) => {
    const key = `${outletCode}::${bdmCode}`;
    if (!linkStats.has(key)) {
      linkStats.set(key, {
        outletCode,
        bdmCode,
        isTerritoryMatch: 0,
        historicalVisitCount: 0,
        lastHistoricalVisitDate: null,
      });
    }
    return linkStats.get(key);
  };

  // Mark territory-based associations (BDM territory == outlet canonical town).
  for (const b of bdmRecords) {
    for (const o of outletRecords) {
      if (b.territory === o.town) {
        const link = ensureLink(o.outletCode, b.bdmCode);
        link.isTerritoryMatch = 1;
      }
    }
  }

  const visitRecords = visitsCsv.rows.map((row) => {
    const visitId = row["Visit ID"].trim();
    const bdmCode = row["BDM Code"].trim();
    const outletCode = row["Outlet Code"].trim();
    const visitDate = normalizeDate(row["Visit Date"]);
    const checkInTime = normalizeTime(row["Check In"]);
    const durationMins = normalizeNullableInt(row["Duration (mins)"]);
    const purpose = normalizePurpose(row["Purpose"]);
    const remarksRaw = (row["Remarks"] ?? "").trim();
    const remarks = remarksRaw ? remarksRaw : null;

    const bdmTerritory = bdmTerritoryByCode.get(bdmCode);
    const outletTown = outletTownByCode.get(outletCode);
    const isCrossTerritory = Boolean(
      bdmTerritory && outletTown && bdmTerritory !== outletTown
    );

    const anomalyFlags = detectHistoricalVisitAnomalies({
      checkInTime,
      durationMins,
      remarks,
      isCrossTerritory,
    });

    const link = ensureLink(outletCode, bdmCode);
    link.historicalVisitCount += 1;
    if (
      !link.lastHistoricalVisitDate ||
      visitDate > link.lastHistoricalVisitDate
    ) {
      link.lastHistoricalVisitDate = visitDate;
    }

    return {
      visitId,
      bdmCode,
      outletCode,
      visitDate,
      checkInTime,
      durationMins,
      purpose,
      remarks,
      anomalyFlags: JSON.stringify(anomalyFlags),
    };
  });

  db.run("BEGIN TRANSACTION;");
  try {
    const insertBdm = db.prepare(`
      INSERT INTO bdms (bdm_code, name, raw_territory, territory, phone, joined_date)
      VALUES (?, ?, ?, ?, ?, ?)
    `);
    for (const b of bdmRecords) {
      insertBdm.run([
        b.bdmCode,
        b.name,
        b.rawTerritory,
        b.territory,
        b.phone,
        b.joinedDate,
      ]);
    }
    insertBdm.free();

    const insertOutlet = db.prepare(`
      INSERT INTO outlets (
        outlet_code, outlet_name, display_name, outlet_type, raw_town, town,
        owner_name, phone, onboarded_date, credit_days, credit_label,
        latitude, longitude, raw_status, status, shared_phone_flag,
        possible_branch_note, has_close_neighbor
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    for (const o of outletRecords) {
      insertOutlet.run([
        o.outletCode,
        o.outletName,
        o.displayName,
        o.outletType,
        o.rawTown,
        o.town,
        o.ownerName,
        o.phone,
        o.onboardedDate,
        o.creditDays,
        o.creditLabel,
        o.latitude,
        o.longitude,
        o.rawStatus,
        o.status,
        o.sharedPhoneFlag,
        o.possibleBranchNote,
        o.hasCloseNeighbor,
      ]);
    }
    insertOutlet.free();

    const insertLink = db.prepare(`
      INSERT INTO outlet_bdm_links (
        outlet_code, bdm_code, is_territory_match,
        historical_visit_count, last_historical_visit_date
      ) VALUES (?, ?, ?, ?, ?)
    `);
    for (const link of linkStats.values()) {
      insertLink.run([
        link.outletCode,
        link.bdmCode,
        link.isTerritoryMatch,
        link.historicalVisitCount,
        link.lastHistoricalVisitDate,
      ]);
    }
    insertLink.free();

    const insertBilling = db.prepare(`
      INSERT INTO billing_monthly (outlet_code, month, units, value, asp)
      VALUES (?, ?, ?, ?, ?)
    `);
    for (const b of billingRecords) {
      insertBilling.run([b.outletCode, b.month, b.units, b.value, b.asp]);
    }
    insertBilling.free();

    const insertVisit = db.prepare(`
      INSERT INTO visits (
        visit_id, source, visit_status, bdm_code, outlet_code, visit_date,
        check_in_time, check_out_time, duration_mins, purpose, remarks,
        notes, issues_flagged, payment_collected, next_order_units, next_order_value,
        checkin_lat, checkin_lng, checkin_accuracy_m, distance_to_outlet_m,
        nearby_candidates_json, explicit_outlet_confirmed,
        gps_verification_status, anomaly_flags
      ) VALUES (
        ?, 'csv_import', 'completed', ?, ?, ?,
        ?, NULL, ?, ?, ?,
        NULL, NULL, NULL, NULL, NULL,
        NULL, NULL, NULL, NULL,
        NULL, 0,
        'unverified_historical', ?
      )
    `);
    for (const v of visitRecords) {
      insertVisit.run([
        v.visitId,
        v.bdmCode,
        v.outletCode,
        v.visitDate,
        v.checkInTime,
        v.durationMins,
        v.purpose,
        v.remarks,
        v.anomalyFlags,
      ]);
    }
    insertVisit.free();

    const insertMeta = db.prepare(`
      INSERT OR REPLACE INTO import_meta (key, value) VALUES (?, ?)
    `);
    const metaEntries = [
      ["imported_at", new Date().toISOString()],
      ["count_bdms", String(bdmRecords.length)],
      ["count_outlets", String(outletRecords.length)],
      ["count_billing_monthly", String(billingRecords.length)],
      ["count_visits_csv", String(visitRecords.length)],
      ["count_outlet_bdm_links", String(linkStats.size)],
    ];
    for (const [k, v] of metaEntries) {
      insertMeta.run([k, v]);
    }
    insertMeta.free();

    db.run("COMMIT;");
  } catch (err) {
    db.run("ROLLBACK;");
    throw err;
  }

  return {
    bdms: bdmRecords.length,
    outlets: outletRecords.length,
    billingMonthly: billingRecords.length,
    visits: visitRecords.length,
    outletBdmLinks: linkStats.size,
  };
}
