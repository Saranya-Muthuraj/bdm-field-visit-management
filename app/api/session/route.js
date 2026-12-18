import { cookies } from "next/headers.js";
import {
  handleApiError,
  jsonError,
  jsonOk,
  parseJsonBody,
} from "../../../lib/apiHelpers.mjs";
import { queryOne } from "../../../lib/db.mjs";

const BDM_COOKIE = "bdm_demo_code";
const ROLE_COOKIE = "bdm_demo_role";
const DEFAULT_BDM_CODE = "BDM001";
const VALID_ROLES = new Set(["bdm", "management"]);

async function safeGetCookieStore() {
  try {
    return await cookies();
  } catch {
    return null;
  }
}

export async function GET(request) {
  try {
    const cookieStore = await safeGetCookieStore();
    const sp = new URL(request.url).searchParams;
    const requestedBdm =
      sp.get("bdmCode") ??
      cookieStore?.get(BDM_COOKIE)?.value ??
      DEFAULT_BDM_CODE;
    const requestedRole =
      sp.get("role") ??
      cookieStore?.get(ROLE_COOKIE)?.value ??
      "bdm";

    const role = VALID_ROLES.has(requestedRole) ? requestedRole : "bdm";

    let bdm = await queryOne(
      `SELECT bdm_code, name, territory FROM bdms WHERE bdm_code = ?`,
      [requestedBdm]
    );
    if (!bdm) {
      bdm = await queryOne(
        `SELECT bdm_code, name, territory FROM bdms ORDER BY bdm_code ASC LIMIT 1`
      );
    }

    return jsonOk({
      isDemoSession: true,
      role,
      bdmCode: bdm?.bdm_code ?? DEFAULT_BDM_CODE,
      bdmName: bdm?.name ?? null,
      territory: bdm?.territory ?? null,
      sessionNote:
        "Local demo persona selector without authentication. Defaults to BDM001 unless switched.",
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(request) {
  try {
    const body = await parseJsonBody(request);
    const cookieStore = await safeGetCookieStore();

    const nextRole = body.role ? String(body.role).trim() : null;
    if (nextRole && !VALID_ROLES.has(nextRole)) {
      return jsonError(
        "role must be 'bdm' or 'management'.",
        "INVALID_INPUT",
        400
      );
    }

    let bdm = null;
    if (body.bdmCode !== undefined) {
      const code = String(body.bdmCode).trim();
      bdm = await queryOne(
        `SELECT bdm_code, name, territory FROM bdms WHERE bdm_code = ?`,
        [code]
      );
      if (!bdm) {
        return jsonError(`Unknown BDM code: ${code}`, "NOT_FOUND", 404);
      }
      cookieStore?.set(BDM_COOKIE, bdm.bdm_code, {
        path: "/",
        sameSite: "lax",
        httpOnly: true,
      });
    }

    if (nextRole) {
      cookieStore?.set(ROLE_COOKIE, nextRole, {
        path: "/",
        sameSite: "lax",
        httpOnly: true,
      });
    }

    const activeCode =
      bdm?.bdm_code ?? cookieStore?.get(BDM_COOKIE)?.value ?? DEFAULT_BDM_CODE;
    const activeRole =
      nextRole ?? cookieStore?.get(ROLE_COOKIE)?.value ?? "bdm";

    if (!bdm) {
      bdm = await queryOne(
        `SELECT bdm_code, name, territory FROM bdms WHERE bdm_code = ?`,
        [activeCode]
      );
    }

    return jsonOk({
      isDemoSession: true,
      role: activeRole,
      bdmCode: bdm?.bdm_code ?? activeCode,
      bdmName: bdm?.name ?? null,
      territory: bdm?.territory ?? null,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
