export function formatINR(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "—";
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number(value));
}

export function formatCompactINR(value) {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) {
    return "—";
  }
  const num = Number(value);
  if (num >= 10000000) {
    return `₹${(num / 10000000).toFixed(2)} Cr`;
  }
  if (num >= 100000) {
    return `₹${(num / 100000).toFixed(2)} L`;
  }
  return formatINR(num);
}

export function getStatusBadgeClass(status) {
  switch (status) {
    case "Active":
      return "bg-[#E2F3EA] text-[#27845D] border-[#B8DEC9]";
    case "Dormant":
      return "bg-[#FFF3DC] text-[#9E6B18] border-[#F0D59E]";
    case "Hold":
      return "bg-[#FCE5E5] text-[#C94F4F] border-[#F3C5C5]";
    case "Inactive":
      return "bg-[#E9EDF1] text-[#687D90] border-[#D9E2EA]";
    default:
      return "bg-[#E9EDF1] text-[#687D90] border-[#D9E2EA]";
  }
}

export function formatGpsStatusMeta(status) {
  switch (status) {
    case "gps_assisted_confirmed":
      return {
        label: "GPS-assisted location · BDM-confirmed outlet",
        tone: "bg-[#DCEAF5] text-[#28658F] border-[#B8D2E5]",
      };
    case "gps_low_accuracy":
      return {
        label: "GPS-assisted (low accuracy) · BDM-confirmed outlet",
        tone: "bg-[#FFF3DC] text-[#9E6B18] border-[#F0D59E]",
      };
    case "gps_outside_radius":
      return {
        label: "GPS outside outlet pin radius · BDM-confirmed outlet",
        tone: "bg-[#FFF3DC] text-[#9E6B18] border-[#F0D59E]",
      };
    case "outlet_gps_missing":
      return {
        label: "Device GPS recorded (outlet pin missing) · BDM-confirmed",
        tone: "bg-[#FBF3E0] text-[#B58A32] border-[#E8D4A2]",
      };
    case "gps_unavailable_or_denied":
      return {
        label: "Unverified location (GPS unavailable) · BDM-confirmed outlet",
        tone: "bg-[#EDF2F7] text-[#687D90] border-[#D9E2EA]",
      };
    case "unverified_historical":
    default:
      return {
        label: "Unverified historical CSV (no GPS in source)",
        tone: "bg-[#EDF2F7] text-[#687D90] border-[#D9E2EA]",
      };
  }
}

export const CANONICAL_TOWNS = [
  "Chennai",
  "Coimbatore",
  "Dindigul",
  "Erode",
  "Karur",
  "Madurai",
  "Salem",
  "Thanjavur",
  "Tiruchirappalli",
  "Tirunelveli",
  "Tiruppur",
  "Vellore",
];

export const OUTLET_TYPES = [
  "General Trade",
  "Mobile Specialist",
  "Premium Reseller",
  "Multi-Yard",
];

export const OUTLET_STATUSES = [
  "Active",
  "Dormant",
  "Hold",
  "Inactive",
  "Unknown",
];
