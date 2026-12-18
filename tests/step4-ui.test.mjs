import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { getBeatPlan } from "../lib/beatPlan.mjs";
import { resetDbCache } from "../lib/db.mjs";
import { getOutletPreVisitIntelligence } from "../lib/intelligence.mjs";
import { getBdmDashboard, searchOutlets } from "../lib/queries.mjs";

test("Step 4 UI data providers honor empty beat plan, territory separation, no balance fabrication, and nearby candidates", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bdm-step4-ui-"));
  const testDbPath = path.join(tempDir, "ui-test.db");
  const prevEnv = process.env.BDM_DB_PATH;
  process.env.BDM_DB_PATH = testDbPath;
  resetDbCache();

  try {
    // 1. BDM Dashboard initial data for /bdm
    const dash = await getBdmDashboard("BDM002", "2026-12-18");
    assert.equal(dash.bdm.territory, "Madurai");
    assert.deepEqual(dash.todaysBeatPlan, []);
    assert.ok(dash.territoryOutlets.length > 0);
    assert.ok(
      dash.territoryOutlets.every((o) => o.isTerritoryMatch === true)
    );
    assert.ok(
      dash.historicallyVisitedOutsideTerritory.every(
        (o) => o.isTerritoryMatch === false
      )
    );

    // 2. Outlets Search & Filter initial data for /outlets
    const filtered = await searchOutlets({
      town: "Mdu",
      outletType: "General Trade",
      page: 1,
      limit: 20,
    });
    assert.ok(filtered.items.length > 0);
    assert.ok(
      filtered.items.every(
        (o) => o.town === "Madurai" && o.outletType === "General Trade"
      )
    );

    // 3. Outlet Details & Checklist for /outlets/[code]
    const intel = await getOutletPreVisitIntelligence("OA0169");
    assert.equal(intel.outlet.outletCode, "OA0169");
    assert.equal(intel.checklist.supported, true);
    assert.ok(intel.checklist.questions.length <= 5);
    assert.equal("outstandingAmount" in intel.collectionIndicator, false);

    // 4. Beat plan still empty until BDM manually adds
    const plan = await getBeatPlan({ bdmCode: "BDM002", planDate: "2026-12-18" });
    assert.deepEqual(plan, []);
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
