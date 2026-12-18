"use client";

import Link from "next/link";
import { useState } from "react";
import { formatGpsStatusMeta, formatINR } from "@/components/formatters";
import LiveVisitExecutionForm from "@/components/visit/LiveVisitExecutionForm";

export default function VisitDetailClient({ initialVisit }) {
  const [visit, setVisit] = useState(initialVisit);
  const gpsMeta = formatGpsStatusMeta(visit.gpsVerificationStatus);

  if (visit.source === "live_checkin" && visit.visitStatus === "in_progress") {
    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <Link
            href="/follow-ups"
            className="text-xs font-medium text-[#367BA8] hover:text-[#28658F]"
          >
            ← Back to Pending Follow-ups
          </Link>
          <span className="rounded-full bg-[#FFF3DC] border border-[#F0D59E] px-2.5 py-0.5 text-xs font-semibold text-[#9E6B18]">
            Live Visit In-Progress
          </span>
        </div>

        <LiveVisitExecutionForm
          visit={visit}
          onCompleted={(completed) => setVisit(completed)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href={`/outlets/${encodeURIComponent(visit.outletCode)}`}
          className="text-xs font-medium text-[#367BA8] hover:text-[#28658F]"
        >
          ← Back to {visit.outletName}
        </Link>
        <Link
          href="/bdm"
          className="text-xs font-medium text-[#367BA8] hover:text-[#28658F]"
        >
          Dashboard
        </Link>
      </div>

      {/* Visit Receipt Header */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-mono font-semibold bg-[#19344D] text-white rounded px-2 py-0.5">
                {visit.visitId}
              </span>
              <span className="rounded-full bg-[#EDF2F7] border border-[#B5C9D9] px-2.5 py-0.5 font-medium text-[#687D90]">
                {visit.sourceLabel}
              </span>
              <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-2.5 py-0.5 font-semibold text-[#28658F] capitalize">
                {visit.visitStatus.replace("_", " ")}
              </span>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-[#203449] tracking-tight">
              {visit.outletName} ({visit.outletCode})
            </h1>
            <p className="text-xs sm:text-sm text-[#687D90] mt-0.5">
              {visit.town} · {visit.outletType} · BDM: {visit.bdmName} (
              {visit.bdmCode})
            </p>
          </div>

          <Link
            href={`/visit/new?outletCode=${encodeURIComponent(visit.outletCode)}`}
            className="rounded-xl bg-[#367BA8] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#28658F]"
          >
            Log Another Visit
          </Link>
        </div>

        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-3 border-t border-[#B5C9D9] text-xs">
          <div>
            <dt className="text-[#687D90]">Date &amp; Time</dt>
            <dd className="mt-0.5 font-semibold text-[#203449]">
              {visit.visitDate}
              {visit.checkInTime ? ` · ${visit.checkInTime}` : ""}
              {visit.checkOutTime ? `–${visit.checkOutTime}` : ""}
            </dd>
          </div>
          <div>
            <dt className="text-[#687D90]">Duration</dt>
            <dd className="mt-0.5 font-semibold text-[#203449]">
              {visit.durationMins !== null
                ? `${visit.durationMins} mins`
                : "Not recorded"}
            </dd>
          </div>
          <div>
            <dt className="text-[#687D90]">Purpose</dt>
            <dd className="mt-0.5 font-semibold text-[#203449]">
              {visit.purpose}
            </dd>
          </div>
        </dl>
      </section>

      {/* Financials & Next Order + GPS Verification */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#203449]">
            Payment Collected &amp; Next Order
          </h2>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl bg-[#DCEAF5] border border-[#B8D2E5] p-3">
              <span className="text-[#28658F] font-medium block">
                Payment Collected (Live Visit)
              </span>
              <span className="mt-1 block text-base font-bold text-[#203449] tabular-nums">
                {visit.paymentCollected !== null
                  ? formatINR(visit.paymentCollected)
                  : "None recorded"}
              </span>
            </div>

            <div className="rounded-xl bg-[#EDF2F7] border border-[#B5C9D9] p-3">
              <span className="text-[#367BA8] font-medium block">Next Order</span>
              <span className="mt-1 block text-base font-bold text-[#203449] tabular-nums">
                {visit.nextOrderUnits !== null || visit.nextOrderValue !== null
                  ? `${visit.nextOrderUnits ?? 0} units${
                      visit.nextOrderValue !== null
                        ? ` · ${formatINR(visit.nextOrderValue)}`
                        : ""
                    }`
                  : "None recorded"}
              </span>
            </div>
          </div>

          <p className="text-xs text-[#687D90]">
            {visit.paymentCollectedNote ||
              "Outstanding balances are not available in CSV data; only live amounts collected during a visit are recorded here."}
          </p>

          {(visit.remarks || visit.issuesFlagged || visit.notes) && (
            <div className="rounded-xl bg-[#EDF2F7] border border-[#B5C9D9] p-3 space-y-1 text-xs sm:text-sm text-[#203449]">
              {visit.remarks && (
                <div>
                  <strong className="text-[#19344D]">Remark:</strong>{" "}
                  {visit.remarks}
                </div>
              )}
              {visit.issuesFlagged && (
                <div>
                  <strong className="text-[#19344D]">Issues Flagged:</strong>{" "}
                  {visit.issuesFlagged}
                </div>
              )}
              {visit.notes && (
                <div>
                  <strong className="text-[#19344D]">Notes:</strong>{" "}
                  {visit.notes}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <h2 className="text-base font-semibold text-[#203449]">
            Location &amp; Verification Audit
          </h2>
          <div
            className={`inline-block rounded-md border px-2.5 py-1 text-xs font-medium ${gpsMeta.tone}`}
          >
            {gpsMeta.label}
          </div>
          {visit.checkinLat !== null && visit.checkinLng !== null ? (
            <div className="text-xs text-[#203449] font-mono bg-[#EDF2F7] border border-[#B5C9D9] rounded-xl p-3 space-y-1">
              <div>
                Device GPS: {visit.checkinLat.toFixed(5)},{" "}
                {visit.checkinLng.toFixed(5)}
              </div>
              {visit.checkinAccuracyMeters !== null && (
                <div>Accuracy: ±{visit.checkinAccuracyMeters}m</div>
              )}
              {visit.distanceToOutletMeters !== null && (
                <div>
                  Distance to outlet pin: {visit.distanceToOutletMeters}m
                </div>
              )}
            </div>
          ) : (
            <p className="text-xs text-[#687D90]">
              No device GPS coordinates were attached to this visit record.
            </p>
          )}
          {visit.nearbyCandidates?.length > 1 && (
            <div className="text-xs text-[#687D90]">
              Nearby candidates at check-in:{" "}
              {visit.nearbyCandidates
                .map((c) => `${c.outletCode} (${c.distanceMeters}m)`)
                .join(", ")}
            </div>
          )}
        </section>
      </div>

      {visit.checklistResponses?.length > 0 && (
        <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
          <div>
            <h2 className="text-base font-semibold text-[#203449]">
              Checklist Responses ({visit.outletType})
            </h2>
            <p className="text-xs text-[#687D90] mt-0.5">
              {visit.checklistDefinition?.disclaimer}
            </p>
          </div>
          <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-[#EDF2F7]/50 overflow-hidden">
            {visit.checklistResponses.map((resp) => (
              <li key={resp.questionKey} className="p-3 text-xs sm:text-sm">
                <div className="flex items-start justify-between gap-2">
                  <span className="font-medium text-[#203449]">
                    {resp.questionText}
                  </span>
                  <span
                    className={`shrink-0 rounded px-2 py-0.5 text-[11px] font-semibold ${
                      resp.checked
                        ? "bg-[#DCEAF5] text-[#28658F]"
                        : "bg-[#EDF2F7] text-[#687D90]"
                    }`}
                  >
                    {resp.checked ? "Discussed" : "Not checked"}
                  </span>
                </div>
                {resp.responseNote && (
                  <div className="mt-1 text-[#687D90]">
                    Response:{" "}
                    <strong className="text-[#203449]">
                      {resp.responseNote}
                    </strong>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
