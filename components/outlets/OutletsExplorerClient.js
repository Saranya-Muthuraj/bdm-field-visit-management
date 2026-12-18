"use client";

import Link from "next/link";
import { useState } from "react";
import {
  CANONICAL_TOWNS,
  formatCompactINR,
  getStatusBadgeClass,
  OUTLET_STATUSES,
  OUTLET_TYPES,
} from "@/components/formatters";

export default function OutletsExplorerClient({
  activeBdmCode,
  planDate,
  initialFilters,
  initialResult,
  initialPlannedCodes = [],
}) {
  const [search, setSearch] = useState(initialFilters.search);
  const [town, setTown] = useState(initialFilters.town);
  const [outletType, setOutletType] = useState(initialFilters.outletType);
  const [status, setStatus] = useState(initialFilters.status);
  const [scope, setScope] = useState(initialFilters.scope);
  const [page, setPage] = useState(initialFilters.page);

  const [items, setItems] = useState(initialResult.items);
  const [pagination, setPagination] = useState(initialResult.pagination);
  const [loading, setLoading] = useState(false);
  const [plannedCodes, setPlannedCodes] = useState(
    () => new Set(initialPlannedCodes)
  );
  const [feedback, setFeedback] = useState(null);

  async function fetchOutlets(nextParams) {
    setLoading(true);
    setFeedback(null);
    try {
      const qs = new URLSearchParams();
      if (nextParams.search.trim()) {
        qs.set("q", nextParams.search.trim());
      }
      if (nextParams.town) {
        qs.set("town", nextParams.town);
      }
      if (nextParams.outletType) {
        qs.set("type", nextParams.outletType);
      }
      if (nextParams.status) {
        qs.set("status", nextParams.status);
      }
      if (nextParams.scope !== "all") {
        qs.set("bdmCode", activeBdmCode);
        qs.set("scope", nextParams.scope);
      }
      qs.set("page", String(nextParams.page));
      qs.set("limit", "20");

      const res = await fetch(`/api/outlets?${qs.toString()}`);
      const json = await res.json().catch(() => null);
      if (res.ok && json?.ok) {
        setItems(json.data);
        setPagination(json.meta.pagination);
      } else {
        setFeedback({
          type: "error",
          text: json?.error?.message || "Failed to load outlets.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while loading outlets.",
      });
    } finally {
      setLoading(false);
    }
  }

  function handleFilterSubmit(event) {
    event.preventDefault();
    setPage(1);
    fetchOutlets({ search, town, outletType, status, scope, page: 1 });
  }

  function handleReset() {
    setSearch("");
    setTown("");
    setOutletType("");
    setStatus("");
    setScope("all");
    setPage(1);
    fetchOutlets({
      search: "",
      town: "",
      outletType: "",
      status: "",
      scope: "all",
      page: 1,
    });
  }

  function handlePageChange(nextPage) {
    setPage(nextPage);
    fetchOutlets({ search, town, outletType, status, scope, page: nextPage });
  }

  async function handleAddToPlan(outletCode) {
    setFeedback(null);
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
        setPlannedCodes((prev) => new Set([...prev, outletCode]));
        setFeedback({
          type: "success",
          text: `Added ${outletCode} to Today's Plan (${activeBdmCode}).`,
        });
      } else if (json?.error?.code === "DUPLICATE_BEAT_PLAN_ITEM") {
        setPlannedCodes((prev) => new Set([...prev, outletCode]));
        setFeedback({
          type: "success",
          text: `${outletCode} is already in Today's Plan (${activeBdmCode}).`,
        });
      } else {
        setFeedback({
          type: "error",
          text: json?.error?.message || "Could not add outlet to plan.",
        });
      }
    } catch {
      setFeedback({
        type: "error",
        text: "Network error while adding outlet to plan.",
      });
    }
  }

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h1 className="text-2xl font-bold text-[#203449] tracking-tight">
              All Outlets
            </h1>
            <p className="text-xs sm:text-sm text-[#687D90]">
              Search 820 outlets across 12 normalized Tamil Nadu towns. Select an outlet name to view pre-visit intelligence.
            </p>
          </div>
          <span className="rounded-full bg-[#DCEAF5] border border-[#B8D2E5] px-3 py-1 text-xs font-semibold text-[#28658F] tabular-nums">
            {pagination.total} outlets
          </span>
        </div>

        <form onSubmit={handleFilterSubmit} className="space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or OA code..."
              aria-label="Search outlet name or code"
              className="lg:col-span-2 rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
            />

            <select
              value={town}
              onChange={(e) => setTown(e.target.value)}
              aria-label="Filter by town"
              className="rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              <option value="">All Towns (12)</option>
              {CANONICAL_TOWNS.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={outletType}
              onChange={(e) => setOutletType(e.target.value)}
              aria-label="Filter by outlet type"
              className="rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              <option value="">All Types (4)</option>
              {OUTLET_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>

            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter by status"
              className="rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
            >
              <option value="">All Statuses</option>
              {OUTLET_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-2">
              <label
                htmlFor="scope-select"
                className="text-xs font-medium text-[#687D90]"
              >
                Scope:
              </label>
              <select
                id="scope-select"
                value={scope}
                onChange={(e) => {
                  const nextScope = e.target.value;
                  setScope(nextScope);
                  setPage(1);
                  fetchOutlets({
                    search,
                    town,
                    outletType,
                    status,
                    scope: nextScope,
                    page: 1,
                  });
                }}
                className="rounded-lg border border-[#B5C9D9] bg-[#EDF2F7] px-2.5 py-1.5 text-xs font-medium text-[#203449] focus:border-[#367BA8] focus:outline-none"
              >
                <option value="all">All Outlets</option>
                <option value="territory">
                  {activeBdmCode} Territory Outlets
                </option>
                <option value="historical">
                  {activeBdmCode} Historical Outside Territory
                </option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleReset}
                className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] px-3.5 py-1.5 text-xs font-medium text-[#203449] hover:border-[#7FA6C3]"
              >
                Reset
              </button>
              <button
                type="submit"
                disabled={loading}
                className="rounded-xl bg-[#367BA8] px-4 py-1.5 text-xs sm:text-sm font-semibold text-white hover:bg-[#28658F]"
              >
                {loading ? "Filtering..." : "Apply Filters"}
              </button>
            </div>
          </div>
        </form>

        {feedback && (
          <div
            className={`rounded-xl px-3 py-2 text-xs font-medium border ${
              feedback.type === "error"
                ? "bg-[#FCE9E9] text-[#B93E3E] border-[#F1C1C1]"
                : "bg-[#DCEAF5] text-[#28658F] border-[#B8D2E5]"
            }`}
          >
            {feedback.text}
          </div>
        )}
      </section>

      {items.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[#B5C9D9] bg-white p-8 text-center text-sm text-[#687D90]">
          No outlets matched your filters.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {items.map((o) => {
            const inPlan = plannedCodes.has(o.outletCode);
            return (
              <article
                key={o.outletCode}
                className="rounded-2xl border border-[#B5C9D9] hover:border-[#7FA6C3] transition-colors bg-white px-4 py-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link
                        href={`/outlets/${o.outletCode}`}
                        className="font-semibold text-sm sm:text-base text-[#203449] hover:text-[#367BA8] hover:underline block truncate"
                      >
                        {o.outletName}
                      </Link>
                      <div className="mt-0.5 text-xs text-[#687D90] flex flex-wrap items-center gap-x-1.5">
                        <span className="font-mono font-medium text-[#367BA8]">
                          {o.outletCode}
                        </span>
                        <span>·</span>
                        <span>{o.town}</span>
                        <span>·</span>
                        <span>{o.outletType}</span>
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

                  <div className="mt-2 text-xs text-[#687D90] flex flex-wrap items-center gap-x-3 gap-y-1">
                    <span>
                      Owner:{" "}
                      <strong className="font-medium text-[#203449]">
                        {o.ownerName}
                      </strong>
                    </span>
                    <span>Credit: {o.creditLabel}</span>
                    <span>
                      6M:{" "}
                      <strong className="font-semibold text-[#203449] tabular-nums">
                        {formatCompactINR(o.totalSixMonthValue)}
                      </strong>
                    </span>
                  </div>

                  {(o.collectionPendingCount > 0 ||
                    !o.hasGps ||
                    o.sharedPhoneFlag) && (
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                      {o.collectionPendingCount > 0 && (
                        <span className="rounded-md bg-[#FCE9E9] border border-[#F1C1C1] px-2 py-0.5 text-[#B93E3E] font-medium">
                          Collection remark ({o.collectionPendingCount}x)
                        </span>
                      )}
                      {!o.hasGps && (
                        <span className="rounded-md bg-[#FBF3E0] border border-[#E8D4A2] px-2 py-0.5 text-[#B58A32] font-medium">
                          GPS missing
                        </span>
                      )}
                      {o.sharedPhoneFlag && (
                        <span className="rounded-md bg-[#DCEAF5] border border-[#B8D2E5] px-2 py-0.5 text-[#28658F] font-medium">
                          {o.possibleBranchNote || "Shared phone"}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-[#B5C9D9] text-xs">
                  <span className="text-[#687D90]">
                    Visits: {o.historicalVisitCount} CSV · {o.liveVisitCount} live
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={inPlan}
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
                      Visit
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {pagination.totalPages > 1 && (
        <div className="flex items-center justify-between rounded-2xl border border-[#B5C9D9] bg-white px-4 py-3 text-xs sm:text-sm">
          <span className="text-[#687D90]">
            Page <strong className="text-[#203449]">{pagination.page}</strong> of{" "}
            <strong className="text-[#203449]">{pagination.totalPages}</strong>
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || loading}
              onClick={() => handlePageChange(page - 1)}
              className="rounded-lg border border-[#B5C9D9] bg-[#EDF2F7] px-3 py-1.5 text-xs font-medium text-[#203449] disabled:opacity-40 hover:border-[#7FA6C3]"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= pagination.totalPages || loading}
              onClick={() => handlePageChange(page + 1)}
              className="rounded-lg border border-[#B5C9D9] bg-[#EDF2F7] px-3 py-1.5 text-xs font-medium text-[#203449] disabled:opacity-40 hover:border-[#7FA6C3]"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
