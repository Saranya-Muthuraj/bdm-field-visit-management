import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  addOutletToBeatPlan,
  getBeatPlan,
  removeOutletFromBeatPlan,
} from "../lib/beatPlan.mjs";
import {
  ACTUAL_OUTLET_TYPES,
  getChecklistForOutletType,
} from "../lib/checklists.mjs";
import { getDb, queryOne, resetDbCache } from "../lib/db.mjs";
import { classifyCheckinGps, findNearbyOutlets } from "../lib/geo.mjs";
import { getOutletPreVisitIntelligence } from "../lib/intelligence.mjs";

test("checklists cover all 4 actual outlet types with max 5 questions and reject unknown types", () => {
  assert.deepEqual(ACTUAL_OUTLET_TYPES, [
    "General Trade",
    "Mobile Specialist",
    "Premium Reseller",
    "Multi-Yard",
  ]);

  for (const outletType of ACTUAL_OUTLET_TYPES) {
    const result = getChecklistForOutletType(outletType);
    assert.equal(result.supported, true);
    assert.equal(result.outletType, outletType);
    assert.equal(result.isProposedAssumption, true);
    assert.ok(result.questions.length >= 1 && result.questions.length <= 5);
    for (const q of result.questions) {
      assert.ok(q.key && q.question);
      assert.ok(Array.isArray(q.options) && q.options.length >= 2);
    }
  }

  for (const unknown of ["Distributor", "Online Store", "", null, undefined]) {
    const res = getChecklistForOutletType(unknown);
    assert.equal(res.supported, false);
    assert.equal(res.status, "unsupported_outlet_type");
    assert.equal(res.questions.length, 0);
  }
});

test("nearby outlet search, pre-visit intelligence, and beat plan logic against isolated DB", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bdm-step2-test-"));
  const testDbPath = path.join(tempDir, "step2-test.db");
  const prevEnv = process.env.BDM_DB_PATH;
  process.env.BDM_DB_PATH = testDbPath;
  resetDbCache();

  try {
    await getDb();

    // 1. Multiple co-located / nearby candidates (OA0169 & OA0812 share coordinates in Madurai)
    const oa0169 = await queryOne(
      "SELECT latitude, longitude FROM outlets WHERE outlet_code = 'OA0169'"
    );
    const nearby = await findNearbyOutlets({
      latitude: oa0169.latitude,
      longitude: oa0169.longitude,
      radiusMeters: 100,
    });
    assert.equal(nearby.status, "candidates_found");
    assert.equal(nearby.gpsLabel, "GPS-assisted location");
    assert.equal(nearby.requiresExplicitConfirmation, true);
    assert.equal(nearby.conclusiveVerificationPossible, false);
    assert.equal(nearby.multipleCandidatesFound, true);
    const codes = nearby.candidates.map((c) => c.outletCode);
    assert.ok(codes.includes("OA0169"));
    assert.ok(codes.includes("OA0812"), "Branch record must not be merged");

    // 2. Missing or invalid GPS coordinates
    const missingGps = await findNearbyOutlets({
      latitude: null,
      longitude: null,
    });
    assert.equal(missingGps.status, "missing_or_invalid_gps");
    assert.equal(missingGps.candidates.length, 0);
    assert.equal(missingGps.requiresExplicitConfirmation, true);

    const zeroGps = await findNearbyOutlets({ latitude: 0, longitude: 0 });
    assert.equal(zeroGps.status, "missing_or_invalid_gps");

    // 3. Honest GPS check-in classification
    const noConfirm = classifyCheckinGps({
      checkinLat: oa0169.latitude,
      checkinLng: oa0169.longitude,
      accuracyMeters: 12,
      outletLat: oa0169.latitude,
      outletLng: oa0169.longitude,
      confirmedOutletCode: "",
    });
    assert.equal(noConfirm.valid, false);
    assert.equal(noConfirm.conclusive, false);

    const confirmedNearby = classifyCheckinGps({
      checkinLat: oa0169.latitude,
      checkinLng: oa0169.longitude,
      accuracyMeters: 18,
      outletLat: oa0169.latitude,
      outletLng: oa0169.longitude,
      confirmedOutletCode: "OA0169",
      nearbyCandidatesCount: nearby.candidates.length,
    });
    assert.equal(confirmedNearby.valid, true);
    assert.equal(confirmedNearby.gpsVerificationStatus, "gps_assisted_confirmed");
    assert.equal(confirmedNearby.conclusive, false);
    assert.match(confirmedNearby.honestLabel, /GPS-assisted location/);
    assert.match(confirmedNearby.honestLabel, /BDM-confirmed outlet/);

    const missingOutletMasterGps = classifyCheckinGps({
      checkinLat: 10.79,
      checkinLng: 78.7,
      accuracyMeters: 20,
      outletLat: null,
      outletLng: null,
      confirmedOutletCode: "OA0005",
    });
    assert.equal(missingOutletMasterGps.gpsVerificationStatus, "outlet_gps_missing");
    assert.equal(missingOutletMasterGps.conclusive, false);

    // 4. Pre-visit intelligence: sufficient billing history (OA0008 has 6 months)
    const intelSufficient = await getOutletPreVisitIntelligence("OA0008");
    assert.equal(intelSufficient.billing.hasBillingData, true);
    assert.equal(intelSufficient.billing.history.length, 6);
    assert.equal(intelSufficient.billing.latestAvailable.month, "2026-07");
    assert.equal(intelSufficient.billing.previousAvailable.month, "2026-06");
    assert.equal(intelSufficient.billing.comparison.status, "Compared");
    assert.equal(intelSufficient.historicalVisits.sourceLabel, "Historical CSV log (visit-log.csv)");
    assert.equal(intelSufficient.liveVisits.totalCount, 0);

    // 5. Pre-visit intelligence: insufficient billing history (OA0007 has 1 month; OA0807 has 0)
    const intelSingleMonth = await getOutletPreVisitIntelligence("OA0007");
    assert.equal(intelSingleMonth.billing.history.length, 1);
    assert.equal(intelSingleMonth.billing.comparison.status, "Insufficient data");
    assert.equal(intelSingleMonth.billing.trendIndicator, "Insufficient data");

    const intelNoData = await getOutletPreVisitIntelligence("OA0807");
    assert.equal(intelNoData.billing.hasBillingData, false);
    assert.equal(intelNoData.billing.trendIndicator, "Insufficient data");
    assert.equal(intelNoData.historicalVisits.totalCount, 0);

    // 6. Collection remarks as indicators only — no outstanding balance fields
    const colRow = await queryOne(
      "SELECT outlet_code FROM visits WHERE remarks = 'collection pending' LIMIT 1"
    );
    const intelCollection = await getOutletPreVisitIntelligence(colRow.outlet_code);
    assert.equal(intelCollection.collectionIndicator.hasCollectionRemarkIndicator, true);
    assert.ok(intelCollection.collectionIndicator.collectionPendingRemarkCount >= 1);
    assert.equal("outstandingAmount" in intelCollection.collectionIndicator, false);
    assert.equal("dueAmount" in intelCollection.collectionIndicator, false);

    // 7. Beat plan starts empty, supports manual add/remove, prevents duplicates
    const planDate = "2026-12-17";
    const initialPlan = await getBeatPlan({ bdmCode: "BDM001", planDate });
    assert.deepEqual(initialPlan, []);

    const added = await addOutletToBeatPlan({
      bdmCode: "BDM001",
      outletCode: "OA0003",
      planDate,
    });
    assert.equal(added.outletCode, "OA0003");
    assert.equal(added.status, "planned");

    await assert.rejects(
      () => addOutletToBeatPlan({ bdmCode: "BDM001", outletCode: "OA0003", planDate }),
      (err) => err.code === "DUPLICATE_BEAT_PLAN_ITEM"
    );

    const afterAdd = await getBeatPlan({ bdmCode: "BDM001", planDate });
    assert.equal(afterAdd.length, 1);

    const removed = await removeOutletFromBeatPlan({
      bdmCode: "BDM001",
      outletCode: "OA0003",
      planDate,
    });
    assert.deepEqual(removed, { removed: true });

    const afterRemove = await getBeatPlan({ bdmCode: "BDM001", planDate });
    assert.deepEqual(afterRemove, []);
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
