import PriorityOutletsClient from "@/components/bdm/PriorityOutletsClient";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { getBdmDashboard } from "@/lib/queries.mjs";

export const dynamic = "force-dynamic";

export default async function PriorityOutletsPage() {
  const { activeBdm } = await resolveActiveBdm();
  const planDate = getTodayIsoDate();
  const dashboard = await getBdmDashboard(activeBdm.bdmCode, planDate);

  return (
    <PriorityOutletsClient
      key={activeBdm.bdmCode}
      bdm={dashboard.bdm}
      planDate={planDate}
      priorityOutlets={dashboard.priorityOutlets}
      initialPlannedCodes={dashboard.todaysBeatPlan.map((i) => i.outletCode)}
    />
  );
}
