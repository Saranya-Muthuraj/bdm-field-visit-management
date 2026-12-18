import ManagementDashboardClient from "@/components/management/ManagementDashboardClient";
import { getManagementOverview } from "@/lib/management.mjs";

export const dynamic = "force-dynamic";

export default async function ManagementDashboardPage() {
  const overview = await getManagementOverview();
  return <ManagementDashboardClient overview={overview} />;
}
