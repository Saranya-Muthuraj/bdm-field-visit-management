/**
 * Shared JSON response and request-parsing helpers for API Route Handlers.
 * Avoids exposing internal database details or filesystem paths.
 */

export function jsonOk(data, status = 200, meta = undefined) {
  const payload = meta ? { ok: true, data, meta } : { ok: true, data };
  return Response.json(payload, { status });
}

export function jsonError(message, code = "BAD_REQUEST", status = 400, details = undefined) {
  const error = details ? { code, message, details } : { code, message };
  return Response.json({ ok: false, error }, { status });
}

export function handleApiError(err) {
  if (err && typeof err.code === "string") {
    switch (err.code) {
      case "INVALID_INPUT":
      case "INVALID_JSON":
      case "MISSING_CONFIRMATION":
      case "UNSUPPORTED_CHECKLIST_TYPE":
        return jsonError(err.message, err.code, 400);
      case "NOT_FOUND":
        return jsonError(err.message, err.code, 404);
      case "DUPLICATE_BEAT_PLAN_ITEM":
      case "ACTIVE_VISIT_EXISTS":
      case "VISIT_ALREADY_COMPLETED":
      case "HISTORICAL_VISIT_IMMUTABLE":
        return jsonError(err.message, err.code, 409, err.details);
      default:
        break;
    }
  }

  console.error("API error:", err);
  return jsonError(
    "An unexpected server error occurred.",
    "INTERNAL_ERROR",
    500
  );
}

export async function parseJsonBody(request) {
  let rawText;
  try {
    rawText = await request.text();
  } catch {
    const err = new Error("Unable to read request body.");
    err.code = "INVALID_JSON";
    throw err;
  }

  if (!rawText || !rawText.trim()) {
    return {};
  }

  try {
    const parsed = JSON.parse(rawText);
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      const err = new Error("Request body must be a JSON object.");
      err.code = "INVALID_JSON";
      throw err;
    }
    return parsed;
  } catch (e) {
    if (e.code === "INVALID_JSON") {
      throw e;
    }
    const err = new Error("Malformed JSON request body.");
    err.code = "INVALID_JSON";
    throw err;
  }
}

export function makeDomainError(message, code, details = undefined) {
  const err = new Error(message);
  err.code = code;
  if (details !== undefined) {
    err.details = details;
  }
  return err;
}

export function parsePositiveInt(raw, defaultValue, maxValue = 100) {
  if (raw === null || raw === undefined || raw === "") {
    return defaultValue;
  }
  const str = String(raw).trim();
  if (!/^\d+$/.test(str)) {
    throw makeDomainError(`Invalid integer parameter: ${raw}`, "INVALID_INPUT");
  }
  const num = Number.parseInt(str, 10);
  if (num < 1 || num > maxValue) {
    throw makeDomainError(
      `Parameter must be between 1 and ${maxValue}.`,
      "INVALID_INPUT"
    );
  }
  return num;
}

export function parsePositiveFloat(raw, defaultValue, maxValue = 50000) {
  if (raw === null || raw === undefined || raw === "") {
    return defaultValue;
  }
  const num = Number(String(raw).trim());
  if (!Number.isFinite(num) || num <= 0 || num > maxValue) {
    throw makeDomainError(
      `Parameter must be a positive number up to ${maxValue}.`,
      "INVALID_INPUT"
    );
  }
  return num;
}
