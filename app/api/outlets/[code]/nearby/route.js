import {
  handleApiError,
  jsonError,
  jsonOk,
  parsePositiveFloat,
} from "../../../../../lib/apiHelpers.mjs";
import { queryOne } from "../../../../../lib/db.mjs";
import {
  DEFAULT_NEARBY_RADIUS_METERS,
  findNearbyOutlets,
  isValidCoordinatePair,
} from "../../../../../lib/geo.mjs";

export async function GET(request, { params }) {
  try {
    const { code } = await params;
    const outletCode = (code ?? "").trim();

    const outlet = await queryOne(
      `SELECT outlet_code, display_name, town, outlet_type, latitude, longitude
       FROM outlets
       WHERE outlet_code = ?`,
      [outletCode]
    );
    if (!outlet) {
      return jsonError(`Outlet not found: ${outletCode}`, "NOT_FOUND", 404);
    }

    const radiusMeters = parsePositiveFloat(
      new URL(request.url).searchParams.get("radius"),
      DEFAULT_NEARBY_RADIUS_METERS,
      50000
    );

    if (!isValidCoordinatePair(outlet.latitude, outlet.longitude)) {
      return jsonOk({
        targetOutlet: {
          outletCode: outlet.outlet_code,
          outletName: outlet.display_name,
          town: outlet.town,
          outletType: outlet.outlet_type,
          hasGps: false,
        },
        status: "outlet_gps_missing",
        searchRadiusMeters: radiusMeters,
        requiresExplicitConfirmation: true,
        conclusiveVerificationPossible: false,
        candidates: [],
        message:
          "Master GPS coordinates are missing for this outlet; nearby search cannot run from outlet coordinates.",
      });
    }

    const nearby = await findNearbyOutlets({
      latitude: outlet.latitude,
      longitude: outlet.longitude,
      radiusMeters,
      limit: 50,
    });

    return jsonOk({
      targetOutlet: {
        outletCode: outlet.outlet_code,
        outletName: outlet.display_name,
        town: outlet.town,
        outletType: outlet.outlet_type,
        hasGps: true,
      },
      ...nearby,
      candidates: nearby.candidates.map((c) => ({
        ...c,
        isTargetOutlet: c.outletCode === outlet.outlet_code,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
