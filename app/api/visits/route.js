import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "../../../lib/apiHelpers.mjs";
import { createLiveVisit, listVisits } from "../../../lib/visits.mjs";

export async function GET(request) {
  try {
    const sp = new URL(request.url).searchParams;
    const result = await listVisits({
      source: sp.get("source") ?? "all",
      bdmCode: sp.get("bdmCode") ?? "",
      outletCode: sp.get("outletCode") ?? "",
      visitStatus: sp.get("status") ?? sp.get("visitStatus") ?? "",
      anomaly: sp.get("anomaly") ?? "",
      page: sp.get("page") ?? "1",
      limit: sp.get("limit") ?? "25",
    });

    return jsonOk(result.items, 200, { pagination: result.pagination });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    const body = await parseJsonBody(request);
    const created = await createLiveVisit(body);
    return jsonOk(created, 201);
  } catch (err) {
    return handleApiError(err);
  }
}
