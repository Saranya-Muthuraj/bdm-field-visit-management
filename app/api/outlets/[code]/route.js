import { handleApiError, jsonError, jsonOk } from "../../../../lib/apiHelpers.mjs";
import { getOutletPreVisitIntelligence } from "../../../../lib/intelligence.mjs";

export async function GET(_request, { params }) {
  try {
    const { code } = await params;
    const intel = await getOutletPreVisitIntelligence(code);
    if (!intel) {
      return jsonError(`Outlet not found: ${code}`, "NOT_FOUND", 404);
    }
    return jsonOk(intel);
  } catch (err) {
    return handleApiError(err);
  }
}
