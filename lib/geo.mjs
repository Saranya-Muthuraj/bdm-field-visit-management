import { queryAll } from "./db.mjs";
import { haversineMeters } from "./normalize.mjs";

export const DEFAULT_NEARBY_RADIUS_METERS = 250;
export const LOW_GPS_ACCURACY_THRESHOLD_METERS = 150;

/**
 * Validate a coordinate pair without treating (0, 0) or non-numeric strings as valid.
 */
export function isValidCoordinatePair(latitude, longitude) {
  if (
    latitude === null ||
    latitude === undefined ||
    longitude === null ||
    longitude === undefined ||
    latitude === "" ||
    longitude === ""
  ) {
    return false;
  }
  const lat = Number(latitude);
  const lon = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return false;
  }
  if (lat === 0 && lon === 0) {
    return false;
  }
  return lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
}

/**
 * Identify nearby outlet candidates for GPS-assisted check-in without auto-selecting
 * or merging co-located / suspected branch outlets.
 */
export async function findNearbyOutlets({
  latitude,
  longitude,
  radiusMeters = DEFAULT_NEARBY_RADIUS_METERS,
  limit = 25,
  town = null,
} = {}) {
  const numericRadius = Number(radiusMeters);
  const effectiveRadius =
    Number.isFinite(numericRadius) && numericRadius > 0
      ? numericRadius
      : DEFAULT_NEARBY_RADIUS_METERS;

  if (!isValidCoordinatePair(latitude, longitude)) {
    return {
      status: "missing_or_invalid_gps",
      gpsLabel: "GPS unavailable or invalid",
      requiresExplicitConfirmation: true,
      confirmationLabel: "BDM-confirmed outlet required",
      conclusiveVerificationPossible: false,
      searchRadiusMeters: effectiveRadius,
      multipleCandidatesFound: false,
      candidates: [],
      message:
        "Device GPS coordinates are missing or invalid. Search and explicitly confirm the outlet manually.",
    };
  }

  const lat = Number(latitude);
  const lon = Number(longitude);

  const params = [];
  let sql = `
    SELECT
      outlet_code,
      outlet_name,
      display_name,
      town,
      outlet_type,
      status,
      latitude,
      longitude,
      shared_phone_flag,
      possible_branch_note,
      has_close_neighbor
    FROM outlets
    WHERE latitude IS NOT NULL AND longitude IS NOT NULL
  `;
  if (town && town.trim()) {
    sql += " AND LOWER(town) = LOWER(?)";
    params.push(town.trim());
  }

  const rows = await queryAll(sql, params);
  const candidates = [];

  for (const row of rows) {
    const dist = haversineMeters(lat, lon, row.latitude, row.longitude);
    if (dist <= effectiveRadius) {
      candidates.push({
        outletCode: row.outlet_code,
        outletName: row.display_name,
        rawOutletNameMissing: row.outlet_name === null,
        town: row.town,
        outletType: row.outlet_type,
        status: row.status,
        distanceMeters: Math.round(dist * 10) / 10,
        sharedPhoneFlag: Boolean(row.shared_phone_flag),
        possibleBranchNote: row.possible_branch_note,
        hasCloseNeighbor: Boolean(row.has_close_neighbor),
      });
    }
  }

  candidates.sort(
    (a, b) =>
      a.distanceMeters - b.distanceMeters ||
      a.outletCode.localeCompare(b.outletCode)
  );

  const sliced = candidates.slice(0, limit);

  return {
    status:
      sliced.length > 0 ? "candidates_found" : "no_candidates_within_radius",
    gpsLabel: "GPS-assisted location",
    requiresExplicitConfirmation: true,
    confirmationLabel: "BDM-confirmed outlet required",
    conclusiveVerificationPossible: false,
    searchRadiusMeters: effectiveRadius,
    totalMatchesWithinRadius: candidates.length,
    multipleCandidatesFound: candidates.length > 1,
    candidates: sliced,
    message:
      candidates.length > 1
        ? `Found ${candidates.length} nearby outlets within ${effectiveRadius}m. GPS alone cannot distinguish co-located shops — BDM must explicitly confirm the exact outlet.`
        : candidates.length === 1
          ? `Found 1 outlet within ${effectiveRadius}m. Explicit BDM confirmation is still required.`
          : `No geocoded outlets found within ${effectiveRadius}m (108 outlets in master data lack coordinates). Search and confirm the outlet manually.`,
  };
}

/**
 * Classify GPS status honestly for a live visit check-in.
 * Never claims GPS alone proves a visit occurred at a specific shop.
 */
export function classifyCheckinGps({
  checkinLat,
  checkinLng,
  accuracyMeters = null,
  outletLat,
  outletLng,
  confirmedOutletCode,
  radiusMeters = DEFAULT_NEARBY_RADIUS_METERS,
  nearbyCandidatesCount = 0,
}) {
  const hasExplicitConfirmation = Boolean(
    confirmedOutletCode && String(confirmedOutletCode).trim()
  );

  if (!hasExplicitConfirmation) {
    return {
      valid: false,
      gpsVerificationStatus: "missing_outlet_confirmation",
      honestLabel: "Explicit BDM outlet confirmation is required",
      distanceToOutletMeters: null,
      accuracyMeters:
        accuracyMeters !== null && Number.isFinite(Number(accuracyMeters))
          ? Number(accuracyMeters)
          : null,
      conclusive: false,
    };
  }

  const parsedAccuracy =
    accuracyMeters !== null &&
    accuracyMeters !== undefined &&
    accuracyMeters !== "" &&
    Number.isFinite(Number(accuracyMeters))
      ? Math.round(Number(accuracyMeters) * 10) / 10
      : null;

  if (!isValidCoordinatePair(checkinLat, checkinLng)) {
    return {
      valid: true,
      gpsVerificationStatus: "gps_unavailable_or_denied",
      honestLabel:
        "Unverified location (device GPS unavailable) — BDM-confirmed outlet",
      distanceToOutletMeters: null,
      accuracyMeters: parsedAccuracy,
      conclusive: false,
    };
  }

  if (!isValidCoordinatePair(outletLat, outletLng)) {
    return {
      valid: true,
      gpsVerificationStatus: "outlet_gps_missing",
      honestLabel:
        "GPS-assisted device location (outlet master coordinates missing) — BDM-confirmed outlet",
      distanceToOutletMeters: null,
      accuracyMeters: parsedAccuracy,
      conclusive: false,
    };
  }

  const distance =
    Math.round(
      haversineMeters(
        Number(checkinLat),
        Number(checkinLng),
        Number(outletLat),
        Number(outletLng)
      ) * 10
    ) / 10;

  if (
    parsedAccuracy !== null &&
    parsedAccuracy > LOW_GPS_ACCURACY_THRESHOLD_METERS
  ) {
    return {
      valid: true,
      gpsVerificationStatus: "gps_low_accuracy",
      honestLabel: `GPS-assisted location (low accuracy ±${parsedAccuracy}m) — BDM-confirmed outlet`,
      distanceToOutletMeters: distance,
      accuracyMeters: parsedAccuracy,
      conclusive: false,
    };
  }

  if (distance > radiusMeters) {
    return {
      valid: true,
      gpsVerificationStatus: "gps_outside_radius",
      honestLabel: `GPS-assisted location (${distance}m from recorded outlet pin) — BDM-confirmed outlet`,
      distanceToOutletMeters: distance,
      accuracyMeters: parsedAccuracy,
      conclusive: false,
    };
  }

  return {
    valid: true,
    gpsVerificationStatus: "gps_assisted_confirmed",
    honestLabel:
      nearbyCandidatesCount > 1
        ? "GPS-assisted location (nearby outlets present) — BDM-confirmed outlet"
        : "GPS-assisted location — BDM-confirmed outlet",
    distanceToOutletMeters: distance,
    accuracyMeters: parsedAccuracy,
    conclusive: false,
  };
}
