import {
  handleApiError,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "../../../lib/apiHelpers.mjs";
import {
  addOutletToBeatPlan,
  getBeatPlan,
  getTodayIsoDate,
} from "../../../lib/beatPlan.mjs";
import { queryOne } from "../../../lib/db.mjs";

export async function GET(request) {
  try {
    const sp = new URL(request.url).searchParams;
    const bdmCode = (sp.get("bdmCode") ?? "").trim();
    const planDate = (
      sp.get("planDate") ??
      sp.get("date") ??
      getTodayIsoDate()
    ).trim();

    if (!bdmCode) {
      return jsonError(
        "bdmCode query parameter is required.",
        "INVALID_INPUT",
        400
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
      return jsonError("planDate must be YYYY-MM-DD.", "INVALID_INPUT", 400);
    }

    const bdm = await queryOne(`SELECT bdm_code FROM bdms WHERE bdm_code = ?`, [
      bdmCode,
    ]);
    if (!bdm) {
      return jsonError(`Unknown BDM code: ${bdmCode}`, "NOT_FOUND", 404);
    }

    const items = await getBeatPlan({ bdmCode, planDate });
    return jsonOk({
      bdmCode,
      planDate,
      items,
      note: "Beat plan starts empty by default; only manually added outlets are shown.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    const body = await parseJsonBody(request);
    const bdmCode = String(body.bdmCode ?? "").trim();
    const outletCode = String(body.outletCode ?? "").trim();
    const planDate = body.planDate
      ? String(body.planDate).trim()
      : getTodayIsoDate();

    if (!bdmCode || !outletCode) {
      return jsonError(
        "bdmCode and outletCode are required.",
        "INVALID_INPUT",
        400
      );
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(planDate)) {
      return jsonError("planDate must be YYYY-MM-DD.", "INVALID_INPUT", 400);
    }

    const created = await addOutletToBeatPlan({
      bdmCode,
      outletCode,
      planDate,
    });
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
