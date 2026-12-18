import { cookies } from "next/headers";
import { listBdms } from "./queries.mjs";

/**
 * Resolve the currently selected demo BDM from request cookies.
 */
export async function resolveActiveBdm() {
  const bdms = await listBdms();
  let cookieBdm = null;
  try {
    const cookieStore = await cookies();
    cookieBdm = cookieStore.get("bdm_demo_code")?.value ?? null;
  } catch {
    cookieBdm = null;
  }

  const activeBdm =
    bdms.find((b) => b.bdmCode === cookieBdm) ??
    bdms[0] ?? {
      bdmCode: "BDM001",
      name: "Sundar R",
      territory: "Chennai",
    };

  return { bdms, activeBdm };
}
