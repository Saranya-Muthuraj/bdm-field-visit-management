import { handleApiError, jsonOk } from "../../../lib/apiHelpers.mjs";
import { getHealthStatus } from "../../../lib/queries.mjs";

export async function GET() {
  try {
    const health = await getHealthStatus();
    return jsonOk(health);
  } catch (err) {
    return handleApiError(err);
  }
}
