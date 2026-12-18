"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export default function PendingFollowupsClient({ bdm, followups = [] }) {
  const [filter, setFilter] = useState("all");

  const visibleItems = useMemo(() => {
    if (filter === "in_progress") {
      return followups.filter((item) => item.visitStatus === "in_progress");
    }
    if (filter === "remarks") {
      return followups.filter((item) => item.visitStatus !== "in_progress");
    }
    return followups;
  }, [followups, filter]);

  const inProgressCount = followups.filter(
    (item) => item.visitStatus === "in_progress"
  ).length;

  return (
    <div className="space-y-5">
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <div className="text-xs text-[#367BA8] font-medium">
            {bdm.bdmCode} · {bdm.name} ({bdm.territory})
          </div>
          <h1 className="mt-1 text-2xl font-bold text-[#203449] tracking-tight">
            Pending Follow-ups
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-[#687D90]">
            Unfinished live check-ins and historical visits flagged with follow-up remarks.
          </p>
        </div>

        <div className="inline-flex rounded-xl bg-[#EDF2F7] border border-[#B5C9D9] p-1 self-start">
          {[
            { id: "all", label: `All (${followups.length})` },
            { id: "in_progress", label: `In Progress (${inProgressCount})` },
            {
              id: "remarks",
              label: `Remarks (${followups.length - inProgressCount})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                filter === tab.id
                  ? "bg-[#367BA8] text-white"
                  : "text-[#687D90] hover:text-[#203449]"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5">
        {visibleItems.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#B5C9D9] bg-[#EDF2F7] p-8 text-center text-sm text-[#687D90]">
            No pending follow-ups in this filter.
          </div>
        ) : (
          <ul className="divide-y divide-[#C5D5E2] rounded-xl border border-[#B5C9D9] bg-white overflow-hidden">
            {visibleItems.map((item) => {
              const isLive = item.visitStatus === "in_progress";
              return (
                <li
                  key={item.visitId}
                  className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:bg-[#EDF2F7]/50"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/outlets/${item.outletCode}`}
                        className="font-semibold text-sm sm:text-base text-[#203449] hover:text-[#367BA8] hover:underline truncate"
                      >
                        {item.outletName}
                      </Link>
                      <span className="font-mono text-xs text-[#687D90]">
                        {item.outletCode}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[11px] font-medium ${
                          isLive
                            ? "bg-[#FFF3DC] text-[#9E6B18] border-[#F0D59E]"
                            : "bg-[#EDF2F7] text-[#687D90] border-[#B5C9D9]"
                        }`}
                      >
                        {isLive ? "Live In-Progress" : "CSV History"}
                      </span>
                    </div>
                    <div className="text-xs text-[#687D90]">
                      {item.town} · {item.outletType} · {item.visitDate} ·{" "}
                      {item.purpose}
                    </div>
                    {item.remarks && (
                      <div className="text-xs text-[#203449]">
                        Remark:{" "}
                        <span className="text-[#367BA8] font-medium">
                          {item.remarks}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Link
                      href={`/outlets/${item.outletCode}`}
                      className="rounded-lg border border-[#B5C9D9] bg-[#EDF2F7] px-3 py-1.5 text-xs font-medium text-[#203449] hover:border-[#7FA6C3]"
                    >
                      Details
                    </Link>
                    {isLive ? (
                      <Link
                        href={`/visit/${encodeURIComponent(item.visitId)}`}
                        className="rounded-lg bg-[#D99A35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#B88027]"
                      >
                        Resume &amp; Check Out
                      </Link>
                    ) : (
                      <Link
                        href={`/visit/new?outletCode=${encodeURIComponent(item.outletCode)}`}
                        className="rounded-lg bg-[#367BA8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#28658F]"
                      >
                        Visit Now
                      </Link>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
