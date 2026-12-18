import StartVisitClient from "@/components/visit/StartVisitClient";
import { resolveActiveBdm } from "@/lib/activeBdm.mjs";
import { getBeatPlan, getTodayIsoDate } from "@/lib/beatPlan.mjs";
import { queryOne } from "@/lib/db.mjs";
import {
  DEFAULT_NEARBY_RADIUS_METERS,
  findNearbyOutlets,
  isValidCoordinatePair,
} from "@/lib/geo.mjs";
import { getOutletPreVisitIntelligence } from "@/lib/intelligence.mjs";

export const dynamic = "force-dynamic";

export default async function StartVisitPage({ searchParams }) {
  const sp = await searchParams;
  const requestedOutletCode =
    typeof sp.outletCode === "string" ? sp.outletCode.trim() : "";

  const { activeBdm } = await resolveActiveBdm();
  const planDate = getTodayIsoDate();
  const todaysBeatPlan = await getBeatPlan({
    bdmCode: activeBdm.bdmCode,
    planDate,
  });

  let initialOutletIntel = null;
  let initialNearby = null;

  if (requestedOutletCode) {
    initialOutletIntel = await getOutletPreVisitIntelligence(requestedOutletCode);
    if (initialOutletIntel) {
      const outletRow = await queryOne(
        `SELECT outlet_code, display_name, town, outlet_type, latitude, longitude
         FROM outlets WHERE outlet_code = ?`,
        [requestedOutletCode]
      );
      if (
        outletRow &&
        isValidCoordinatePair(outletRow.latitude, outletRow.longitude)
      ) {
        const nearby = await findNearbyOutlets({
          latitude: outletRow.latitude,
          longitude: outletRow.longitude,
          radiusMeters: DEFAULT_NEARBY_RADIUS_METERS,
          limit: 50,
        });
        initialNearby = {
          ...nearby,
          candidates: nearby.candidates.map((c) => ({
            ...c,
            isTargetOutlet: c.outletCode === outletRow.outlet_code,
          })),
        };
      } else {
        initialNearby = {
          status: "outlet_gps_missing",
          message:
            "Master GPS coordinates are missing for this outlet; nearby search cannot run from outlet coordinates.",
          candidates: [],
        };
      }
    }
  }

  return (
    <StartVisitClient
      key={`${activeBdm.bdmCode}-${requestedOutletCode}`}
      activeBdm={activeBdm}
      todaysBeatPlan={todaysBeatPlan}
      initialOutletIntel={initialOutletIntel}
      initialNearby={initialNearby}
    />
  );
}
