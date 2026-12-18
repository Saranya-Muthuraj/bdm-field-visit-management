import { handleApiError, jsonOk } from "../../../../lib/apiHelpers.mjs";
import { removeBeatPlanItemById } from "../../../../lib/beatPlan.mjs";

export async function DELETE(_request, { params }) {
  try {
    const { id } = await params;
    const result = await removeBeatPlanItemById(id);
    return jsonOk(result);
  } catch (err) {
    return handleApiError(err);
  }
}
