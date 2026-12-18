"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import {
  formatCompactINR,
  formatGpsStatusMeta,
  formatINR,
  getStatusBadgeClass,
} from "@/components/formatters";

const TABS = [
  { id: "bdm", label: "BDM Performance" },
  { id: "coverage", label: "Coverage & Billing" },
  { id: "unproductive", label: "Unproductive Visits" },
  { id: "audit", label: "Audit & Suspicious" },
];

export default function ManagementDashboardClient({ overview }) {
  const [activeTab, setActiveTab] = useState("bdm");
  const [auditFilter, setAuditFilter] = useState("all");

  const {
    dataProvenance,
    summary,
    bdmPerformance,
    outletCoverage,
    billingTrends,
    unproductiveVisits,
    suspiciousAndUnverifiableVisits,
  } = overview;

  const maxMonthlyValue = Math.max(
    1,
    ...billingTrends.monthly.map((m) => Number(m.totalValue) || 0)
  );

  const filteredAuditRows = useMemo(() => {
    const rows = suspiciousAndUnverifiableVisits.sampleRecords;
    if (auditFilter === "all") {
      return rows;
    }
    if (auditFilter === "live") {
      return rows.filter((r) => r.source === "live_checkin");
    }
    return rows.filter((r) => r.anomalyFlags.includes(auditFilter));
  }, [suspiciousAndUnverifiableVisits.sampleRecords, auditFilter]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <div className="text-xs font-semibold uppercase tracking-wider text-[#367BA8]">
              Management Oversight
            </div>
            <h1 className="mt-1 text-2xl font-bold text-[#203449] tracking-tight">
              Management Dashboard
            </h1>
            <p className="mt-1 text-xs sm:text-sm text-[#687D90]">
              Network coverage, billing contraction, BDM execution, and GPS verification audit across {summary.totalOutlets} outlets.
            </p>
          </div>
          <Link
            href="/bdm"
            className="shrink-0 rounded-xl bg-[#19344D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#274C69]"
          >
            Back to BDM View
          </Link>
        </div>

        {/* Top KPI Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3.5">
            <div className="text-[11px] font-medium text-[#687D90]">
              Outlets (Billing vs Zero)
            </div>
            <div className="mt-1 text-xl font-bold text-[#203449] tabular-nums">
              {summary.billingOutlets}{" "}
              <span className="text-xs font-normal text-[#687D90]">
                / {summary.totalOutlets}
              </span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#687D90]">
              {summary.zeroBillingOutlets} zero-billing · {summary.unvisitedOutletsCount} unvisited
            </div>
          </div>

          <div className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3.5">
            <div className="text-[11px] font-medium text-[#687D90]">
              6M Billing (CSV)
            </div>
            <div className="mt-1 text-xl font-bold text-[#367BA8] tabular-nums">
              {formatCompactINR(summary.totalSixMonthValue)}
            </div>
            <div className="mt-0.5 text-[11px] text-[#687D90]">
              {summary.totalSixMonthUnits.toLocaleString("en-IN")} units total
            </div>
          </div>

          <div className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3.5">
            <div className="text-[11px] font-medium text-[#687D90]">
              Historical CSV Visits
            </div>
            <div className="mt-1 text-xl font-bold text-[#203449] tabular-nums">
              {summary.historicalVisitsCount.toLocaleString("en-IN")}
            </div>
            <div className="mt-0.5 text-[11px] text-[#687D90]">
              All unverified (no GPS in CSV)
            </div>
          </div>

          <div className="rounded-xl border border-[#B8D2E5] bg-[#DCEAF5] p-3.5">
            <div className="text-[11px] font-medium text-[#28658F]">
              Live App Visits
            </div>
            <div className="mt-1 text-xl font-bold text-[#203449] tabular-nums">
              {summary.liveVisitsCount}
            </div>
            <div className="mt-0.5 text-[11px] text-[#28658F]">
              {summary.liveCompletedVisitsCount} completed · {summary.liveGpsAssistedConfirmedCount} GPS-assisted
            </div>
          </div>
        </div>

        {/* Provenance Strip */}
        <div className="rounded-xl border border-[#B8D2E5] bg-[#DCEAF5] px-3.5 py-2.5 text-xs text-[#203449] space-y-1">
          <div>
            <strong>Historical CSV:</strong> {dataProvenance.historicalCsvNote}
          </div>
          <div>
            <strong className="text-[#19344D]">Live Visits:</strong>{" "}
            {dataProvenance.liveVisitsNote}
          </div>
        </div>
      </section>

      {/* Section Tabs */}
      <div className="flex flex-wrap gap-1.5 rounded-2xl border border-[#B5C9D9] bg-white p-1.5">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-semibold transition-colors ${
              activeTab === tab.id
                ? "bg-[#367BA8] text-white"
                : "text-[#687D90] hover:bg-[#DCEAF5] hover:text-[#203449]"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: BDM Performance */}
      {activeTab === "bdm" && (
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
              BDM Performance &amp; Live Accountability
            </h2>
            <p className="text-xs text-[#687D90]">
              Historical CSV metrics (May–Jul 2026) kept distinct from newly recorded live visits.
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#B5C9D9]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#EDF2F7] text-[#203449] border-b border-[#B5C9D9]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">BDM</th>
                  <th className="py-2.5 px-3 font-semibold">Territory</th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Territory Outlets
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    CSV Visits
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Unproductive
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Cross-Terr.
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Avg Dur.
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Live Visits
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Live Collected
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C5D5E2] bg-white">
                {bdmPerformance.map((b) => (
                  <tr key={b.bdmCode} className="hover:bg-[#EDF2F7]/60">
                    <td className="py-2.5 px-3 font-medium text-[#203449] whitespace-nowrap">
                      <span className="font-mono text-[#367BA8]">
                        {b.bdmCode}
                      </span>{" "}
                      · {b.name}
                    </td>
                    <td className="py-2.5 px-3 text-[#687D90]">{b.territory}</td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#203449]">
                      {b.territoryOutlets}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#203449]">
                      {b.historicalVisits} ({b.historicalUniqueOutlets} shops)
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#D99A35] font-semibold">
                      {b.historicalUnproductiveVisits}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#687D90]">
                      {b.historicalCrossTerritoryVisits}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#687D90]">
                      {b.historicalAvgDurationMins !== null
                        ? `${b.historicalAvgDurationMins}m`
                        : "—"}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#367BA8] font-semibold">
                      {b.liveVisits} ({b.liveGpsAssistedVisits} GPS)
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#203449]">
                      {b.livePaymentsCollectedSum > 0
                        ? formatINR(b.livePaymentsCollectedSum)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 2: Outlet Coverage & Billing Trends */}
      {activeTab === "coverage" && (
        <div className="space-y-5">
          {/* 6-Month Billing Trend */}
          <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
                  6-Month Network Billing Trends (CSV)
                </h2>
                <p className="text-xs text-[#687D90]">
                  Active billing outlets contracted from{" "}
                  {billingTrends.monthly[0]?.activeBillingOutlets ?? 0} in{" "}
                  {billingTrends.monthly[0]?.month ?? "Feb"} to{" "}
                  {billingTrends.monthly[billingTrends.monthly.length - 1]
                    ?.activeBillingOutlets ?? 0}{" "}
                  in{" "}
                  {billingTrends.monthly[billingTrends.monthly.length - 1]
                    ?.month ?? "Jul"}
                  .
                </p>
              </div>
              <div className="text-xs text-[#9E6B18] bg-[#FFF3DC] border border-[#F0D59E] rounded-xl px-3 py-1.5">
                Feb–Apr active: {billingTrends.contraction.earlyActiveOutletsFebToApr}{" "}
                · Stopped Jun–Jul:{" "}
                <strong>{billingTrends.contraction.stoppedInJunJulCount}</strong> ·
                Declined &gt;50%:{" "}
                <strong>{billingTrends.contraction.declinedOver50PctCount}</strong>
              </div>
            </div>

            <div className="space-y-2.5">
              {billingTrends.monthly.map((m) => {
                const pct = Math.max(
                  4,
                  Math.round((m.totalValue / maxMonthlyValue) * 100)
                );
                return (
                  <div key={m.month} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-mono font-medium text-[#203449]">
                        {m.month}
                      </span>
                      <span className="text-[#687D90] tabular-nums">
                        <strong className="text-[#203449]">
                          {formatCompactINR(m.totalValue)}
                        </strong>{" "}
                        · {m.totalUnits.toLocaleString("en-IN")} units ·{" "}
                        <span className="text-[#367BA8] font-medium">
                          {m.activeBillingOutlets} active outlets
                        </span>
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-[#EDF2F7] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#367BA8]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* High-Value Under-Visited */}
            <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
              <div>
                <h2 className="text-base font-semibold text-[#203449]">
                  High-Value Under-Visited Outlets (Jul 2026 ≥ ₹20L, ≤ 3 Visits)
                </h2>
                <p className="text-xs text-[#687D90]">
                  Top-billing shops receiving minimal counter coverage.
                </p>
              </div>
              <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
                {outletCoverage.highValueUnderVisitedOutlets.map((o) => (
                  <li
                    key={o.outletCode}
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs hover:bg-[#EDF2F7]/50"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/outlets/${o.outletCode}`}
                        className="font-semibold text-[#203449] hover:text-[#367BA8] hover:underline block truncate"
                      >
                        {o.outletName} ({o.outletCode})
                      </Link>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[#687D90]">{o.town}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                            o.status
                          )}`}
                        >
                          {o.status}
                        </span>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="font-semibold text-[#367BA8]">
                        {formatCompactINR(o.julyValue)}
                      </div>
                      <div className="text-[#687D90]">
                        {o.totalVisits} visits
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>

            {/* Unvisited + Top Visited Zero-Billing */}
            <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#203449]">
                  Unvisited &amp; Zero-Billing Visit Effort
                </h2>
                <p className="text-xs text-[#687D90]">
                  {outletCoverage.zeroBillingOutletsCount} zero-billing outlets received{" "}
                  <strong className="text-[#D45D5D]">
                    {outletCoverage.visitsToZeroBillingOutlets.toLocaleString("en-IN")}
                  </strong>{" "}
                  visits.
                </p>
              </div>

              {outletCoverage.unvisitedOutlets.length > 0 && (
                <div className="rounded-xl border border-[#F0D59E] bg-[#FFF3DC] p-3 text-xs space-y-1">
                  <div className="font-semibold text-[#9E6B18]">
                    Unvisited Outlets ({outletCoverage.unvisitedOutlets.length})
                  </div>
                  {outletCoverage.unvisitedOutlets.map((o) => (
                    <div
                      key={o.outletCode}
                      className="flex flex-wrap items-center gap-1.5 text-[#203449]"
                    >
                      <Link
                        href={`/outlets/${o.outletCode}`}
                        className="underline font-medium text-[#367BA8]"
                      >
                        {o.outletName} ({o.outletCode})
                      </Link>
                      <span>— {o.town} · {o.outletType}</span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${getStatusBadgeClass(
                          o.status
                        )}`}
                      >
                        {o.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}

              <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white max-h-64 overflow-y-auto">
                {outletCoverage.topVisitedZeroBillingOutlets.map((o) => (
                  <li
                    key={o.outletCode}
                    className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs hover:bg-[#EDF2F7]/50"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/outlets/${o.outletCode}`}
                        className="font-semibold text-[#203449] hover:text-[#367BA8] hover:underline block truncate"
                      >
                        {o.outletName} ({o.outletCode})
                      </Link>
                      <span className="text-[#687D90]">
                        {o.town} · {o.outletType}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] ${getStatusBadgeClass(
                          o.status
                        )}`}
                      >
                        {o.status}
                      </span>
                      <span className="font-semibold text-[#9E6B18]">
                        {o.totalVisits} visits
                      </span>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </div>
      )}

      {/* Tab 3: Unproductive Visits */}
      {activeTab === "unproductive" && (
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
              Visit Remarks &amp; Unproductive Call Breakdown
            </h2>
            <p className="text-xs text-[#687D90]">
              Shows remark frequency across historical CSV logs and live check-ins, plus visits spent on zero-billing outlets ({unproductiveVisits.visitsToZeroBillingOutlets.toLocaleString("en-IN")}).
            </p>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[#B5C9D9]">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-[#EDF2F7] text-[#203449] border-b border-[#B5C9D9]">
                <tr>
                  <th className="py-2.5 px-3 font-semibold">Remark</th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Historical CSV
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Live Check-ins
                  </th>
                  <th className="py-2.5 px-3 font-semibold text-right">
                    Total
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#C5D5E2] bg-white">
                {unproductiveVisits.remarkBreakdown.map((r) => (
                  <tr key={r.remark} className="hover:bg-[#EDF2F7]/60">
                    <td className="py-2.5 px-3 font-medium text-[#203449]">
                      {r.remark}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#687D90]">
                      {r.historicalCount.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-[#367BA8] font-medium">
                      {r.liveCount}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-[#203449]">
                      {r.totalCount.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Tab 4: Suspicious & Unverifiable Visits */}
      {activeTab === "audit" && (
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
                Suspicious &amp; Unverifiable Visit Audit
              </h2>
              <p className="text-xs text-[#687D90]">
                Flags historical CSV records lacking GPS or showing timing/remark anomalies, plus live check-ins with GPS caveats.
              </p>
            </div>

            <select
              value={auditFilter}
              onChange={(e) => setAuditFilter(e.target.value)}
              aria-label="Filter audit records"
              className="rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-xs font-medium text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              <option value="all">All Flagged Samples</option>
              <option value="live">Live GPS Caveats Only</option>
              <option value="after_hours">After-Hours (01–03h / 23h)</option>
              <option value="closed_with_duration">
                Closed / Unavailable with Duration
              </option>
              <option value="cross_territory">Cross-Territory Visits</option>
            </select>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 text-xs">
            {[
              {
                label: "Unverified CSV GPS",
                val: suspiciousAndUnverifiableVisits.counts.unverifiedHistoricalGps,
              },
              {
                label: "After-Hours",
                val: suspiciousAndUnverifiableVisits.counts.afterHours,
              },
              {
                label: "Closed + Duration",
                val: suspiciousAndUnverifiableVisits.counts.closedWithDuration,
              },
              {
                label: "Missing Duration",
                val: suspiciousAndUnverifiableVisits.counts.missingDuration,
              },
              {
                label: "Cross-Territory",
                val: suspiciousAndUnverifiableVisits.counts.crossTerritory,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3"
              >
                <div className="text-[#687D90]">{stat.label}</div>
                <div className="mt-1 text-lg font-bold text-[#203449] tabular-nums">
                  {stat.val.toLocaleString("en-IN")}
                </div>
              </div>
            ))}
          </div>

          <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
            {filteredAuditRows.length === 0 ? (
              <li className="p-6 text-center text-xs text-[#687D90]">
                No flagged records match this filter.
              </li>
            ) : (
              filteredAuditRows.map((v) => {
                const gpsMeta = formatGpsStatusMeta(v.gpsVerificationStatus);
                return (
                  <li
                    key={v.visitId}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs hover:bg-[#EDF2F7]/50"
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          href={`/visit/${encodeURIComponent(v.visitId)}`}
                          className="font-mono font-semibold text-[#367BA8] hover:underline"
                        >
                          {v.visitId}
                        </Link>
                        <Link
                          href={`/outlets/${encodeURIComponent(v.outletCode)}`}
                          className="font-semibold text-[#203449] hover:underline"
                        >
                          {v.outletName} ({v.outletCode})
                        </Link>
                        <span className="text-[#687D90]">
                          · {v.bdmName} ({v.bdmCode}) · {v.town}
                        </span>
                      </div>
                      <div className="text-[#687D90]">
                        {v.visitDate}
                        {v.checkInTime ? ` ${v.checkInTime}` : ""} ·{" "}
                        {v.durationMins !== null
                          ? `${v.durationMins} mins`
                          : "Duration missing"}
                        {v.remarks ? ` · Remark: "${v.remarks}"` : ""}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 text-[10px] ${gpsMeta.tone}`}
                        >
                          {gpsMeta.label}
                        </span>
                        {v.anomalyFlags.map((flag) => (
                          <span
                            key={flag}
                            className="rounded bg-[#FFF3DC] border border-[#F0D59E] px-1.5 py-0.5 text-[10px] font-mono text-[#9E6B18]"
                          >
                            {flag}
                          </span>
                        ))}
                      </div>
                    </div>
                  </li>
                );
              })
            )}
          </ul>
        </section>
      )}
    </div>
  );
}
