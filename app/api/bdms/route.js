import { handleApiError, jsonOk } from "../../../lib/apiHelpers.mjs";
import { listBdms } from "../../../lib/queries.mjs";

export async function GET() {
  try {
    const bdms = await listBdms();
    return jsonOk(bdms);
  } catch (err) {
    return handleApiError(err);
  }
}
