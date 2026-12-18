import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import {
  getDb,
  queryAll,
  queryOne,
  resetDbCache,
  withWriteTransaction,
} from "../lib/db.mjs";
import {
  normalizeCreditDays,
  normalizeDate,
  normalizePhone,
  normalizeTown,
} from "../lib/normalize.mjs";

test("normalizers handle mixed CSV formats accurately", () => {
  assert.equal(normalizeDate("22/12/2024"), "2024-12-22");
  assert.equal(normalizeDate("2020-11-17"), "2020-11-17");
  assert.equal(normalizeDate("22-Jul-21"), "2021-07-22");
  assert.equal(normalizeDate("05/05/2026"), "2026-05-05");

  assert.equal(normalizeTown("Madras"), "Chennai");
  assert.equal(normalizeTown("CBE"), "Coimbatore");
  assert.equal(normalizeTown("trichy"), "Tiruchirappalli");
  assert.equal(normalizeTown("Mdu"), "Madurai");
  assert.equal(normalizeTown("Tanjore"), "Thanjavur");
  assert.equal(normalizeTown("Nellai"), "Tirunelveli");
  assert.equal(normalizeTown("Tirupur"), "Tiruppur");

  assert.deepEqual(normalizeCreditDays("COD"), { days: 0, label: "COD" });
  assert.deepEqual(normalizeCreditDays("30 days"), {
    days: 30,
    label: "30 days",
  });
  assert.deepEqual(normalizeCreditDays(""), {
    days: null,
    label: "Unspecified",
  });

  assert.equal(normalizePhone("0"), null);
  assert.equal(normalizePhone("+91 88889 93434"), "8888993434");
  assert.equal(normalizePhone("916495562933"), "6495562933");
  assert.equal(normalizePhone("60934-07894"), "6093407894");
});

test("CSV import counts, integrity, anomaly flags, and disk persistence across Node process restart", async () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "bdm-db-test-"));
  const testDbPath = path.join(tempDir, "test-field-visit.db");
  const prevEnv = process.env.BDM_DB_PATH;
  process.env.BDM_DB_PATH = testDbPath;
  resetDbCache();

  try {
    await getDb();
    assert.equal(
      fs.existsSync(testDbPath),
      true,
      "Database file should be persisted to disk"
    );

    const counts = {
      bdms: (await queryOne("SELECT COUNT(*) AS c FROM bdms")).c,
      outlets: (await queryOne("SELECT COUNT(*) AS c FROM outlets")).c,
      billing: (await queryOne("SELECT COUNT(*) AS c FROM billing_monthly")).c,
      visits: (await queryOne("SELECT COUNT(*) AS c FROM visits")).c,
      beatPlan: (await queryOne("SELECT COUNT(*) AS c FROM beat_plan_items")).c,
    };

    assert.equal(counts.bdms, 12);
    assert.equal(counts.outlets, 820);
    assert.equal(counts.billing, 2142);
    assert.equal(counts.visits, 5904);
    assert.equal(counts.beatPlan, 0, "Today's Visit Plan must start empty");

    const billingTotals = await queryOne(
      "SELECT SUM(units) AS total_units, SUM(value) AS total_value FROM billing_monthly"
    );
    assert.equal(billingTotals.total_units, 22961);
    assert.equal(billingTotals.total_value, 2000369000);

    const distinctTowns = await queryAll(
      "SELECT DISTINCT town FROM outlets ORDER BY town"
    );
    assert.equal(distinctTowns.length, 12);

    const missingCoords = await queryOne(
      "SELECT COUNT(*) AS c FROM outlets WHERE latitude IS NULL OR longitude IS NULL"
    );
    assert.equal(missingCoords.c, 108);

    const missingNames = await queryOne(
      "SELECT COUNT(*) AS c FROM outlets WHERE outlet_name IS NULL"
    );
    assert.equal(missingNames.c, 9);

    const crossTerritoryLinks = await queryOne(
      "SELECT COUNT(*) AS c FROM outlet_bdm_links WHERE is_territory_match = 0 AND historical_visit_count > 0"
    );
    assert.equal(crossTerritoryLinks.c, 46);

    const afterHoursCount = await queryOne(
      "SELECT COUNT(*) AS c FROM visits WHERE anomaly_flags LIKE '%after_hours%'"
    );
    assert.equal(afterHoursCount.c, 31);

    // Write via transaction in current process
    await withWriteTransaction((db) => {
      db.run(
        `INSERT INTO beat_plan_items (bdm_code, outlet_code, plan_date, sort_order, status)
         VALUES (?, ?, ?, ?, ?)`,
        ["BDM001", "OA0003", "2026-12-17", 1, "planned"]
      );
    });

    resetDbCache();

    // Verify persistence in a completely separate Node.js process restart
    const childOutput = execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        `
          import { queryOne } from "./lib/db.mjs";
          const outlets = await queryOne("SELECT COUNT(*) AS c FROM outlets");
          const row = await queryOne("SELECT bdm_code, outlet_code, plan_date, status FROM beat_plan_items WHERE outlet_code = 'OA0003'");
          console.log(JSON.stringify({ outlets: outlets.c, row }));
        `,
      ],
      {
        cwd: process.cwd(),
        env: { ...process.env, BDM_DB_PATH: testDbPath },
        encoding: "utf8",
      }
    );

    const parsed = JSON.parse(childOutput.trim());
    assert.equal(parsed.outlets, 820);
    assert.deepEqual(parsed.row, {
      bdm_code: "BDM001",
      outlet_code: "OA0003",
      plan_date: "2026-12-17",
      status: "planned",
    });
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
