import PendingFollowupsClient from "@/components/bdm/PendingFollowupsClient";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { getBdmDashboard } from "@/lib/queries.mjs";

export const dynamic = "force-dynamic";

export default async function FollowUpsPage() {
  const { activeBdm } = await resolveActiveBdm();
  const dashboard = await getBdmDashboard(activeBdm.bdmCode, getTodayIsoDate());

  return (
    <PendingFollowupsClient
      key={activeBdm.bdmCode}
      bdm={dashboard.bdm}
      followups={dashboard.pendingFollowups}
    />
  );
}
