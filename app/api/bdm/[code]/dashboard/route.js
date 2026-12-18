import { handleApiError, jsonOk } from "../../../../../lib/apiHelpers.mjs";
import { getTodayIsoDate } from "../../../../../lib/beatPlan.mjs";
import { getBdmDashboard } from "../../../../../lib/queries.mjs";

export async function GET(request, { params }) {
  try {
    const { code } = await params;
    const date =
      new URL(request.url).searchParams.get("date") ?? getTodayIsoDate();
    const dashboard = await getBdmDashboard(code, date);
    return jsonOk(dashboard);
  } catch (err) {
    return handleApiError(err);
  }
}
