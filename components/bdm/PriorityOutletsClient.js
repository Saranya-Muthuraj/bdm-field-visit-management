"use client";

import Link from "next/link";
import { useState } from "react";
import {
  formatCompactINR,
  getStatusBadgeClass,
} from "@/components/formatters";

export default function PriorityOutletsClient({
  bdm,
  planDate,
  priorityOutlets = [],
  initialPlannedCodes = [],
}) {
  const [plannedCodes, setPlannedCodes] = useState(
    () => new Set(initialPlannedCodes)
  );
  const [busyCode, setBusyCode] = useState(null);
  const [feedback, setFeedback] = useState(null);

  async function handleAddToPlan(outletCode) {
    setBusyCode(outletCode);
    setFeedback(null);
    try {
      const res = await fetch("/api/beat-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bdmCode: bdm.bdmCode,
          outletCode,
          planDate,
        }),
      });
      const json = await res.json().catch(() => null);
      if ((res.ok && json?.ok) || json?.error?.code === "DUPLICATE_BEAT_PLAN_ITEM") {
        setPlannedCodes((prev) => new Set([...prev, outletCode]));
        setFeedback({
          type: "success",
          text: `${outletCode} is in Today's Visit Plan.`,
        });
      } else {
        setFeedback({
          type: "error",
          text: json?.error?.message || "Could not add to plan.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while adding to plan.",
      });
    } finally {
      setBusyCode(null);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#367BA8] font-medium">
            {bdm.bdmCode} · {bdm.name} ({bdm.territory})
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#203449] tracking-tight">
            Priority Outlets
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#687D90]">
            Territory outlets flagged by billing drops, low visit coverage, status mismatches, or collection remarks (no outstanding balances fabricated).
          </p>
        </div>
        <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-3 py-1 text-xs font-semibold text-[#28658F]">
          {priorityOutlets.length} flagged
        </span>
      </section>

      {feedback && (
        <div
          className={`rounded-xl px-3.5 py-2.5 text-xs font-medium border ${
            feedback.type === "error"
              ? "bg-[#FCE9E9] text-[#B93E3E] border-[#F1C1C1]"
              : "bg-[#DCEAF5] text-[#28658F] border-[#B8D2E5]"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {priorityOutlets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#B5C9D9] bg-white p-8 text-center text-sm text-[#687D90]">
          No priority flags triggered in {bdm.territory}.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {priorityOutlets.map((o) => {
            const inPlan = plannedCodes.has(o.outletCode);
            return (
              <article
                key={o.outletCode}
                className="rounded-2xl border border-[#B5C9D9] hover:border-[#7FA6C3] transition-colors bg-white p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/outlets/${o.outletCode}`}
                        className="font-semibold text-base text-[#203449] hover:text-[#367BA8] hover:underline block truncate"
                      >
                        {o.outletName}
                      </Link>
                      <div className="text-xs text-[#687D90]">
                        <span className="font-mono">{o.outletCode}</span> ·{" "}
                        {o.outletType} · Credit: {o.creditLabel}
                      </div>
                    </div>
                    <span
                      className={`shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                        o.status
                      )}`}
                    >
                      {o.status}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {o.priorityReasons.map((reason) => (
                      <span
                        key={reason}
                        className="text-[11px] text-[#9E6B18] bg-[#FFF3DC] border border-[#F0D59E] rounded-md px-2 py-0.5"
                      >
                        {reason}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-3 border-t border-[#B5C9D9] text-xs">
                  <span className="text-[#687D90]">
                    6M:{" "}
                    <strong className="text-[#203449]">
                      {formatCompactINR(o.totalSixMonthValue)}
                    </strong>{" "}
                    · Visits: {o.historicalVisitCount + o.liveVisitCount}
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={inPlan || busyCode === o.outletCode}
                      onClick={() => handleAddToPlan(o.outletCode)}
                      className={`rounded-lg px-2.5 py-1.5 font-medium ${
                        inPlan
                          ? "bg-[#EDF2F7] text-[#8494A4] border border-[#B5C9D9] cursor-not-allowed"
                          : "border border-[#B5C9D9] bg-[#EDF2F7] text-[#203449] hover:border-[#7FA6C3]"
                      }`}
                    >
                      {inPlan ? "In Plan" : "+ Plan"}
                    </button>
                    <Link
                      href={`/visit/new?outletCode=${encodeURIComponent(o.outletCode)}`}
                      className="rounded-lg bg-[#367BA8] px-3 py-1.5 font-semibold text-white hover:bg-[#28658F]"
                    >
                      Start Visit
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
