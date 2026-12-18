"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  formatCompactINR,
  getStatusBadgeClass,
} from "@/components/formatters";
import LiveVisitExecutionForm from "@/components/visit/LiveVisitExecutionForm";

export default function StartVisitClient({
  activeBdm,
  todaysBeatPlan = [],
  initialOutletIntel = null,
  initialNearby = null,
}) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);

  const [selectedCode, setSelectedCode] = useState(
    initialOutletIntel?.outlet?.outletCode || ""
  );
  const [outletIntel, setOutletIntel] = useState(initialOutletIntel);
  const [nearbyInfo, setNearbyInfo] = useState(initialNearby);
  const [radiusMeters, setRadiusMeters] = useState(250);
  const [loadingOutlet, setLoadingOutlet] = useState(false);

  const [gpsState, setGpsState] = useState({
    status: "idle",
    lat: null,
    lng: null,
    accuracy: null,
    message: null,
  });

  const [explicitConfirmed, setExplicitConfirmed] = useState(false);
  const [purpose, setPurpose] = useState("Routine Visit");
  const [checkinBusy, setCheckinBusy] = useState(false);
  const [checkinError, setCheckinError] = useState(null);
  const [activeVisit, setActiveVisit] = useState(null);

  useEffect(() => {
    const q = searchQuery.trim();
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
          setSearchResults(json.data);
        }
      } catch {
        if (active) {
          setSearchResults([]);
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
  }, [searchQuery]);

  async function selectOutlet(outletCode, radius = radiusMeters) {
    setSelectedCode(outletCode);
    setExplicitConfirmed(false);
    setCheckinError(null);
    setLoadingOutlet(true);
    try {
      const [intelRes, nearbyRes] = await Promise.all([
        fetch(`/api/outlets/${encodeURIComponent(outletCode)}`),
        fetch(
          `/api/outlets/${encodeURIComponent(outletCode)}/nearby?radius=${encodeURIComponent(radius)}`
        ),
      ]);
      const [intelJson, nearbyJson] = await Promise.all([
        intelRes.json().catch(() => null),
        nearbyRes.json().catch(() => null),
      ]);
      if (intelRes.ok && intelJson?.ok) {
        setOutletIntel(intelJson.data);
      } else {
        setCheckinError({
          message: intelJson?.error?.message || "Could not load outlet details.",
          existingVisitId: null,
        });
      }
      if (nearbyRes.ok && nearbyJson?.ok) {
        setNearbyInfo(nearbyJson.data);
      }
      setSearchQuery("");
      setSearchResults([]);
    } catch {
      setCheckinError({
        message: "Network error while loading outlet brief.",
        existingVisitId: null,
      });
    } finally {
      setLoadingOutlet(false);
    }
  }

  async function handleRadiusChange(nextRadius) {
    setRadiusMeters(nextRadius);
    if (selectedCode) {
      try {
        const res = await fetch(
          `/api/outlets/${encodeURIComponent(selectedCode)}/nearby?radius=${encodeURIComponent(nextRadius)}`
        );
        const json = await res.json().catch(() => null);
        if (res.ok && json?.ok) {
          setNearbyInfo(json.data);
        }
      } catch {
        // Preserve existing nearbyInfo on transient network error
      }
    }
  }

  function handleCaptureGps() {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      setGpsState({
        status: "unavailable",
        lat: null,
        lng: null,
        accuracy: null,
        message:
          "Browser Geolocation API is unavailable. You can still check in with explicit outlet confirmation.",
      });
      return;
    }

    setGpsState((prev) => ({
      ...prev,
      status: "capturing",
      message: "Requesting device GPS location...",
    }));

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setGpsState({
          status: "captured",
          lat: position.coords.latitude,
          lng: position.coords.longitude,
          accuracy: Math.round(position.coords.accuracy * 10) / 10,
          message:
            "Device GPS captured. GPS assists location logging and does not conclusively confirm the shop.",
        });
      },
      (err) => {
        setGpsState({
          status: "unavailable",
          lat: null,
          lng: null,
          accuracy: null,
          message: `Device GPS unavailable (${err.message}). Location will be recorded as unverified with explicit BDM confirmation.`,
        });
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
    );
  }

  async function handleCheckIn(event) {
    event.preventDefault();
    if (!selectedCode || !explicitConfirmed) {
      return;
    }
    setCheckinBusy(true);
    setCheckinError(null);
    try {
      const payload = {
        bdmCode: activeBdm.bdmCode,
        outletCode: selectedCode,
        explicitOutletConfirmed: true,
        purpose,
        radiusMeters,
      };
      if (gpsState.status === "captured" && gpsState.lat !== null) {
        payload.checkinLat = gpsState.lat;
        payload.checkinLng = gpsState.lng;
        payload.checkinAccuracyMeters = gpsState.accuracy;
      }

      const res = await fetch("/api/visits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.ok) {
        setCheckinError({
          message: json?.error?.message || "Could not start visit.",
          existingVisitId: json?.error?.details?.existingVisitId || null,
        });
        return;
      }
      setActiveVisit(json.data);
    } catch {
      setCheckinError({
        message: "Network error while checking in. Please try again.",
        existingVisitId: null,
      });
    } finally {
      setCheckinBusy(false);
    }
  }

  const currentStep = activeVisit ? 3 : selectedCode ? 2 : 1;

  const stepHeader = (
    <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-[#203449] tracking-tight">
            Start Visit
          </h1>
          <p className="text-xs text-[#687D90]">
            {activeBdm.bdmCode} · {activeBdm.name} ({activeBdm.territory})
          </p>
        </div>
        <Link
          href="/bdm"
          className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] px-3 py-1.5 text-xs font-medium text-[#203449] hover:border-[#7FA6C3]"
        >
          Dashboard
        </Link>
      </div>

      <ol className="grid grid-cols-3 gap-2 text-[11px] sm:text-xs">
        {[
          { num: 1, label: "Select Outlet" },
          { num: 2, label: "GPS & Confirm" },
          { num: 3, label: "Checklist & Out" },
        ].map((step) => {
          const isCurrent = currentStep === step.num;
          const isDone = currentStep > step.num;
          return (
            <li
              key={step.num}
              className={`rounded-xl border px-2.5 py-2 font-semibold text-center ${
                isCurrent
                  ? "bg-[#367BA8] text-white border-[#367BA8]"
                  : isDone
                    ? "bg-[#DCEAF5] text-[#28658F] border-[#B8D2E5]"
                    : "bg-[#EDF2F7] text-[#687D90] border-[#B5C9D9]"
              }`}
            >
              {step.num}. {step.label}
            </li>
          );
        })}
      </ol>
    </section>
  );

  if (activeVisit) {
    return (
      <div className="space-y-4">
        {stepHeader}
        <LiveVisitExecutionForm
          visit={activeVisit}
          onCompleted={(completed) => {
            router.push(`/visit/${encodeURIComponent(completed.visitId)}`);
            router.refresh();
          }}
        />
      </div>
    );
  }

  const outlet = outletIntel?.outlet;

  return (
    <div className="space-y-5">
      {stepHeader}

      {/* Step 1: Explicit Outlet Selection */}
      <section className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-3.5">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
            Step 1 · Select Outlet
          </h2>
          <p className="text-xs text-[#687D90]">
            Pick from Today&apos;s Visit Plan or search by outlet code or name.
          </p>
        </div>

        {todaysBeatPlan.length > 0 && (
          <div className="space-y-1.5">
            <div className="text-xs font-medium text-[#367BA8]">
              Today&apos;s Plan:
            </div>
            <div className="flex flex-wrap gap-2">
              {todaysBeatPlan.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => selectOutlet(item.outletCode)}
                  className={`rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors ${
                    selectedCode === item.outletCode
                      ? "bg-[#367BA8] text-white border-[#367BA8] font-semibold"
                      : "bg-[#EDF2F7] text-[#203449] border-[#B5C9D9] hover:border-[#7FA6C3]"
                  }`}
                >
                  {item.outletName} ({item.outletCode})
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="relative">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              const val = e.target.value;
              setSearchQuery(val);
              if (val.trim().length < 2) {
                setSearchResults([]);
              }
            }}
            placeholder="Search any outlet by OA code or shop name..."
            aria-label="Search outlet for visit"
            className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2.5 text-sm text-[#203449] placeholder:text-[#8494A4] focus:border-[#367BA8] focus:outline-none"
          />
          {searching && (
            <span className="absolute right-3 top-2.5 text-xs text-[#687D90]">
              Searching...
            </span>
          )}
        </div>

        {searchResults.length > 0 && (
          <div className="rounded-xl border border-[#B5C9D9] divide-y divide-[#C5D5E2] bg-[#EDF2F7] max-h-56 overflow-y-auto">
            {searchResults.map((item) => (
              <button
                key={item.outletCode}
                type="button"
                onClick={() => selectOutlet(item.outletCode)}
                className="w-full text-left px-3 py-2.5 hover:bg-white flex items-center justify-between gap-2 text-xs sm:text-sm"
              >
                <div>
                  <div className="font-semibold text-[#203449]">
                    {item.outletName}{" "}
                    <span className="font-mono text-xs text-[#687D90]">
                      ({item.outletCode})
                    </span>
                  </div>
                  <div className="text-xs text-[#687D90]">
                    {item.town} · {item.outletType} · Credit: {item.creditLabel}
                  </div>
                </div>
                <span className="rounded-lg bg-[#367BA8] px-2.5 py-1 text-xs font-semibold text-white shrink-0">
                  Select
                </span>
              </button>
            ))}
          </div>
        )}

        {loadingOutlet && (
          <p className="text-xs text-[#687D90]">Loading outlet brief...</p>
        )}

        {outlet && (
          <div className="rounded-xl border border-[#B8D2E5] bg-[#DCEAF5]/60 px-3.5 py-3 space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-semibold bg-[#19344D] text-white rounded px-2 py-0.5">
                    {outlet.outletCode}
                  </span>
                  <Link
                    href={`/outlets/${encodeURIComponent(outlet.outletCode)}`}
                    className="font-semibold text-sm sm:text-base text-[#203449] hover:text-[#367BA8] hover:underline"
                  >
                    {outlet.displayName}
                  </Link>
                </div>
                <div className="text-xs text-[#687D90] mt-1 flex flex-wrap gap-x-2">
                  <span>{outlet.town}</span>
                  <span>·</span>
                  <span>{outlet.outletType}</span>
                  <span>·</span>
                  <span>Credit: {outlet.creditLabel}</span>
                  <span>·</span>
                  <span>
                    6M:{" "}
                    <strong className="text-[#203449]">
                      {formatCompactINR(outletIntel.billing.totalSixMonthValue)}
                    </strong>{" "}
                    ({outletIntel.billing.trendIndicator})
                  </span>
                </div>
              </div>
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${getStatusBadgeClass(
                  outlet.status
                )}`}
              >
                {outlet.status}
              </span>
            </div>

            {outletIntel.recommendations[0] && (
              <div className="text-xs text-[#7D5310] bg-[#FFF3DC] border border-[#F0D59E] rounded-lg px-2.5 py-1.5">
                <strong>Pre-Visit Cue:</strong>{" "}
                {outletIntel.recommendations[0].reason} —{" "}
                {outletIntel.recommendations[0].recommendation}
              </div>
            )}
          </div>
        )}
      </section>

      {/* Step 2: GPS-Assisted Location & Explicit Confirmation */}
      {outlet && (
        <form
          onSubmit={handleCheckIn}
          className="rounded-2xl border border-[#B5C9D9] bg-white p-5 space-y-4"
        >
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base sm:text-lg font-semibold text-[#203449]">
                Step 2 · GPS Location &amp; Outlet Confirmation
              </h2>
              <p className="text-xs text-[#687D90]">
                GPS assists logging and surfaces nearby outlets, but never proves the shop without BDM confirmation.
              </p>
            </div>
            <button
              type="button"
              onClick={handleCaptureGps}
              disabled={gpsState.status === "capturing"}
              className="rounded-xl bg-[#19344D] px-3.5 py-2 text-xs sm:text-sm font-semibold text-white hover:bg-[#274C69]"
            >
              {gpsState.status === "capturing"
                ? "Capturing GPS..."
                : gpsState.status === "captured"
                  ? "Refresh Device GPS"
                  : "Capture Device GPS"}
            </button>
          </div>

          {gpsState.message && (
            <div
              className={`rounded-xl border px-3.5 py-2.5 text-xs ${
                gpsState.status === "captured"
                  ? "bg-[#DCEAF5] border-[#B8D2E5] text-[#28658F]"
                  : "bg-[#EDF2F7] border-[#B5C9D9] text-[#687D90]"
              }`}
            >
              <div className="font-medium">{gpsState.message}</div>
              {gpsState.status === "captured" && (
                <div className="mt-1 font-mono text-[11px] text-[#203449]">
                  Coordinates: {gpsState.lat.toFixed(5)}, {gpsState.lng.toFixed(5)} ·
                  Accuracy: <strong>±{gpsState.accuracy}m</strong>
                </div>
              )}
            </div>
          )}

          {/* Nearby Outlets Around Selected Outlet */}
          <div className="rounded-xl border border-[#B5C9D9] bg-[#EDF2F7] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-[#203449]">
                Nearby Outlets Check
              </div>
              <div className="flex items-center gap-1 text-xs">
                <span className="text-[#687D90] mr-1">Radius:</span>
                {[100, 250, 500].map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => handleRadiusChange(r)}
                    className={`rounded-md px-2 py-0.5 font-medium border ${
                      radiusMeters === r
                        ? "bg-[#367BA8] text-white border-[#367BA8]"
                        : "bg-white text-[#687D90] border-[#B5C9D9]"
                    }`}
                  >
                    {r}m
                  </button>
                ))}
              </div>
            </div>

            {!nearbyInfo ? (
              <p className="text-xs text-[#687D90]">
                Checking nearby outlets...
              </p>
            ) : nearbyInfo.status === "outlet_gps_missing" ? (
              <p className="text-xs text-[#8C681F] bg-[#FBF3E0] border border-[#E8D4A2] rounded-lg px-3 py-2">
                {nearbyInfo.message} You can still capture device GPS and confirm below.
              </p>
            ) : (
              <>
                <p className="text-xs text-[#687D90]">{nearbyInfo.message}</p>
                {nearbyInfo.candidates?.length > 1 && (
                  <div className="divide-y divide-[#C5D5E2] border border-[#B5C9D9] rounded-lg bg-white overflow-hidden">
                    {nearbyInfo.candidates.map((cand) => (
                      <div
                        key={cand.outletCode}
                        className={`px-3 py-2 flex items-center justify-between gap-2 text-xs ${
                          cand.isTargetOutlet ? "bg-[#DCEAF5]/60" : ""
                        }`}
                      >
                        <div>
                          <span className="font-semibold text-[#203449]">
                            {cand.outletName}
                          </span>{" "}
                          <span className="font-mono text-[#687D90]">
                            ({cand.outletCode})
                          </span>
                          <div className="text-[11px] text-[#687D90]">
                            {cand.outletType} · {cand.distanceMeters}m away
                            {cand.possibleBranchNote
                              ? ` · ${cand.possibleBranchNote}`
                              : ""}
                          </div>
                        </div>
                        {cand.isTargetOutlet ? (
                          <span className="rounded bg-[#367BA8] text-white px-2 py-0.5 text-[11px] font-semibold">
                            Selected
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => selectOutlet(cand.outletCode)}
                            className="rounded border border-[#B5C9D9] bg-[#EDF2F7] px-2 py-1 text-[11px] font-semibold text-[#203449] hover:border-[#7FA6C3]"
                          >
                            Switch Here
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="checkin-purpose"
                className="block text-xs font-medium text-[#687D90] mb-1"
              >
                Visit Purpose
              </label>
              <select
                id="checkin-purpose"
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-xl border border-[#B5C9D9] bg-white px-3 py-2 text-sm text-[#203449] focus:border-[#367BA8] focus:outline-none"
              >
                {[
                  "Routine Visit",
                  "Follow Up",
                  "Order",
                  "Collection",
                  "Stock Check",
                  "Complaint",
                  "New Onboarding",
                ].map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <label className="flex items-start gap-2.5 rounded-xl border border-[#B8D2E5] bg-[#DCEAF5] p-3.5 cursor-pointer">
            <input
              type="checkbox"
              checked={explicitConfirmed}
              onChange={(e) => setExplicitConfirmed(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-[#367BA8] accent-[#367BA8]"
            />
            <span className="text-xs sm:text-sm text-[#203449]">
              <strong className="text-[#19344D]">
                BDM Outlet Confirmation (Required):
              </strong>{" "}
              I confirm I am physically at{" "}
              <span className="font-semibold">
                {outlet.displayName} ({outlet.outletCode})
              </span>{" "}
              and verified the shop signage.
            </span>
          </label>

          {checkinError && (
            <div className="rounded-xl bg-[#FCE9E9] border border-[#F1C1C1] p-3 text-xs text-[#B93E3E] space-y-1.5">
              <div className="font-medium">{checkinError.message}</div>
              {checkinError.existingVisitId && (
                <Link
                  href={`/visit/${encodeURIComponent(checkinError.existingVisitId)}`}
                  className="inline-block rounded-lg bg-[#D45D5D] px-3 py-1 text-white font-semibold hover:bg-[#B84747]"
                >
                  Open Active Visit ({checkinError.existingVisitId})
                </Link>
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={!explicitConfirmed || checkinBusy}
            className="w-full rounded-xl bg-[#367BA8] px-4 py-3 text-sm font-semibold text-white hover:bg-[#28658F] disabled:opacity-40"
          >
            {checkinBusy
              ? "Checking In..."
              : "Check In & Open Counter Checklist"}
          </button>
        </form>
      )}
    </div>
  );
}
