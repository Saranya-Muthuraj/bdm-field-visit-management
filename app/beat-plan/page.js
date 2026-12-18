import TodaysBeatPlanClient from "@/components/bdm/TodaysBeatPlanClient";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getBeatPlan, getTodayIsoDate } from "@/lib/beatPlan.mjs";

export const dynamic = "force-dynamic";

export default async function BeatPlanPage() {
  const { activeBdm } = await resolveActiveBdm();
  const planDate = getTodayIsoDate();
  const items = await getBeatPlan({ bdmCode: activeBdm.bdmCode, planDate });

  return (
    <TodaysBeatPlanClient
      key={`${activeBdm.bdmCode}-${planDate}`}
      bdm={activeBdm}
      planDate={planDate}
      initialItems={items}
      note="Beat plan starts empty by default because no official beat plan exists in the CSV files. Only manually added stops are shown."
    />
  );
}
