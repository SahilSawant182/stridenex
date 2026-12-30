import { NextRequest, NextResponse } from "next/server";

const BACKEND_INTERNAL_URL = (process.env.BACKEND_INTERNAL_URL || process.env.NEXT_PUBLIC_BACKEND_URL || "https://devstridenex.quantcloud.in").replace(/\/+$/, "");
const FRAPPE_SITE_NAME = process.env.FRAPPE_SITE_NAME || process.env.NEXT_PUBLIC_FRAPPE_SITE_NAME || "devstridenex.quantcloud.in";

/**
 * Ends the browser session that "Join Meet" opened on this domain. Its cookie is HttpOnly, so
 * signing out can't remove it from the page, and the next person here would join as this user.
 */
export async function DELETE(req: NextRequest) {
  const sid = req.cookies.get("sid")?.value;
  if (sid && sid !== "Guest") {
    // Best effort: the cookie below goes away whatever Frappe answers.
    await fetch(`${BACKEND_INTERNAL_URL}/api/method/logout`, {
      headers: { Host: FRAPPE_SITE_NAME, "X-Frappe-Site-Name": FRAPPE_SITE_NAME, Accept: "application/json", Cookie: `sid=${sid}` },
      cache: "no-store",
      signal: AbortSignal.timeout(4000),
    }).catch(() => undefined);
  }
  const res = new NextResponse(null, { status: 204 });
  for (const name of ["sid", "user_id", "full_name", "system_user", "user_image"]) res.cookies.set(name, "", { path: "/", maxAge: 0 });
  return res;
}
