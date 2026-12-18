import OutletsExplorerClient from "@/components/outlets/OutletsExplorerClient";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getBeatPlan, getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { searchOutlets } from "@/lib/queries.mjs";

export const dynamic = "force-dynamic";

export default async function OutletsPage({ searchParams }) {
  const sp = await searchParams;
  const { activeBdm } = await resolveActiveBdm();
  const activeBdmCode = activeBdm.bdmCode;

  const initialFilters = {
    search: typeof sp.q === "string" ? sp.q : "",
    town: typeof sp.town === "string" ? sp.town : "",
    outletType: typeof sp.type === "string" ? sp.type : "",
    status: typeof sp.status === "string" ? sp.status : "",
    scope: typeof sp.scope === "string" ? sp.scope : "all",
    page: typeof sp.page === "string" ? Number.parseInt(sp.page, 10) || 1 : 1,
  };

  const planDate = getTodayIsoDate();
  const [initialResult, beatPlan] = await Promise.all([
    searchOutlets({
      search: initialFilters.search,
      town: initialFilters.town,
      outletType: initialFilters.outletType,
      status: initialFilters.status,
      bdmCode: initialFilters.scope === "all" ? "" : activeBdmCode,
      scope: initialFilters.scope,
      page: initialFilters.page,
      limit: 20,
    }),
    getBeatPlan({ bdmCode: activeBdmCode, planDate }),
  ]);

  return (
    <OutletsExplorerClient
      key={`${activeBdmCode}-${initialFilters.scope}`}
      activeBdmCode={activeBdmCode}
      planDate={planDate}
      initialFilters={initialFilters}
      initialResult={initialResult}
      initialPlannedCodes={beatPlan.map((item) => item.outletCode)}
    />
  );
}
