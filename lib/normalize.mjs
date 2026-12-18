const TOWN_ALIASES = {
  chennai: "Chennai",
  madras: "Chennai",
  coimbatore: "Coimbatore",
  cbe: "Coimbatore",
  tiruchirappalli: "Tiruchirappalli",
  trichy: "Tiruchirappalli",
  madurai: "Madurai",
  mdu: "Madurai",
  thanjavur: "Thanjavur",
  tanjore: "Thanjavur",
  tirunelveli: "Tirunelveli",
  nellai: "Tirunelveli",
  tiruppur: "Tiruppur",
  tirupur: "Tiruppur",
  karur: "Karur",
  dindigul: "Dindigul",
  salem: "Salem",
  vellore: "Vellore",
  erode: "Erode",
};

const MONTH_ABBR = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  may: 5,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};

const STATUS_MAP = {
  active: "Active",
  dormant: "Dormant",
  hold: "Hold",
  inactive: "Inactive",
};

const PURPOSE_MAP = {
  "routine visit": "Routine Visit",
  routine: "Routine Visit",
  "follow up": "Follow Up",
  followup: "Follow Up",
  "new onboarding": "New Onboarding",
  collection: "Collection",
  order: "Order",
  complaint: "Complaint",
  "stock check": "Stock Check",
};

function pad2(n) {
  return String(n).padStart(2, "0");
}

function isValidCalendarDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Normalize Tamil Nadu town/territory names across casing and known aliases.
 */
export function normalizeTown(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return "Unknown";
  }
  const mapped = TOWN_ALIASES[trimmed.toLowerCase()];
  if (mapped) {
    return mapped;
  }
  return trimmed
    .toLowerCase()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Parse YYYY-MM-DD, DD/MM/YYYY, and DD-Mon-YY(YY) dates strictly into ISO YYYY-MM-DD.
 * Avoids native Date(slashString) ambiguity.
 */
export function normalizeDate(raw) {
  const value = (raw ?? "").trim();
  if (!value) {
    return null;
  }

  let match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (match) {
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new Error(`Invalid ISO date: ${value}`);
    }
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(value);
  if (match) {
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    if (!isValidCalendarDate(year, month, day)) {
      throw new Error(`Invalid DD/MM/YYYY date: ${value}`);
    }
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  match = /^(\d{2})-([A-Za-z]{3})-(\d{2}|\d{4})$/.exec(value);
  if (match) {
    const day = Number(match[1]);
    const month = MONTH_ABBR[match[2].toLowerCase()];
    const rawYear = Number(match[3]);
    const year = match[3].length === 2 ? 2000 + rawYear : rawYear;
    if (!month || !isValidCalendarDate(year, month, day)) {
      throw new Error(`Invalid DD-Mon-YY date: ${value}`);
    }
    return `${year}-${pad2(month)}-${pad2(day)}`;
  }

  throw new Error(`Unsupported date format: ${value}`);
}

/**
 * Normalize outlet status casing while mapping blanks explicitly to "Unknown".
 */
export function normalizeStatus(raw) {
  const trimmed = (raw ?? "").trim().toLowerCase();
  if (!trimmed) {
    return "Unknown";
  }
  return STATUS_MAP[trimmed] ?? trimmed.replace(/\b\w/g, (c) => c.toUpperCase());
}

/**
 * Normalize mixed credit terms ("COD", "0", "30 days", "30", "") to numeric days + display label.
 */
export function normalizeCreditDays(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return { days: null, label: "Unspecified" };
  }
  const lower = trimmed.toLowerCase();
  if (lower === "cod" || lower === "0") {
    return { days: 0, label: "COD" };
  }
  const numMatch = /^(\d+)(?:\s*days?)?$/i.exec(trimmed);
  if (numMatch) {
    const days = Number(numMatch[1]);
    return { days, label: days === 0 ? "COD" : `${days} days` };
  }
  return { days: null, label: trimmed };
}

/**
 * Normalize Indian phone numbers to 10 digits. Converts "0" placeholders and blanks to null.
 */
export function normalizePhone(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed || trimmed === "0") {
    return null;
  }
  const digits = trimmed.replace(/\D/g, "");
  if (!digits || /^0+$/.test(digits)) {
    return null;
  }
  if (digits.length === 12 && digits.startsWith("91")) {
    return digits.slice(2);
  }
  if (digits.length === 10) {
    return digits;
  }
  return digits.length >= 7 ? digits : null;
}

/**
 * Trim outlet names and provide a non-fabricated UI display label when missing.
 */
export function normalizeOutletName(raw, outletCode) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return {
      outletName: null,
      displayName: `Unnamed Outlet (${outletCode})`,
    };
  }
  return {
    outletName: trimmed,
    displayName: trimmed,
  };
}

/**
 * Parse and validate latitude/longitude pairs without inventing missing coordinates.
 */
export function normalizeCoordinates(rawLat, rawLon) {
  const latStr = (rawLat ?? "").trim();
  const lonStr = (rawLon ?? "").trim();
  if (!latStr || !lonStr) {
    return { latitude: null, longitude: null };
  }
  const latitude = Number(latStr);
  const longitude = Number(lonStr);
  if (
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    (latitude === 0 && longitude === 0) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return { latitude: null, longitude: null };
  }
  return { latitude, longitude };
}

/**
 * Normalize visit purpose casing/variants ("followup"/"Follow up", "routine"/"Routine visit").
 */
export function normalizePurpose(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return "Unspecified";
  }
  return PURPOSE_MAP[trimmed.toLowerCase()] ?? trimmed;
}

/**
 * Normalize 24-hour HH:MM check-in string; returns null when blank.
 */
export function normalizeTime(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return null;
  }
  return trimmed;
}

/**
 * Parse optional integer strings (e.g., Duration (mins)).
 */
export function normalizeNullableInt(raw) {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) {
    return null;
  }
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Haversine distance in meters between two WGS84 coordinates.
 */
export function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const toRad = (deg) => (deg * Math.PI) / 180;
  const phi1 = toRad(lat1);
  const phi2 = toRad(lat2);
  const dPhi = toRad(lat2 - lat1);
  const dLambda = toRad(lon2 - lon1);

  const a =
    Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
    Math.cos(phi1) *
      Math.cos(phi2) *
      Math.sin(dLambda / 2) *
      Math.sin(dLambda / 2);

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

/**
 * Detect historical CSV visit anomalies without altering raw values.
 */
export function detectHistoricalVisitAnomalies({
  checkInTime,
  durationMins,
  remarks,
  isCrossTerritory,
}) {
  const flags = ["unverified_gps"];

  if (checkInTime) {
    const hour = Number.parseInt(checkInTime.split(":")[0], 10);
    if (Number.isFinite(hour) && (hour < 8 || hour >= 21)) {
      flags.push("after_hours");
    }
  } else {
    flags.push("missing_checkin_time");
  }

  if (durationMins === null) {
    flags.push("missing_duration");
  } else if (
    durationMins > 0 &&
    (remarks === "shop closed" || remarks === "owner not available")
  ) {
    flags.push("closed_with_duration");
  }

  if (isCrossTerritory) {
    flags.push("cross_territory");
  }

  return flags;
}
