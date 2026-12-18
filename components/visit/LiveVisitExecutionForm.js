"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { formatGpsStatusMeta } from "@/components/formatters";

const LIVE_PURPOSES = [
  "Routine Visit",
  "Follow Up",
  "Order",
  "Collection",
  "Stock Check",
  "Complaint",
  "New Onboarding",
];

const REMARK_PRESETS = [
  "",
  "discussed scheme",
  "will order next week",
  "asked for better margin",
  "stock displayed",
  "collection pending",
  "display not as per norms",
  "owner not available",
  "shop closed",
];

export default function LiveVisitExecutionForm({ visit, onCompleted }) {
  const router = useRouter();
  const checklistDef = visit.checklistDefinition;

  const [responses, setResponses] = useState(() => {
    const existingMap = new Map(
      (visit.checklistResponses || []).map((r) => [r.questionKey, r])
    );
    return (checklistDef?.questions || []).map((q) => {
      const prev = existingMap.get(q.key);
      return {
        questionKey: q.key,
        checked: prev ? Boolean(prev.checked) : false,
        responseNote: prev?.responseNote || "",
      };
    });
  });

  const [purpose, setPurpose] = useState(visit.purpose || "Routine Visit");
  const [remarks, setRemarks] = useState(visit.remarks || "");
  const [issuesFlagged, setIssuesFlagged] = useState(visit.issuesFlagged || "");
  const [paymentCollected, setPaymentCollected] = useState(
    visit.paymentCollected !== null && visit.paymentCollected !== undefined
      ? String(visit.paymentCollected)
      : ""
  );
  const [nextOrderUnits, setNextOrderUnits] = useState(
    visit.nextOrderUnits !== null && visit.nextOrderUnits !== undefined
      ? String(visit.nextOrderUnits)
      : ""
  );
  const [nextOrderValue, setNextOrderValue] = useState(
    visit.nextOrderValue !== null && visit.nextOrderValue !== undefined
      ? String(visit.nextOrderValue)
      : ""
  );
  const [notes, setNotes] = useState(visit.notes || "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [savedMsg, setSavedMsg] = useState(null);

  const gpsMeta = formatGpsStatusMeta(visit.gpsVerificationStatus);

  function updateResponse(index, patch) {
    setResponses((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
  }

  async function submitAction(action) {
    setSaving(true);
    setError(null);
    setSavedMsg(null);
    try {
      const payload = {
        action,
        purpose,
        remarks: remarks.trim() || null,
        issuesFlagged: issuesFlagged.trim() || null,
        paymentCollected:
          paymentCollected.trim() === "" ? null : Number(paymentCollected),
        nextOrderUnits:
          nextOrderUnits.trim() === "" ? null : Number(nextOrderUnits),
        nextOrderValue:
          nextOrderValue.trim() === "" ? null : Number(nextOrderValue),
        notes: notes.trim() || null,
      };

      if (checklistDef?.supported) {
        payload.checklistResponses = responses.map((r) => ({
          questionKey: r.questionKey,
          checked: r.checked,
          responseNote: r.responseNote.trim() || null,
        }));
      }

      const res = await fetch(
        `/api/visits/${encodeURIComponent(visit.visitId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setError(json?.error?.message || "Could not update visit.");
        return;
      }

      if (action === "checkout") {
        if (onCompleted) {
          onCompleted(json.data);
        } else {
          router.push(`/visit/${encodeURIComponent(visit.visitId)}`);
          router.refresh();
        }
      } else {
        setSavedMsg("Progress saved.");
      }
    } catch {
      setError("Network error while saving visit. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Active Check-In Banner */}
      <div className="rounded-2xl border border-[#B8D2E5] bg-[#DCEAF5] p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm sm:text-base font-bold text-[#203449]">
            Checked In: {visit.outletName} ({visit.outletCode})
          </div>
          <span className="font-mono text-xs rounded-md bg-white border border-[#B8D2E5] px-2 py-0.5 text-[#28658F]">
            {visit.visitId} · {visit.checkInTime}
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className={`rounded-md border px-2 py-0.5 ${gpsMeta.tone}`}>
            {gpsMeta.label}
          </span>
          {visit.distanceToOutletMeters !== null && (
            <span className="text-[#203449]">
              Distance to pin: {visit.distanceToOutletMeters}m
            </span>
          )}
          {visit.checkinAccuracyMeters !== null && (
            <span className="text-[#203449]">
              Accuracy: ±{visit.checkinAccuracyMeters}m
            </span>
          )}
        </div>
      </div>

      {/* Type-Specific Checklist */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
              Counter Checklist — {visit.outletType}
            </h2>
            <p className="text-xs text-[#687D90] mt-0.5">
              {checklistDef?.disclaimer ||
                "Proposed workflow assumption (not an official company checklist)."}
            </p>
          </div>
          <span className="rounded-full bg-[#FFF3DC] border border-[#F0D59E] px-2.5 py-0.5 text-[11px] font-semibold text-[#9E6B18]">
            Max 5 Questions
          </span>
        </div>

        {!checklistDef?.supported ? (
          <div className="rounded-xl bg-[#FFF3DC] border border-[#F0D59E] p-3 text-xs text-[#9E6B18]">
            {checklistDef?.message ||
              "Unsupported outlet type; no checklist assigned."}
          </div>
        ) : (
          <div className="space-y-3">
            {checklistDef.questions.map((q, idx) => {
              const current = responses[idx];
              return (
                <div
                  key={q.key}
                  className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="text-xs sm:text-sm font-medium text-[#203449]">
                      <span className="font-bold text-[#19344D]">
                        {idx + 1}. {q.topic}:
                      </span>{" "}
                      {q.question}
                    </div>
                    <label className="inline-flex items-center gap-1.5 text-xs font-medium text-[#367BA8] shrink-0 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={current.checked}
                        onChange={(e) =>
                          updateResponse(idx, { checked: e.target.checked })
                        }
                        className="h-4 w-4 rounded border-[#B5C9D9] accent-[#367BA8]"
                      />
                      Done
                    </label>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    {q.options.map((opt) => {
                      const active = current.responseNote === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            updateResponse(idx, {
                              checked: true,
                              responseNote: opt,
                            })
                          }
                          className={`text-left rounded-lg px-2.5 py-2 text-xs font-medium border transition-colors ${
                            active
                              ? "bg-[#367BA8] text-white border-[#367BA8] font-semibold"
                              : "bg-white text-[#203449] border-[#B5C9D9] hover:border-[#7FA6C3] hover:bg-[#DCEAF5]"
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>

                  <input
                    type="text"
                    value={current.responseNote}
                    onChange={(e) =>
                      updateResponse(idx, { responseNote: e.target.value })
                    }
                    placeholder="Optional short note..."
                    className="w-full rounded-lg border border-[#B5C9D9] bg-white px-2.5 py-1.5 text-xs text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
                  />
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Outcome, Payment Collected, Next Order */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
        <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
          Visit Outcome &amp; Check-Out
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor="visit-purpose"
              className="block text-xs font-medium text-[#687D90] mb-1"
            >
              Visit Purpose
            </label>
            <select
              id="visit-purpose"
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              {LIVE_PURPOSES.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="visit-remark"
              className="block text-xs font-medium text-[#687D90] mb-1"
            >
              Primary Remark
            </label>
            <select
              id="visit-remark"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              <option value="">None / Select remark</option>
              {REMARK_PRESETS.filter(Boolean).map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label
              htmlFor="payment-collected"
              className="block text-xs font-medium text-[#687D90] mb-1"
            >
              Payment Collected Today (₹, optional)
            </label>
            <input
              id="payment-collected"
              type="number"
              min="0"
              step="1"
              value={paymentCollected}
              onChange={(e) => setPaymentCollected(e.target.value)}
              placeholder="Leave blank if none"
              className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
            />
            <p className="mt-1 text-[11px] text-[#687D90]">
              Enter only payment collected during this visit (never an outstanding balance).
            </p>
          </div>

          <div>
            <label
              htmlFor="next-order-units"
              className="block text-xs font-medium text-[#687D90] mb-1"
            >
              Next Order Units (optional)
            </label>
            <input
              id="next-order-units"
              type="number"
              min="0"
              step="1"
              value={nextOrderUnits}
              onChange={(e) => setNextOrderUnits(e.target.value)}
              placeholder="e.g. 5"
              className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="next-order-value"
              className="block text-xs font-medium text-[#687D90] mb-1"
            >
              Next Order Value (₹, optional)
            </label>
            <input
              id="next-order-value"
              type="number"
              min="0"
              step="1"
              value={nextOrderValue}
              onChange={(e) => setNextOrderValue(e.target.value)}
              placeholder="e.g. 340000"
              className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="issues-flagged"
            className="block text-xs font-medium text-[#687D90] mb-1"
          >
            Issues / Blockers Flagged (optional)
          </label>
          <input
            id="issues-flagged"
            type="text"
            value={issuesFlagged}
            onChange={(e) => setIssuesFlagged(e.target.value)}
            placeholder="e.g. Need scheme clarity on iPhone 16 Pro, display fixture pending"
            className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor="visit-notes"
            className="block text-xs font-medium text-[#687D90] mb-1"
          >
            Visit Summary Notes (optional)
          </label>
          <textarea
            id="visit-notes"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Summary of conversation with owner, agreed actions, and next follow-up..."
            className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
          />
        </div>

        {error && (
          <div className="rounded-xl bg-[#FCE9E9] border border-[#F1C1C1] px-3 py-2 text-xs font-medium text-[#B93E3E]">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="rounded-xl bg-[#DCEAF5] border border-[#B8D2E5] px-3 py-2 text-xs font-medium text-[#28658F]">
            {savedMsg}
          </div>
        )}

        <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
          <button
            type="button"
            disabled={saving}
            onClick={() => submitAction("save")}
            className="sm:flex-1 rounded-xl bg-[#19344D] px-4 py-3 text-sm font-semibold text-white hover:bg-[#274C69] disabled:opacity-50"
          >
            Save Progress
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => submitAction("checkout")}
            className="sm:flex-1 rounded-xl bg-[#367BA8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#28658F] disabled:opacity-50"
          >
            {saving ? "Saving..." : "Complete & Check Out"}
          </button>
        </div>
      </section>
    </div>
  );
}
