"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";

export default function TodaysBeatPlanClient({
  bdm,
  planDate,
  initialItems = [],
  note,
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [planSearch, setPlanSearch] = useState("");
  const [planOptions, setPlanOptions] = useState([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  const plannedCodes = useMemo(
    () => new Set(items.map((item) => item.outletCode)),
    [items]
  );

  useEffect(() => {
    const q = planSearch.trim();
    if (q.length < 2) {
      return;
    }
    let active = true;
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(
          `/api/outlets?q=${encodeURIComponent(q)}&limit=10`
        );
        const json = await res.json().catch(() => null);
        if (active && res.ok && json?.ok) {
          setPlanOptions(json.data);
        }
      } catch {
        if (active) {
          setPlanOptions([]);
        }
      } finally {
        if (active) {
          setSearching(false);
        }
      }
    }, 200);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [planSearch]);

  async function reloadPlan() {
    try {
      const res = await fetch(
        `/api/beat-plan?bdmCode=${encodeURIComponent(bdm.bdmCode)}&planDate=${encodeURIComponent(planDate)}`
      );
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setItems(json.data.items);
      }
      router.refresh();
    } catch {
      // Keep current items visible if refresh fails
    }
  }

  async function handleAdd(outletCode) {
    setBusy(true);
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
      if (!res.ok || !json?.ok) {
        setFeedback({
          type: "error",
          text: json?.error?.message || "Could not add outlet to plan.",
        });
        return;
      }
      setPlanSearch("");
      setPlanOptions([]);
      setFeedback({
        type: "success",
        text: `Added ${outletCode} to Today's Visit Plan.`,
      });
      await reloadPlan();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while adding outlet to plan.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function handleRemove(itemId, outletCode) {
    setBusy(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/beat-plan/${itemId}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setFeedback({
          type: "error",
          text: json?.error?.message || "Could not remove outlet.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `Removed ${outletCode} from Today's Visit Plan.`,
      });
      await reloadPlan();
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while removing outlet.",
      });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="text-xs text-[#367BA8] font-medium">
            {bdm.bdmCode} · {bdm.name} ({bdm.territory}) · {planDate}
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#203449] tracking-tight">
            Today&apos;s Visit Plan
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#687D90]">
            {note ||
              "Starts empty by default. Add and remove manually selected outlets for today's counter route."}
          </p>
        </div>
        <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-3 py-1 text-xs font-semibold text-[#28658F]">
          {items.length} planned
        </span>
      </section>

      {/* Add Outlet Control */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
        <label
          htmlFor="beat-plan-search"
          className="block text-xs font-semibold uppercase tracking-wider text-[#687D90]"
        >
          Manually Add Outlet
        </label>
        <div className="relative">
          <input
            id="beat-plan-search"
            type="text"
            value={planSearch}
            onChange={(e) => {
              const val = e.target.value;
              setPlanSearch(val);
              if (val.trim().length < 2) {
                setPlanOptions([]);
              }
            }}
            placeholder="Search by outlet code (e.g. OA0003) or shop name..."
            className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3.5 py-2.5 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
          />
          {searching && (
            <span className="absolute right-3 top-2.5 text-xs text-[#687D90]">
              Searching...
            </span>
          )}
        </div>

        {planOptions.length > 0 && (
          <div className="rounded-xl border border-[#B5C9D9] divide-y divide-[#C5D5E2] bg-[#EDF2F7] max-h-64 overflow-y-auto">
            {planOptions.map((opt) => {
              const alreadyAdded = plannedCodes.has(opt.outletCode);
              return (
                <div
                  key={opt.outletCode}
                  className="flex items-center justify-between gap-2 px-3.5 py-2.5 text-xs sm:text-sm"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-[#203449] truncate">
                      {opt.outletName}{" "}
                      <span className="font-mono text-xs text-[#687D90]">
                        ({opt.outletCode})
                      </span>
                    </div>
                    <div className="text-xs text-[#687D90]">
                      {opt.town} · {opt.outletType}
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={alreadyAdded || busy}
                    onClick={() => handleAdd(opt.outletCode)}
                    className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold ${
                      alreadyAdded
                        ? "bg-white text-[#8494A4] border border-[#B5C9D9] cursor-not-allowed"
                        : "bg-[#367BA8] text-white hover:bg-[#28658F]"
                    }`}
                  >
                    {alreadyAdded ? "Added" : "+ Add"}
                  </button>
                </div>
              );
            })}
          </div>
        )}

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
      </section>

      {/* Planned Stops List */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5">
        {items.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#B5C9D9] bg-[#EDF2F7] p-8 text-center space-y-2">
            <p className="text-sm font-semibold text-[#203449]">
              No outlets in Today&apos;s Visit Plan
            </p>
            <p className="text-xs text-[#687D90]">
              Search above or add counters from{" "}
              <Link
                href="/priority-outlets"
                className="text-[#367BA8] font-medium underline"
              >
                Priority Outlets
              </Link>{" "}
              or{" "}
              <Link
                href="/outlets"
                className="text-[#367BA8] font-medium underline"
              >
                All Outlets
              </Link>
              .
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
            {items.map((item, idx) => (
              <li
                key={item.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#EDF2F7]/50"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-[#367BA8] text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <Link
                      href={`/outlets/${item.outletCode}`}
                      className="font-semibold text-sm sm:text-base text-[#203449] hover:text-[#367BA8] hover:underline truncate"
                    >
                      {item.outletName}
                    </Link>
                    <span className="font-mono text-xs text-[#687D90]">
                      {item.outletCode}
                    </span>
                    <span className="rounded-md bg-[#DCEAF5] border border-[#B8D2E5] px-2 py-0.5 text-[11px] font-medium text-[#28658F] capitalize">
                      {item.status.replace("_", " ")}
                    </span>
                  </div>
                  <div className="mt-1 text-xs text-[#687D90] pl-8">
                    {item.town} · {item.outletType}
                    {!item.isTerritoryMatch ? " · Outside territory" : ""}
                    {!item.hasGps ? " · Master GPS missing" : ""}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 pl-8 sm:pl-0">
                  <Link
                    href={`/outlets/${item.outletCode}`}
                    className="rounded-lg border border-[#B5C9D9] bg-[#EDF2F7] px-3 py-1.5 text-xs font-medium text-[#203449] hover:border-[#7FA6C3]"
                  >
                    Details
                  </Link>
                  <Link
                    href={`/visit/new?outletCode=${encodeURIComponent(item.outletCode)}`}
                    className="rounded-lg bg-[#367BA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#28658F]"
                  >
                    Start Visit
                  </Link>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRemove(item.id, item.outletCode)}
                    className="rounded-lg border border-[#F1C1C1] bg-[#FCE9E9] px-3 py-1.5 text-xs font-medium text-[#B93E3E] hover:bg-[#F8D7D7]"
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
