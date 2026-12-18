import {
  handleApiError,
  jsonOk,
  parseJsonBody,
} from "../../../../lib/apiHelpers.mjs";
import { getVisitById, updateLiveVisit } from "../../../../lib/visits.mjs";

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const visit = await getVisitById(id);
    return jsonOk(visit);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const body = await parseJsonBody(request);
    const updated = await updateLiveVisit(id, body);
    return jsonOk(updated);
  } catch (err) {
    return handleApiError(err);
  }
}
