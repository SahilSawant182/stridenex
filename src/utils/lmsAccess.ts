/**
 * Utility to verify and enforce LMS Studio access based on role & subscription plans
 */
import { apiService } from "@/services/api.services";

/** Last known access (set at login from the backend's operational profile). */
function storedLmsAccess(): boolean {
  if (localStorage.getItem("has_lms_access") === "true") return true;
  return /(?:^|;\s*)has_lms_access=true(?:;|$)/.test(document.cookie);
}

export async function checkLmsAccess(emailOverride?: string | null): Promise<boolean> {
  if (typeof window === "undefined") return false;

  const role = (localStorage.getItem("role") || "").toLowerCase();
  const rolesStr = (localStorage.getItem("roles") || "").toLowerCase();

  // 1. PARTNER HAS NO PLANS: Partner users have NO plan restrictions and 100% free full authoring
  if (role.includes("partner") || rolesStr.includes("partner")) {
    localStorage.setItem("has_lms_access", "true");
    localStorage.setItem("isInstructor", "true");
    document.cookie = "has_lms_access=true; path=/";
    return true;
  }

  // 2. Administrators always have 100% full access
  try {
    const rawRoles = localStorage.getItem("roles");
    if (rawRoles) {
      const parsed = rawRoles.startsWith("[") ? JSON.parse(rawRoles) : rawRoles;
      const isAdmin = Array.isArray(parsed)
        ? parsed.some((r: string) => ["administrator", "system manager"].includes(r.toLowerCase()))
        : /administrator|system manager/i.test(rawRoles);
      if (isAdmin) {
        localStorage.setItem("has_lms_access", "true");
        localStorage.setItem("isInstructor", "true");
        document.cookie = "has_lms_access=true; path=/";
        return true;
      }
    }
  } catch {}

  // 3. For College, Industry, Mentor and other accounts: Live backend verification
  // Do NOT permanently trust stale localStorage cache
  try {
    const userEmail =
      emailOverride ||
      localStorage.getItem("user") ||
      localStorage.getItem("email") ||
      localStorage.getItem("currentUser") ||
      "";

    // Must go through apiService so the API key/secret Authorization header is sent:
    // without it the backend sees a Guest and reports has_access = false.
    let data: { message?: Record<string, unknown> } | null;
    try {
      data = await apiService.post("method/lms.lms.stride_lms.check_lms_access", { user: userEmail });
    } catch (err) {
      // A failed check is not a "no access" answer: keep the access known from login.
      console.warn("LMS access check failed; using last known access:", err);
      return storedLmsAccess();
    }

    const msg = data?.message || {};
    if (msg.has_access === undefined) return storedLmsAccess(); // unexpected reply: not a denial
    const hasAccess = Boolean(msg.has_access);
    const isInstructor = Boolean(msg.is_instructor ?? hasAccess);
    const canAccessStridenex = msg.can_access_stridenex !== undefined ? Boolean(msg.can_access_stridenex) : true;
    const canSwitchView = msg.can_switch_view !== undefined ? Boolean(msg.can_switch_view) : hasAccess;

    localStorage.setItem("can_access_stridenex", String(canAccessStridenex));
    localStorage.setItem("can_switch_view", String(canSwitchView));
    if (typeof document !== "undefined") {
      document.cookie = `can_access_stridenex=${canAccessStridenex}; path=/; max-age=86400`;
      document.cookie = `can_switch_view=${canSwitchView}; path=/; max-age=86400`;
    }

    if (hasAccess) {
      localStorage.setItem("has_lms_access", "true");
      localStorage.setItem("isInstructor", isInstructor ? "true" : "false");
      document.cookie = "has_lms_access=true; path=/";
      return true;
    } else {
      localStorage.setItem("has_lms_access", "false");
      localStorage.setItem("isInstructor", "false");
      document.cookie = "has_lms_access=false; path=/";
      return false;
    }
  } catch (err) {
    console.error("Error checking LMS access:", err);
    return storedLmsAccess();
  }
}

