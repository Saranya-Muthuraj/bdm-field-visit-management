import Link from "next/link";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { getBdmDashboard } from "@/lib/queries.mjs";

export const dynamic = "force-dynamic";

export default async function BdmDashboardPage() {
  const { activeBdm } = await resolveActiveBdm();
  const planDate = getTodayIsoDate();
  const dashboard = await getBdmDashboard(activeBdm.bdmCode, planDate);

  const {
    bdm,
    latestDatasetMonth,
    summary,
    todaysBeatPlan,
    pendingFollowups,
    priorityOutlets,
  } = dashboard;

  const liveInProgressCount = pendingFollowups.filter(
    (item) => item.visitStatus === "in_progress"
  ).length;

  const summaryCards = [
    {
      title: "Territory Outlets",
      value: summary.territoryOutletsCount,
      detail: `${summary.territoryBilledLatestMonthCount} billed in ${latestDatasetMonth} · ${summary.historicallyVisitedOutsideTerritoryCount} cross-territory CSV`,
      href: "/outlets?scope=territory",
      linkLabel: "Browse Territory Outlets",
    },
    {
      title: "Today's Planned Visits",
      value: todaysBeatPlan.length,
      detail:
        todaysBeatPlan.length === 0
          ? `Empty by default (${planDate}) — add stops manually`
          : `Manually planned stops for ${planDate}`,
      href: "/beat-plan",
      linkLabel: "Manage Today's Plan",
    },
    {
      title: "Pending Follow-ups",
      value: pendingFollowups.length,
      detail:
        liveInProgressCount > 0
          ? `${liveInProgressCount} live in-progress · ${pendingFollowups.length - liveInProgressCount} remark-flagged`
          : "Remark-flagged visits needing follow-up",
      href: "/follow-ups",
      linkLabel: "View Pending Follow-ups",
    },
    {
      title: "Priority Outlets",
      value: summary.priorityOutletsCount,
      detail:
        priorityOutlets[0]?.priorityReasons[0] ||
        "Billing drops, low coverage, or collection remarks",
      href: "/priority-outlets",
      linkLabel: "Review Priority Outlets",
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-mono font-semibold rounded-md bg-[#DCEAF5] border border-[#B8D2E5] text-[#28658F] px-2 py-0.5">
              {bdm.bdmCode}
            </span>
            <span className="text-[#367BA8] font-medium">
              {bdm.territory} Territory
            </span>
            <span className="text-[#687D90]">
              · CSV baseline {latestDatasetMonth}
            </span>
          </div>
          <h1 className="mt-2 text-2xl font-bold text-[#203449] tracking-tight">
            {bdm.name} — Field Overview
          </h1>
          <p className="mt-1 text-sm text-[#687D90]">
            Use the sidebar or cards below to open Today&apos;s Visit Plan, Pending Follow-ups, Priority Outlets, or start a live check-in.
          </p>
        </div>

        <Link
          href="/visit/new"
          className="shrink-0 inline-flex items-center justify-center rounded-xl bg-[#367BA8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#28658F] transition-colors"
        >
          Start Visit
        </Link>
      </section>

      {/* Four Core Summary Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {summaryCards.map((card) => (
          <div
            key={card.title}
            className="rounded-2xl border border-[#B5C9D9] hover:border-[#7FA6C3] transition-colors bg-white p-5 flex flex-col justify-between gap-4"
          >
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-[#687D90]">
                {card.title}
              </div>
              <div className="mt-2 text-3xl font-bold text-[#203449] tabular-nums">
                {card.value}
              </div>
              <p className="mt-1.5 text-xs sm:text-sm text-[#687D90]">
                {card.detail}
              </p>
            </div>

            <div className="pt-3 border-t border-[#B5C9D9]">
              <Link
                href={card.href}
                className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-[#367BA8] hover:text-[#28658F] transition-colors"
              >
                {card.linkLabel} →
              </Link>
            </div>
          </div>
        ))}
      </section>

      {/* Quick Workspace Links */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-[#DCEAF5] p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-[#203449]">
            Data &amp; Workflow Notes
          </h2>
          <p className="text-xs text-[#203449]/80 mt-0.5">
            Today&apos;s Visit Plan starts empty because no official beat plan exists in the CSV files. Cross-territory historical visits are separated from confirmed territory outlets.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          <Link
            href="/outlets"
            className="rounded-xl border border-[#B5C9D9] bg-white px-3.5 py-2 text-xs font-semibold text-[#203449] hover:border-[#7FA6C3]"
          >
            All Outlets
          </Link>
          <Link
            href="/management"
            className="rounded-xl bg-[#19344D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#274C69]"
          >
            Management Dashboard
          </Link>
        </div>
      </section>
    </div>
  );
}
