import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { GET as getHealth } from "../app/api/health/route.js";
import { GET as getBdms } from "../app/api/bdms/route.js";
import { GET as getSession, POST as postSession } from "../app/api/session/route.js";
import { GET as getBdmDashboard } from "../app/api/bdm/[code]/dashboard/route.js";
import { GET as getOutlets } from "../app/api/outlets/route.js";
import { GET as getOutletDetail } from "../app/api/outlets/[code]/route.js";
import { GET as getOutletNearby } from "../app/api/outlets/[code]/nearby/route.js";
import { GET as getBeatPlanRoute, POST as postBeatPlanRoute } from "../app/api/beat-plan/route.js";
import { DELETE as deleteBeatPlanRoute } from "../app/api/beat-plan/[id]/route.js";
import { GET as getVisitsRoute, POST as postVisitsRoute } from "../app/api/visits/route.js";
import { GET as getVisitDetailRoute, PATCH as patchVisitRoute } from "../app/api/visits/[id]/route.js";
import { GET as getManagementOverview } from "../app/api/management/overview/route.js";
import { getDb, queryOne, resetDbCache, withWriteTransaction } from "../lib/db.mjs";

function req(urlPath, method = "GET", body = undefined) {
  const init = { method };
  if (body !== undefined) {
    init.headers = { "Content-Type": "application/json" };
    init.body = typeof body === "string" ? body : JSON.stringify(body);
  }
  return new Request(`http://localhost:3000${urlPath}`, init);
}

test("all Step 3 API route handlers validate inputs, enforce provenance, and persist cleanly", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bdm-step3-routes-"));
  const testDbPath = path.join(tempDir, "routes-test.db");
  const prevEnv = process.env.BDM_DB_PATH;
  process.env.BDM_DB_PATH = testDbPath;
  resetDbCache();

  try {
    // 1. Health, BDMs, Session
    const healthRes = await getHealth();
    assert.equal(healthRes.status, 200);
    const healthJson = await healthRes.json();
    assert.equal(healthJson.ok, true);
    assert.equal(healthJson.data.counts.bdms, 12);
    assert.equal(healthJson.data.counts.outlets, 820);
    assert.equal(healthJson.data.counts.billingMonthly, 2142);
    assert.equal(healthJson.data.counts.historicalVisits, 5904);
    assert.equal(healthJson.data.counts.liveVisits, 0);
    assert.equal(healthJson.data.counts.beatPlanItems, 0);
    assert.equal("dbPath" in healthJson.data, false);

    const bdmsRes = await getBdms();
    assert.equal(bdmsRes.status, 200);
    assert.equal((await bdmsRes.json()).data.length, 12);

    const sessRes = await getSession(req("/api/session"));
    assert.equal(sessRes.status, 200);
    const sessJson = await sessRes.json();
    assert.equal(sessJson.data.isDemoSession, true);
    assert.equal(sessJson.data.bdmCode, "BDM001");

    const badSessRes = await postSession(req("/api/session", "POST", { role: "admin" }));
    assert.equal(badSessRes.status, 400);

    // 2. BDM Dashboard
    const dashRes = await getBdmDashboard(
      req("/api/bdm/BDM001/dashboard?date=2026-12-17"),
      { params: Promise.resolve({ code: "BDM001" }) }
    );
    assert.equal(dashRes.status, 200);
    const dashJson = await dashRes.json();
    assert.equal(dashJson.data.todaysBeatPlan.length, 0);
    assert.ok(dashJson.data.summary.territoryOutletsCount > 0);
    assert.ok(
      dashJson.data.historicallyVisitedOutsideTerritory.every(
        (o) => o.isTerritoryMatch === false
      )
    );

    const badDashRes = await getBdmDashboard(
      req("/api/bdm/BDM999/dashboard"),
      { params: Promise.resolve({ code: "BDM999" }) }
    );
    assert.equal(badDashRes.status, 404);

    // 3. Outlets search, filter, pagination, detail, nearby
    const outletsRes = await getOutlets(
      req("/api/outlets?q=Anandha&town=Madras&type=General%20Trade&status=active&page=1&limit=5")
    );
    assert.equal(outletsRes.status, 200);
    const outletsJson = await outletsRes.json();
    assert.ok(outletsJson.data.length >= 1 && outletsJson.data.length <= 5);
    assert.ok(
      outletsJson.data.every(
        (o) => o.town === "Chennai" && o.status === "Active" && o.outletType === "General Trade"
      )
    );

    const badOutletsRes = await getOutlets(req("/api/outlets?page=0"));
    assert.equal(badOutletsRes.status, 400);

    const detailRes = await getOutletDetail(req("/api/outlets/OA0008"), {
      params: Promise.resolve({ code: "OA0008" }),
    });
    assert.equal(detailRes.status, 200);
    const detailJson = await detailRes.json();
    assert.equal(detailJson.data.billing.history.length, 6);
    assert.equal("outstandingAmount" in detailJson.data.collectionIndicator, false);

    const missingDetailRes = await getOutletDetail(req("/api/outlets/OA9999"), {
      params: Promise.resolve({ code: "OA9999" }),
    });
    assert.equal(missingDetailRes.status, 404);

    const nearbyRes = await getOutletNearby(
      req("/api/outlets/OA0169/nearby?radius=100"),
      { params: Promise.resolve({ code: "OA0169" }) }
    );
    assert.equal(nearbyRes.status, 200);
    const nearbyJson = await nearbyRes.json();
    assert.equal(nearbyJson.data.requiresExplicitConfirmation, true);
    assert.ok(nearbyJson.data.candidates.some((c) => c.outletCode === "OA0812"));

    const missingGpsNearbyRes = await getOutletNearby(
      req("/api/outlets/OA0005/nearby"),
      { params: Promise.resolve({ code: "OA0005" }) }
    );
    assert.equal(missingGpsNearbyRes.status, 200);
    assert.equal((await missingGpsNearbyRes.json()).data.status, "outlet_gps_missing");

    const badRadiusRes = await getOutletNearby(
      req("/api/outlets/OA0169/nearby?radius=-5"),
      { params: Promise.resolve({ code: "OA0169" }) }
    );
    assert.equal(badRadiusRes.status, 400);

    // 4. Beat Plan: empty default, manual add, duplicate prevention, delete by id
    const missingBdmBp = await getBeatPlanRoute(req("/api/beat-plan"));
    assert.equal(missingBdmBp.status, 400);

    const emptyBp = await getBeatPlanRoute(
      req("/api/beat-plan?bdmCode=BDM001&planDate=2026-12-17")
    );
    assert.equal(emptyBp.status, 200);
    assert.deepEqual((await emptyBp.json()).data.items, []);

    const addBp = await postBeatPlanRoute(
      req("/api/beat-plan", "POST", {
        bdmCode: "BDM001",
        outletCode: "OA0003",
        planDate: "2026-12-17",
      })
    );
    assert.equal(addBp.status, 201);
    const beatItemId = (await addBp.json()).data.id;

    const dupBp = await postBeatPlanRoute(
      req("/api/beat-plan", "POST", {
        bdmCode: "BDM001",
        outletCode: "OA0003",
        planDate: "2026-12-17",
      })
    );
    assert.equal(dupBp.status, 409);

    // 5. Visits: validation, GPS check-in, checklist, payment collected, checkout
    const noConfirmRes = await postVisitsRoute(
      req("/api/visits", "POST", {
        bdmCode: "BDM001",
        outletCode: "OA0003",
        explicitOutletConfirmed: false,
      })
    );
    assert.equal(noConfirmRes.status, 400);

    const malformedJsonRes = await postVisitsRoute(
      req("/api/visits", "POST", "{bad-json")
    );
    assert.equal(malformedJsonRes.status, 400);

    const patchHistRes = await patchVisitRoute(
      req("/api/visits/V00001", "PATCH", { notes: "Cannot edit CSV" }),
      { params: Promise.resolve({ id: "V00001" }) }
    );
    assert.equal(patchHistRes.status, 409);

    const oa0169Row = await queryOne(
      "SELECT latitude, longitude FROM outlets WHERE outlet_code = 'OA0169'"
    );
    const oa0169Intel = await (
      await getOutletDetail(req("/api/outlets/OA0169"), {
        params: Promise.resolve({ code: "OA0169" }),
      })
    ).json();
    const qKey = oa0169Intel.data.checklist.questions[0].key;

    // Live GPS check-in at co-located Madurai outlet OA0169
    const createLiveRes = await postVisitsRoute(
      req("/api/visits", "POST", {
        bdmCode: "BDM002",
        outletCode: "OA0169",
        visitDate: "2026-12-17",
        explicitOutletConfirmed: true,
        checkinLat: oa0169Row.latitude,
        checkinLng: oa0169Row.longitude,
        checkinAccuracyMeters: 15,
        purpose: "Collection",
        checklistResponses: [
          { questionKey: qKey, checked: true, responseNote: "Core stock verified" },
        ],
      })
    );
    assert.equal(createLiveRes.status, 201);
    const liveVisit = (await createLiveRes.json()).data;
    assert.equal(liveVisit.source, "live_checkin");
    assert.equal(liveVisit.visitStatus, "in_progress");
    assert.equal(liveVisit.gpsVerificationStatus, "gps_assisted_confirmed");
    assert.equal(liveVisit.gpsConclusiveVerification, false);
    assert.ok(liveVisit.nearbyCandidates.some((c) => c.outletCode === "OA0812"));

    // Missing GPS check-in also allowed honestly (no blocking)
    const missingGpsLiveRes = await postVisitsRoute(
      req("/api/visits", "POST", {
        bdmCode: "BDM001",
        outletCode: "OA0003",
        visitDate: "2026-12-17",
        explicitOutletConfirmed: true,
      })
    );
    assert.equal(missingGpsLiveRes.status, 201);
    const missingGpsVisit = (await missingGpsLiveRes.json()).data;
    assert.equal(
      missingGpsVisit.gpsVerificationStatus,
      "gps_unavailable_or_denied"
    );

    // Prevent duplicate active check-in
    const dupVisitRes = await postVisitsRoute(
      req("/api/visits", "POST", {
        bdmCode: "BDM001",
        outletCode: "OA0003",
        visitDate: "2026-12-17",
        explicitOutletConfirmed: true,
      })
    );
    assert.equal(dupVisitRes.status, 409);

    // Negative payment rejected
    const badPaymentRes = await patchVisitRoute(
      req(`/api/visits/${missingGpsVisit.visitId}`, "PATCH", {
        paymentCollected: -500,
      }),
      { params: Promise.resolve({ id: missingGpsVisit.visitId }) }
    );
    assert.equal(badPaymentRes.status, 400);

    // Valid checkout with paymentCollected (live collection only, no outstanding balance)
    const checkoutRes = await patchVisitRoute(
      req(`/api/visits/${missingGpsVisit.visitId}`, "PATCH", {
        action: "checkout",
        paymentCollected: 62000,
        nextOrderUnits: 2,
        nextOrderValue: 136000,
        notes: "Collected payment during visit.",
      }),
      { params: Promise.resolve({ id: missingGpsVisit.visitId }) }
    );
    assert.equal(checkoutRes.status, 200);
    const checkedOut = (await checkoutRes.json()).data;
    assert.equal(checkedOut.visitStatus, "completed");
    assert.equal(checkedOut.paymentCollected, 62000);
    assert.equal("outstandingAmount" in checkedOut, false);
    assert.match(checkedOut.paymentCollectedNote, /during this live visit/);

    // Duplicate checkout prevented
    const dupCheckoutRes = await patchVisitRoute(
      req(`/api/visits/${missingGpsVisit.visitId}`, "PATCH", {
        action: "checkout",
      }),
      { params: Promise.resolve({ id: missingGpsVisit.visitId }) }
    );
    assert.equal(dupCheckoutRes.status, 409);

    // Verify GET /api/visits/[id] and source filtering
    const getVisitRes = await getVisitDetailRoute(
      req(`/api/visits/${liveVisit.visitId}`),
      { params: Promise.resolve({ id: liveVisit.visitId }) }
    );
    assert.equal(getVisitRes.status, 200);
    assert.equal((await getVisitRes.json()).data.checklistResponses.length, 1);

    const liveVisitsList = await (
      await getVisitsRoute(req("/api/visits?source=live_checkin"))
    ).json();
    assert.equal(liveVisitsList.data.length, 2);

    const csvVisitsList = await (
      await getVisitsRoute(req("/api/visits?source=csv_import&limit=5"))
    ).json();
    assert.equal(csvVisitsList.meta.pagination.total, 5904);

    // Delete beat plan item
    const delBpRes = await deleteBeatPlanRoute(
      req(`/api/beat-plan/${beatItemId}`, "DELETE"),
      { params: Promise.resolve({ id: String(beatItemId) }) }
    );
    assert.equal(delBpRes.status, 200);
    const delBpMissing = await deleteBeatPlanRoute(
      req(`/api/beat-plan/${beatItemId}`, "DELETE"),
      { params: Promise.resolve({ id: String(beatItemId) }) }
    );
    assert.equal(delBpMissing.status, 404);

    // 6. Management Overview
    const mgmtRes = await getManagementOverview();
    assert.equal(mgmtRes.status, 200);
    const mgmtJson = await mgmtRes.json();
    assert.equal(mgmtJson.data.summary.historicalVisitsCount, 5904);
    assert.equal(mgmtJson.data.summary.liveVisitsCount, 2);
    assert.equal(mgmtJson.data.summary.liveCompletedVisitsCount, 1);
    assert.equal(mgmtJson.data.summary.liveInProgressVisitsCount, 1);
    assert.equal(mgmtJson.data.billingTrends.contraction.stoppedInJunJulCount, 200);

    // 7. Unknown outlet type checklist rejection via POST /api/visits
    await getDb();
    await withWriteTransaction((db) => {
      db.run(
        `INSERT INTO outlets (
          outlet_code, outlet_name, display_name, outlet_type, raw_town, town,
          owner_name, phone, onboarded_date, credit_days, credit_label,
          latitude, longitude, raw_status, status
        ) VALUES (
          'TEST_UNK', 'Test Unknown', 'Test Unknown', 'Unknown Channel', 'Chennai', 'Chennai',
          'Owner', NULL, '2025-01-01', NULL, 'Unspecified',
          NULL, NULL, '', 'Unknown'
        )`
      );
    });

    const unkChecklistRes = await postVisitsRoute(
      req("/api/visits", "POST", {
        bdmCode: "BDM001",
        outletCode: "TEST_UNK",
        explicitOutletConfirmed: true,
        checklistResponses: [
          { questionKey: "gt_stock_availability", checked: true },
        ],
      })
    );
    assert.equal(unkChecklistRes.status, 400);
    assert.equal(
      (await unkChecklistRes.json()).error.code,
      "UNSUPPORTED_CHECKLIST_TYPE"
    );
  } finally {
    resetDbCache();
    if (prevEnv === undefined) {
      delete process.env.BDM_DB_PATH;
    } else {
      process.env.BDM_DB_PATH = prevEnv;
    }
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
