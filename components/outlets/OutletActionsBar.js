"use client";

import Link from "next/link";
import { useState } from "react";

export default function OutletActionsBar({
  outletCode,
  activeBdmCode,
  planDate,
  initiallyPlanned,
}) {
  const [inPlan, setInPlan] = useState(initiallyPlanned);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);

  async function handleAddToPlan() {
    setBusy(true);
    setMessage(null);
    try {
      const res = await fetch("/api/beat-plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bdmCode: activeBdmCode,
          outletCode,
          planDate,
        }),
      });
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setInPlan(true);
        setMessage(`Added to Today's Plan (${activeBdmCode}).`);
      } else if (json?.error?.code === "DUPLICATE_BEAT_PLAN_ITEM") {
        setInPlan(true);
        setMessage(`Already in Today's Plan (${activeBdmCode}).`);
      } else {
        setMessage(json?.error?.message || "Could not add to plan.");
      }
    } catch {
      setMessage("Network error while adding to plan.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-stretch sm:items-end gap-1.5">
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={inPlan || busy}
          onClick={handleAddToPlan}
          className={`rounded-xl px-3.5 py-2 text-xs sm:text-sm font-medium ${
            inPlan
              ? "bg-[#EDF2F7] text-[#8494A4] border border-[#B5C9D9] cursor-not-allowed"
              : "bg-[#19344D] text-white hover:bg-[#274C69]"
          }`}
        >
          {inPlan ? "In Today's Plan" : "+ Add to Plan"}
        </button>
        <Link
          href={`/visit/new?outletCode=${encodeURIComponent(outletCode)}`}
          className="inline-flex items-center justify-center rounded-xl bg-[#367BA8] px-4 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#28658F]"
        >
          Start Visit
        </Link>
      </div>
      {message && <p className="text-xs text-[#28658F]">{message}</p>}
    </div>
  );
}
