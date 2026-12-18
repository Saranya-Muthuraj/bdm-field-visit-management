import { handleApiError, jsonOk } from "../../../lib/apiHelpers.mjs";
import { searchOutlets } from "../../../lib/queries.mjs";

export async function GET(request) {
  try {
    const sp = new URL(request.url).searchParams;
    const result = await searchOutlets({
      search: sp.get("q") ?? sp.get("search") ?? "",
      town: sp.get("town") ?? "",
      outletType: sp.get("type") ?? sp.get("outletType") ?? "",
      status: sp.get("status") ?? "",
      bdmCode: sp.get("bdmCode") ?? "",
      scope: sp.get("scope") ?? "all",
      page: sp.get("page") ?? "1",
      limit: sp.get("limit") ?? sp.get("pageSize") ?? "25",
    });

    return jsonOk(result.items, 200, { pagination: result.pagination });
  } catch (err) {
    return handleApiError(err);
  }
}
