import { handleApiError, jsonOk } from "../../../../lib/apiHelpers.mjs";
import { getManagementOverview } from "../../../../lib/management.mjs";

export async function GET() {
  try {
    const overview = await getManagementOverview();
    return jsonOk(overview);
  } catch (err) {
    return handleApiError(err);
  }
}
