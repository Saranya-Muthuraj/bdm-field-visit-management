import crypto from "node:crypto";
import { queryAll, queryOne, withWriteTransaction } from "./db.mjs";
import { getChecklistForOutletType } from "./checklists.mjs";
import { classifyCheckinGps, findNearbyOutlets, isValidCoordinatePair } from "./geo.mjs";
import { makeDomainError, parsePositiveInt } from "./apiHelpers.mjs";
import { normalizeDate, normalizePurpose } from "./normalize.mjs";

const ALLOWED_LIVE_PURPOSES = new Set([
  "Routine Visit",
  "Follow Up",
  "New Onboarding",
  "Collection",
  "Order",
  "Complaint",
  "Stock Check",
  "Unspecified",
]);

function formatTimeHHMM(date = new Date()) {
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  return `${hh}:${mm}`;
}

function assertValidVisitDate(value) {
  const str = String(value ?? "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    throw makeDomainError("visitDate must be YYYY-MM-DD.", "INVALID_INPUT");
  }
  try {
    normalizeDate(str);
  } catch {
    throw makeDomainError(
      "visitDate is not a valid calendar date.",
      "INVALID_INPUT"
    );
  }
  return str;
}

function assertValidTime24h(value, fieldName) {
  const str = String(value ?? "").trim();
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(str)) {
    throw makeDomainError(
      `${fieldName} must be a valid 24-hour HH:MM time.`,
      "INVALID_INPUT"
    );
  }
  return str;
}

function formatDateISO(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parsePaymentCollected(raw) {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    throw makeDomainError(
      "paymentCollected must be a non-negative number when provided.",
      "INVALID_INPUT"
    );
  }
  return Math.round(num);
}

function parseOptionalNonNegInt(raw, fieldName) {
  if (raw === null || raw === undefined || raw === "") {
    return null;
  }
  const num = Number(raw);
  if (!Number.isInteger(num) || num < 0) {
    throw makeDomainError(
      `${fieldName} must be a non-negative integer when provided.`,
      "INVALID_INPUT"
    );
  }
  return num;
}

function validateChecklistResponses(responses, outletType) {
  if (responses === undefined || responses === null) {
    return [];
  }
  if (!Array.isArray(responses)) {
    throw makeDomainError(
      "checklistResponses must be an array.",
      "INVALID_INPUT"
    );
  }
  const checklist = getChecklistForOutletType(outletType);
  if (!checklist.supported) {
    if (responses.length > 0) {
      throw makeDomainError(
        `Outlet type '${outletType}' does not have a supported checklist.`,
        "UNSUPPORTED_CHECKLIST_TYPE"
      );
    }
    return [];
  }
  if (responses.length > checklist.questions.length) {
    throw makeDomainError(
      `At most ${checklist.questions.length} checklist responses are allowed.`,
      "INVALID_INPUT"
    );
  }

  const questionByKey = new Map(
    checklist.questions.map((q) => [q.key, q.question])
  );
  const seenKeys = new Set();

  return responses.map((item) => {
    if (!item || typeof item !== "object") {
      throw makeDomainError(
        "Each checklist response must be an object.",
        "INVALID_INPUT"
      );
    }
    const key = String(item.questionKey ?? "").trim();
    if (!key || !questionByKey.has(key)) {
      throw makeDomainError(
        `Invalid checklist questionKey '${key}' for outlet type '${checklist.outletType}'.`,
        "INVALID_INPUT"
      );
    }
    if (seenKeys.has(key)) {
      throw makeDomainError(
        `Duplicate checklist questionKey '${key}'.`,
        "INVALID_INPUT"
      );
    }
    seenKeys.add(key);

    return {
      questionKey: key,
      questionText: questionByKey.get(key),
      checked: item.checked ? 1 : 0,
      responseNote: item.responseNote ? String(item.responseNote).trim() : null,
    };
  });
}

function parseOptionalGpsInput({ checkinLat, checkinLng, checkinAccuracyMeters }) {
  const hasLat =
    checkinLat !== null && checkinLat !== undefined && checkinLat !== "";
  const hasLng =
    checkinLng !== null && checkinLng !== undefined && checkinLng !== "";

  if (hasLat !== hasLng) {
    throw makeDomainError(
      "Both checkinLat and checkinLng must be provided together.",
      "INVALID_INPUT"
    );
  }

  let lat = null;
  let lng = null;
  if (hasLat && hasLng) {
    if (!isValidCoordinatePair(checkinLat, checkinLng)) {
      throw makeDomainError(
        "Invalid GPS coordinates provided.",
        "INVALID_INPUT"
      );
    }
    lat = Number(checkinLat);
    lng = Number(checkinLng);
  }

  let accuracy = null;
  if (
    checkinAccuracyMeters !== null &&
    checkinAccuracyMeters !== undefined &&
    checkinAccuracyMeters !== ""
  ) {
    const num = Number(checkinAccuracyMeters);
    if (!Number.isFinite(num) || num < 0) {
      throw makeDomainError(
        "checkinAccuracyMeters must be a non-negative number.",
        "INVALID_INPUT"
      );
    }
    accuracy = Math.round(num * 10) / 10;
  }

  return { lat, lng, accuracy };
}

function computeDurationMinutes(checkInTime, checkOutTime) {
  if (!checkInTime || !checkOutTime) {
    return null;
  }
  const [inH, inM] = checkInTime.split(":").map(Number);
  const [outH, outM] = checkOutTime.split(":").map(Number);
  if (
    !Number.isFinite(inH) ||
    !Number.isFinite(inM) ||
    !Number.isFinite(outH) ||
    !Number.isFinite(outM)
  ) {
    return null;
  }
  const diff = outH * 60 + outM - (inH * 60 + inM);
  return diff >= 0 ? diff : 0;
}

function formatVisitRecord(row, checklistResponses = []) {
  let nearbyCandidates = [];
  let anomalyFlags = [];
  try {
    nearbyCandidates = row.nearby_candidates_json
      ? JSON.parse(row.nearby_candidates_json)
      : [];
  } catch {
    nearbyCandidates = [];
  }
  try {
    anomalyFlags = row.anomaly_flags ? JSON.parse(row.anomaly_flags) : [];
  } catch {
    anomalyFlags = [];
  }

  return {
    visitId: row.visit_id,
    source: row.source,
    sourceLabel:
      row.source === "live_checkin"
        ? "Newly captured live visit"
        : "Historical CSV log (visit-log.csv)",
    visitStatus: row.visit_status,
    bdmCode: row.bdm_code,
    bdmName: row.bdm_name,
    outletCode: row.outlet_code,
    outletName: row.outlet_display_name,
    outletType: row.outlet_type,
    town: row.town,
    visitDate: row.visit_date,
    checkInTime: row.check_in_time,
    checkOutTime: row.check_out_time,
    durationMins: row.duration_mins,
    purpose: row.purpose,
    remarks: row.remarks,
    notes: row.notes,
    issuesFlagged: row.issues_flagged,
    paymentCollected: row.payment_collected,
    paymentCollectedNote:
      row.source === "live_checkin"
        ? "Actual amount collected during this live visit (not an outstanding balance)."
        : null,
    nextOrderUnits: row.next_order_units,
    nextOrderValue: row.next_order_value,
    checkinLat: row.checkin_lat,
    checkinLng: row.checkin_lng,
    checkinAccuracyMeters: row.checkin_accuracy_m,
    distanceToOutletMeters: row.distance_to_outlet_m,
    nearbyCandidates,
    explicitOutletConfirmed: Boolean(row.explicit_outlet_confirmed),
    gpsVerificationStatus: row.gps_verification_status,
    anomalyFlags,
    checklistResponses,
  };
}

export async function listVisits({
  source = "all",
  bdmCode = "",
  outletCode = "",
  visitStatus = "",
  anomaly = "",
  page = 1,
  limit = 25,
} = {}) {
  const safePage = parsePositiveInt(page, 1, 10000);
  const safeLimit = parsePositiveInt(limit, 25, 100);
  const offset = (safePage - 1) * safeLimit;

  const where = [];
  const params = [];

  if (source && source !== "all") {
    if (source !== "csv_import" && source !== "live_checkin") {
      throw makeDomainError(
        "source must be 'csv_import', 'live_checkin', or 'all'.",
        "INVALID_INPUT"
      );
    }
    where.push("v.source = ?");
    params.push(source);
  }

  if (bdmCode.trim()) {
    where.push("v.bdm_code = ?");
    params.push(bdmCode.trim());
  }

  if (outletCode.trim()) {
    where.push("v.outlet_code = ?");
    params.push(outletCode.trim());
  }

  if (visitStatus.trim()) {
    if (visitStatus !== "completed" && visitStatus !== "in_progress") {
      throw makeDomainError(
        "visitStatus must be 'completed' or 'in_progress'.",
        "INVALID_INPUT"
      );
    }
    where.push("v.visit_status = ?");
    params.push(visitStatus);
  }

  if (anomaly.trim()) {
    where.push("v.anomaly_flags LIKE ?");
    params.push(`%"${anomaly.trim()}"%`);
  }

  const whereSql = where.length > 0 ? `WHERE ${where.join(" AND ")}` : "";

  const countRow = await queryOne(
    `SELECT COUNT(*) AS total FROM visits v ${whereSql}`,
    params
  );
  const total = countRow?.total ?? 0;

  const rows = await queryAll(
    `SELECT
       v.*,
       b.name AS bdm_name,
       o.display_name AS outlet_display_name,
       o.outlet_type,
       o.town
     FROM visits v
     JOIN bdms b ON b.bdm_code = v.bdm_code
     JOIN outlets o ON o.outlet_code = v.outlet_code
     ${whereSql}
     ORDER BY
       CASE WHEN v.source = 'live_checkin' THEN 0 ELSE 1 END,
       v.visit_date DESC,
       COALESCE(v.check_in_time, '') DESC,
       v.visit_id DESC
     LIMIT ? OFFSET ?`,
    [...params, safeLimit, offset]
  );

  return {
    items: rows.map((r) => formatVisitRecord(r)),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function getVisitById(visitId) {
  const id = (visitId ?? "").trim();
  if (!id) {
    throw makeDomainError("visitId is required.", "INVALID_INPUT");
  }

  const row = await queryOne(
    `SELECT
       v.*,
       b.name AS bdm_name,
       o.display_name AS outlet_display_name,
       o.outlet_type,
       o.town
     FROM visits v
     JOIN bdms b ON b.bdm_code = v.bdm_code
     JOIN outlets o ON o.outlet_code = v.outlet_code
     WHERE v.visit_id = ?`,
    [id]
  );
  if (!row) {
    throw makeDomainError(`Visit not found: ${id}`, "NOT_FOUND");
  }

  const responses = await queryAll(
    `SELECT question_key, question_text, checked, response_note
     FROM visit_checklist_responses
     WHERE visit_id = ?
     ORDER BY id ASC`,
    [id]
  );

  return {
    ...formatVisitRecord(
      row,
      responses.map((r) => ({
        questionKey: r.question_key,
        questionText: r.question_text,
        checked: Boolean(r.checked),
        responseNote: r.response_note,
      }))
    ),
    checklistDefinition: getChecklistForOutletType(row.outlet_type),
  };
}

export async function createLiveVisit(payload) {
  const bdmCode = String(payload.bdmCode ?? "").trim();
  const outletCode = String(payload.outletCode ?? "").trim();

  if (!bdmCode || !outletCode) {
    throw makeDomainError(
      "bdmCode and outletCode are required.",
      "INVALID_INPUT"
    );
  }

  if (payload.explicitOutletConfirmed !== true) {
    throw makeDomainError(
      "Explicit BDM confirmation of the selected outlet is required (explicitOutletConfirmed: true).",
      "MISSING_CONFIRMATION"
    );
  }

  const bdm = await queryOne(`SELECT * FROM bdms WHERE bdm_code = ?`, [bdmCode]);
  if (!bdm) {
    throw makeDomainError(`Unknown BDM code: ${bdmCode}`, "NOT_FOUND");
  }

  const outlet = await queryOne(`SELECT * FROM outlets WHERE outlet_code = ?`, [
    outletCode,
  ]);
  if (!outlet) {
    throw makeDomainError(`Unknown outlet code: ${outletCode}`, "NOT_FOUND");
  }

  const visitDate = payload.visitDate
    ? assertValidVisitDate(payload.visitDate)
    : formatDateISO();

  const checkInTime = payload.checkInTime
    ? assertValidTime24h(payload.checkInTime, "checkInTime")
    : formatTimeHHMM();

  const duplicateActive = await queryOne(
    `SELECT visit_id FROM visits
     WHERE source = 'live_checkin'
       AND visit_status = 'in_progress'
       AND bdm_code = ?
       AND outlet_code = ?
       AND visit_date = ?`,
    [bdmCode, outletCode, visitDate]
  );
  if (duplicateActive) {
    throw makeDomainError(
      `An active check-in (${duplicateActive.visit_id}) already exists for ${bdmCode} at ${outletCode} on ${visitDate}.`,
      "ACTIVE_VISIT_EXISTS",
      { existingVisitId: duplicateActive.visit_id }
    );
  }

  const gpsInput = parseOptionalGpsInput({
    checkinLat: payload.checkinLat,
    checkinLng: payload.checkinLng,
    checkinAccuracyMeters: payload.checkinAccuracyMeters,
  });

  let nearbyCandidates = [];
  if (gpsInput.lat !== null && gpsInput.lng !== null) {
    const nearbyResult = await findNearbyOutlets({
      latitude: gpsInput.lat,
      longitude: gpsInput.lng,
      radiusMeters: payload.radiusMeters ?? 250,
      limit: 15,
    });
    nearbyCandidates = nearbyResult.candidates;
  }

  const gpsCheck = classifyCheckinGps({
    checkinLat: gpsInput.lat,
    checkinLng: gpsInput.lng,
    accuracyMeters: gpsInput.accuracy,
    outletLat: outlet.latitude,
    outletLng: outlet.longitude,
    confirmedOutletCode: outletCode,
    radiusMeters: payload.radiusMeters ?? 250,
    nearbyCandidatesCount: nearbyCandidates.length,
  });

  const normalizedPurpose = payload.purpose
    ? normalizePurpose(payload.purpose)
    : "Routine Visit";
  if (!ALLOWED_LIVE_PURPOSES.has(normalizedPurpose)) {
    throw makeDomainError(
      `Unsupported visit purpose: ${payload.purpose}`,
      "INVALID_INPUT"
    );
  }

  const checklistResponses = validateChecklistResponses(
    payload.checklistResponses,
    outlet.outlet_type
  );
  const paymentCollected = parsePaymentCollected(payload.paymentCollected);
  const nextOrderUnits = parseOptionalNonNegInt(
    payload.nextOrderUnits,
    "nextOrderUnits"
  );
  const nextOrderValue = parsePaymentCollected(payload.nextOrderValue);

  const completeNow = payload.completeNow === true;
  const checkOutTime = completeNow
    ? payload.checkOutTime
      ? assertValidTime24h(payload.checkOutTime, "checkOutTime")
      : formatTimeHHMM()
    : null;

  const durationMins = completeNow
    ? payload.durationMins !== undefined && payload.durationMins !== null
      ? parseOptionalNonNegInt(payload.durationMins, "durationMins")
      : computeDurationMinutes(checkInTime, checkOutTime)
    : null;

  const visitStatus = completeNow ? "completed" : "in_progress";
  const anomalyFlags = [];
  if (bdm.territory !== outlet.town) {
    anomalyFlags.push("cross_territory");
  }
  if (
    gpsCheck.gpsVerificationStatus === "gps_low_accuracy" ||
    gpsCheck.gpsVerificationStatus === "gps_outside_radius" ||
    gpsCheck.gpsVerificationStatus === "gps_unavailable_or_denied"
  ) {
    anomalyFlags.push(gpsCheck.gpsVerificationStatus);
  }

  const visitId = await withWriteTransaction((db) => {
    const seqStmt = db.prepare(
      `SELECT COUNT(*) AS c FROM visits WHERE source = 'live_checkin'`
    );
    seqStmt.step();
    const { c } = seqStmt.getAsObject();
    seqStmt.free();
    const nextNum = Number(c) + 1;
    const suffix = crypto.randomUUID().slice(0, 4).toUpperCase();
    const generatedId = `LV-${String(nextNum).padStart(5, "0")}-${suffix}`;

    db.run(
      `INSERT INTO visits (
        visit_id, source, visit_status, bdm_code, outlet_code, visit_date,
        check_in_time, check_out_time, duration_mins, purpose, remarks,
        notes, issues_flagged, payment_collected, next_order_units, next_order_value,
        checkin_lat, checkin_lng, checkin_accuracy_m, distance_to_outlet_m,
        nearby_candidates_json, explicit_outlet_confirmed,
        gps_verification_status, anomaly_flags
      ) VALUES (
        ?, 'live_checkin', ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?,
        ?, ?, ?, ?,
        ?, 1,
        ?, ?
      )`,
      [
        generatedId,
        visitStatus,
        bdmCode,
        outletCode,
        visitDate,
        checkInTime,
        checkOutTime,
        durationMins,
        normalizedPurpose,
        payload.remarks ? String(payload.remarks).trim() : null,
        payload.notes ? String(payload.notes).trim() : null,
        payload.issuesFlagged ? String(payload.issuesFlagged).trim() : null,
        paymentCollected,
        nextOrderUnits,
        nextOrderValue,
        gpsInput.lat,
        gpsInput.lng,
        gpsInput.accuracy,
        gpsCheck.distanceToOutletMeters,
        JSON.stringify(nearbyCandidates),
        gpsCheck.gpsVerificationStatus,
        JSON.stringify(anomalyFlags),
      ]
    );

    if (checklistResponses.length > 0) {
      const insertResp = db.prepare(`
        INSERT INTO visit_checklist_responses (
          visit_id, question_key, question_text, checked, response_note
        ) VALUES (?, ?, ?, ?, ?)
      `);
      for (const resp of checklistResponses) {
        insertResp.run([
          generatedId,
          resp.questionKey,
          resp.questionText,
          resp.checked,
          resp.responseNote,
        ]);
      }
      insertResp.free();
    }

    // Update matching manual beat plan status if present (never auto-create beat items).
    db.run(
      `UPDATE beat_plan_items
       SET status = ?
       WHERE bdm_code = ? AND outlet_code = ? AND plan_date = ?`,
      [completeNow ? "completed" : "in_progress", bdmCode, outletCode, visitDate]
    );

    return generatedId;
  });

  const created = await getVisitById(visitId);
  return {
    ...created,
    honestGpsLabel: gpsCheck.honestLabel,
    gpsConclusiveVerification: false,
  };
}

export async function updateLiveVisit(visitId, payload) {
  const id = (visitId ?? "").trim();
  if (!id) {
    throw makeDomainError("visitId is required.", "INVALID_INPUT");
  }

  const existing = await queryOne(
    `SELECT v.*, o.outlet_type
     FROM visits v
     JOIN outlets o ON o.outlet_code = v.outlet_code
     WHERE v.visit_id = ?`,
    [id]
  );
  if (!existing) {
    throw makeDomainError(`Visit not found: ${id}`, "NOT_FOUND");
  }

  if (existing.source !== "live_checkin") {
    throw makeDomainError(
      "Historical CSV-imported visits are read-only and cannot be modified.",
      "HISTORICAL_VISIT_IMMUTABLE"
    );
  }

  const action = payload.action ? String(payload.action).trim() : "save";
  if (action !== "save" && action !== "checkout") {
    throw makeDomainError(
      "action must be 'save' or 'checkout'.",
      "INVALID_INPUT"
    );
  }

  if (existing.visit_status === "completed") {
    throw makeDomainError(
      `Visit ${id} has already checked out and cannot be modified.`,
      "VISIT_ALREADY_COMPLETED"
    );
  }

  const checklistResponses =
    payload.checklistResponses !== undefined
      ? validateChecklistResponses(
          payload.checklistResponses,
          existing.outlet_type
        )
      : null;

  const purpose =
    payload.purpose !== undefined
      ? normalizePurpose(payload.purpose)
      : existing.purpose;
  if (!ALLOWED_LIVE_PURPOSES.has(purpose)) {
    throw makeDomainError(`Unsupported purpose: ${payload.purpose}`, "INVALID_INPUT");
  }

  const remarks =
    payload.remarks !== undefined
      ? payload.remarks
        ? String(payload.remarks).trim()
        : null
      : existing.remarks;
  const notes =
    payload.notes !== undefined
      ? payload.notes
        ? String(payload.notes).trim()
        : null
      : existing.notes;
  const issuesFlagged =
    payload.issuesFlagged !== undefined
      ? payload.issuesFlagged
        ? String(payload.issuesFlagged).trim()
        : null
      : existing.issues_flagged;

  const paymentCollected =
    payload.paymentCollected !== undefined
      ? parsePaymentCollected(payload.paymentCollected)
      : existing.payment_collected;

  const nextOrderUnits =
    payload.nextOrderUnits !== undefined
      ? parseOptionalNonNegInt(payload.nextOrderUnits, "nextOrderUnits")
      : existing.next_order_units;

  const nextOrderValue =
    payload.nextOrderValue !== undefined
      ? parsePaymentCollected(payload.nextOrderValue)
      : existing.next_order_value;

  const nextVisitStatus =
    action === "checkout" ? "completed" : existing.visit_status;
  let checkOutTime = existing.check_out_time;
  let durationMins = existing.duration_mins;

  if (action === "checkout") {
    checkOutTime = payload.checkOutTime
      ? assertValidTime24h(payload.checkOutTime, "checkOutTime")
      : formatTimeHHMM();
    durationMins =
      payload.durationMins !== undefined && payload.durationMins !== null
        ? parseOptionalNonNegInt(payload.durationMins, "durationMins")
        : computeDurationMinutes(existing.check_in_time, checkOutTime);
  }

  await withWriteTransaction((db) => {
    db.run(
      `UPDATE visits
       SET
         visit_status = ?,
         check_out_time = ?,
         duration_mins = ?,
         purpose = ?,
         remarks = ?,
         notes = ?,
         issues_flagged = ?,
         payment_collected = ?,
         next_order_units = ?,
         next_order_value = ?
       WHERE visit_id = ?`,
      [
        nextVisitStatus,
        checkOutTime,
        durationMins,
        purpose,
        remarks,
        notes,
        issuesFlagged,
        paymentCollected,
        nextOrderUnits,
        nextOrderValue,
        id,
      ]
    );

    if (checklistResponses !== null) {
      db.run(`DELETE FROM visit_checklist_responses WHERE visit_id = ?`, [id]);
      if (checklistResponses.length > 0) {
        const insertResp = db.prepare(`
          INSERT INTO visit_checklist_responses (
            visit_id, question_key, question_text, checked, response_note
          ) VALUES (?, ?, ?, ?, ?)
        `);
        for (const resp of checklistResponses) {
          insertResp.run([
            id,
            resp.questionKey,
            resp.questionText,
            resp.checked,
            resp.responseNote,
          ]);
        }
        insertResp.free();
      }
    }

    if (action === "checkout") {
      db.run(
        `UPDATE beat_plan_items
         SET status = 'completed'
         WHERE bdm_code = ? AND outlet_code = ? AND plan_date = ?`,
        [existing.bdm_code, existing.outlet_code, existing.visit_date]
      );
    }
  });

  return getVisitById(id);
}
