import Link from "next/link";
import { notFound } from "next/navigation";
import {
  formatCompactINR,
  formatGpsStatusMeta,
  formatINR,
  getStatusBadgeClass,
} from "@/components/formatters";
import OutletActionsBar from "@/components/outlets/OutletActionsBar";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getBeatPlan, getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { getOutletPreVisitIntelligence } from "@/lib/intelligence.mjs";

export const dynamic = "force-dynamic";

export default async function OutletDetailPage({ params }) {
  const { code } = await params;
  const intel = await getOutletPreVisitIntelligence(code);
  if (!intel) {
    notFound();
  }

  const { activeBdm } = await resolveActiveBdm();
  const activeBdmCode = activeBdm.bdmCode;
  const planDate = getTodayIsoDate();
  const beatPlan = await getBeatPlan({ bdmCode: activeBdmCode, planDate });
  const initiallyPlanned = beatPlan.some(
    (item) => item.outletCode === intel.outlet.outletCode
  );

  const {
    outlet,
    bdmRelationships,
    checklist,
    billing,
    historicalVisits,
    liveVisits,
    collectionIndicator,
    recommendations,
    provenanceNote,
  } = intel;

  const maxBillingVal = Math.max(
    1,
    ...billing.history.map((m) => Number(m.value) || 0)
  );

  return (
    <div className="space-y-5">
      <div>
        <Link
          href="/outlets"
          className="text-xs font-medium text-[#367BA8] hover:text-[#28658F]"
        >
          ← Back to All Outlets
        </Link>
      </div>

      {/* Outlet Profile */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold rounded-md bg-[#19344D] text-white px-2 py-0.5">
                {outlet.outletCode}
              </span>
              <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-2.5 py-0.5 font-medium text-[#28658F]">
                {outlet.outletType}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-medium ${getStatusBadgeClass(
                  outlet.status
                )}`}
              >
                {outlet.status}
              </span>
              {outlet.isNameMissing && (
                <span className="rounded-md bg-[#FFF3DC] border border-[#F0D59E] px-2 py-0.5 font-medium text-[#9E6B18]">
                  Name missing in CSV
                </span>
              )}
            </div>

            <h1 className="mt-2 text-2xl font-bold text-[#203449] tracking-tight">
              {outlet.displayName}
            </h1>
            <p className="mt-0.5 text-xs sm:text-sm text-[#687D90]">
              {outlet.town} · Owner: {outlet.ownerName} · Onboarded:{" "}
              {outlet.onboardedDate}
            </p>
          </div>

          <OutletActionsBar
            outletCode={outlet.outletCode}
            activeBdmCode={activeBdmCode}
            planDate={planDate}
            initiallyPlanned={initiallyPlanned}
          />
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-3 border-t border-[#B5C9D9] text-xs">
          <div>
            <dt className="text-[#687D90]">Phone</dt>
            <dd className="mt-0.5 font-semibold text-[#203449]">
              {outlet.phone || "Not recorded"}
            </dd>
          </div>
          <div>
            <dt className="text-[#687D90]">Credit Terms</dt>
            <dd className="mt-0.5 font-semibold text-[#203449]">
              {outlet.creditLabel}
            </dd>
          </div>
          <div>
            <dt className="text-[#687D90]">Master Coordinates</dt>
            <dd className="mt-0.5 font-semibold text-[#203449] font-mono">
              {outlet.hasGps
                ? `${outlet.latitude.toFixed(4)}, ${outlet.longitude.toFixed(4)}`
                : "Missing in CSV"}
            </dd>
          </div>
          <div>
            <dt className="text-[#687D90]">6M Billing (CSV)</dt>
            <dd className="mt-0.5 font-semibold text-[#367BA8] tabular-nums">
              {formatCompactINR(billing.totalSixMonthValue)}
            </dd>
          </div>
        </dl>

        {(outlet.sharedPhoneFlag || outlet.hasCloseNeighbor) && (
          <div className="rounded-xl bg-[#DCEAF5] border border-[#B8D2E5] px-3.5 py-2.5 text-xs text-[#203449]">
            <strong>Counter Disambiguation Notice:</strong>{" "}
            {outlet.possibleBranchNote
              ? `${outlet.possibleBranchNote}. `
              : ""}
            {outlet.hasCloseNeighbor
              ? "Another outlet record sits within 100m of these coordinates. Confirm shop signage carefully at check-in."
              : ""}
          </div>
        )}
      </section>

      {/* Recommendations & Collection Indicator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-7 rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
            Pre-Visit Talking Points
          </h2>
          <ul className="space-y-2">
            {recommendations.map((rec, index) => (
              <li
                key={`${rec.reason}-${index}`}
                className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${
                  rec.priority === "high"
                    ? "bg-[#FFF3DC] border-[#F0D59E] text-[#7D5310]"
                    : "bg-[#EDF2F7] border-[#B5C9D9] text-[#203449]"
                }`}
              >
                <div className="font-semibold">{rec.reason}</div>
                <div
                  className={`mt-0.5 ${
                    rec.priority === "high" ? "text-[#7D5310]/90" : "text-[#687D90]"
                  }`}
                >
                  {rec.recommendation}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="lg:col-span-5 rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3.5">
          <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
            Collection Indicator &amp; Territory Links
          </h2>
          <div
            className={`rounded-xl border px-3.5 py-2.5 text-xs sm:text-sm ${
              collectionIndicator.hasCollectionRemarkIndicator
                ? "bg-[#FCE9E9] border-[#F1C1C1] text-[#B93E3E]"
                : "bg-[#DCEAF5] border-[#B8D2E5] text-[#28658F]"
            }`}
          >
            <div className="font-semibold">
              {collectionIndicator.hasCollectionRemarkIndicator
                ? `'collection pending' remark logged ${collectionIndicator.collectionPendingRemarkCount} time(s)`
                : "No 'collection pending' remark in historical visits"}
            </div>
            <div className="mt-1 text-xs">
              Credit terms: <strong>{collectionIndicator.creditLabel}</strong>
              {collectionIndicator.latestCollectionRemarkDate
                ? ` · Last remark: ${collectionIndicator.latestCollectionRemarkDate}`
                : ""}
            </div>
          </div>

          <p className="text-xs text-[#203449] leading-relaxed bg-[#DCEAF5] border border-[#B8D2E5] rounded-xl px-3 py-2.5">
            <strong>Data boundary:</strong> {collectionIndicator.disclaimer}
          </p>

          <div>
            <h3 className="text-[11px] font-semibold uppercase tracking-wide text-[#687D90] mb-2">
              BDM Relationships
            </h3>
            {bdmRelationships.length === 0 ? (
              <p className="text-xs text-[#687D90]">
                No territory match or historical visits recorded.
              </p>
            ) : (
              <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-[#EDF2F7]/60 text-xs">
                {bdmRelationships.map((rel) => (
                  <li
                    key={rel.bdmCode}
                    className="px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-semibold text-[#203449]">
                        {rel.bdmCode} · {rel.bdmName}
                      </span>
                      <span className="block text-[#687D90]">
                        {rel.relationshipType}
                      </span>
                    </div>
                    <span className="font-medium text-[#367BA8] shrink-0">
                      {rel.historicalVisitCount} CSV
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>

      {/* 6-Month Billing History */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
              6-Month Billing History (CSV)
            </h2>
            <p className="text-xs text-[#687D90] mt-0.5">
              {billing.comparison.summary} · Trend:{" "}
              <strong className="text-[#367BA8]">
                {billing.trendIndicator}
              </strong>
            </p>
          </div>
          {billing.latestAvailable && (
            <div className="text-xs text-right">
              <span className="text-[#687D90] block">
                Latest ({billing.latestAvailable.month})
              </span>
              <span className="font-bold text-[#203449] text-sm tabular-nums">
                {formatINR(billing.latestAvailable.value)} (
                {billing.latestAvailable.units} units)
              </span>
            </div>
          )}
        </div>

        {!billing.hasBillingData ? (
          <div className="rounded-xl bg-[#EDF2F7] border border-[#B5C9D9] p-4 text-xs sm:text-sm text-[#687D90]">
            Insufficient data — no billing rows exist in{" "}
            <code>billing-monthly.csv</code> (Feb–Jul 2026).
          </div>
        ) : (
          <div className="space-y-2.5">
            {billing.history.map((row) => {
              const pct = Math.max(
                row.value > 0 ? 4 : 0,
                Math.round((row.value / maxBillingVal) * 100)
              );
              return (
                <div key={row.month} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-medium text-[#687D90]">
                      {row.month}
                    </span>
                    <span className="text-[#687D90] tabular-nums">
                      <strong className="text-[#203449]">
                        {formatINR(row.value)}
                      </strong>{" "}
                      · {row.units} units
                      {row.asp ? ` (ASP ${formatCompactINR(row.asp)})` : ""}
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
        )}
      </section>

      {/* Proposed Type-Specific Conversation Checklist */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
              Counter Checklist — {outlet.outletType}
            </h2>
            <p className="text-xs text-[#687D90] mt-0.5">
              {checklist.disclaimer}
            </p>
          </div>
          <span className="rounded-full bg-[#FFF3DC] border border-[#F0D59E] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E6B18]">
            Proposed Workflow (Max 5)
          </span>
        </div>

        {!checklist.supported ? (
          <div className="rounded-xl bg-[#FFF3DC] border border-[#F0D59E] p-3 text-xs text-[#9E6B18]">
            {checklist.message}
          </div>
        ) : (
          <ol className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-[#EDF2F7]/50 overflow-hidden">
            {checklist.questions.map((q, idx) => (
              <li key={q.key} className="px-3.5 py-2.5 text-xs sm:text-sm">
                <div className="font-semibold text-[#203449]">
                  {idx + 1}. {q.topic}:{" "}
                  <span className="font-normal text-[#687D90]">
                    {q.question}
                  </span>
                </div>
                <div className="mt-1 text-[11px] text-[#367BA8]">
                  Options: {q.options.join(" · ")}
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Separated Visit Histories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#203449]">
              {liveVisits.sourceLabel}
            </h2>
            <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-2.5 py-0.5 text-xs font-semibold text-[#28658F]">
              {liveVisits.totalCount}
            </span>
          </div>

          {liveVisits.recentVisits.length === 0 ? (
            <p className="text-xs sm:text-sm text-[#687D90]">
              No live visits recorded in this app yet for {outlet.outletCode}.
            </p>
          ) : (
            <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
              {liveVisits.recentVisits.map((v) => {
                const gpsMeta = formatGpsStatusMeta(v.gpsVerificationStatus);
                return (
                  <li key={v.visitId} className="p-3 text-xs space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Link
                        href={`/visit/${encodeURIComponent(v.visitId)}`}
                        className="font-semibold text-[#203449] hover:text-[#367BA8] hover:underline"
                      >
                        {v.visitDate} · {v.bdmName} ({v.purpose})
                      </Link>
                      <span className="rounded-md bg-[#DCEAF5] px-2 py-0.5 font-medium text-[#28658F] capitalize">
                        {v.visitStatus.replace("_", " ")}
                      </span>
                    </div>
                    <div
                      className={`inline-block rounded-md border px-2 py-0.5 text-[11px] ${gpsMeta.tone}`}
                    >
                      {gpsMeta.label}
                    </div>
                    {v.paymentCollected !== null && (
                      <div className="text-[#203449]">
                        Collected during visit:{" "}
                        <strong>{formatINR(v.paymentCollected)}</strong>
                      </div>
                    )}
                    {v.notes && <div className="text-[#687D90]">{v.notes}</div>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-[#203449]">
              {historicalVisits.sourceLabel}
            </h2>
            <span className="rounded-full bg-[#EDF2F7] border border-[#B5C9D9] px-2.5 py-0.5 text-xs font-semibold text-[#687D90]">
              {historicalVisits.totalCount}
            </span>
          </div>

          {historicalVisits.recentVisits.length === 0 ? (
            <p className="text-xs sm:text-sm text-[#687D90]">
              No historical visits recorded in visit-log.csv for this outlet.
            </p>
          ) : (
            <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
              {historicalVisits.recentVisits.map((v) => (
                <li key={v.visitId} className="p-3 text-xs space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[#203449]">
                      {v.visitDate}
                      {v.checkInTime ? ` ${v.checkInTime}` : ""} · {v.bdmName}
                    </span>
                    <span className="text-[#687D90]">
                      {v.durationMins !== null
                        ? `${v.durationMins} mins`
                        : "Duration missing"}
                    </span>
                  </div>
                  <div className="text-[#687D90]">
                    {v.purpose}
                    {v.remarks ? ` · "${v.remarks}"` : ""}
                  </div>
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {v.anomalyFlags.map((flag) => (
                      <span
                        key={flag}
                        className="rounded bg-[#EDF2F7] border border-[#B5C9D9] px-1.5 py-0.5 text-[10px] font-mono text-[#687D90]"
                      >
                        {flag}
                      </span>
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="text-xs text-[#687D90]">{provenanceNote}</p>
    </div>
  );
}
