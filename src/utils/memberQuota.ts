import type { MemberQuotaInfo } from "@/services/industry.services";

/*
 * Team member limit (Billing Package `no_of_users`) helpers.
 * `max_users === 0` means 0 members are allowed — it is never "unlimited".
 */

/** True when no more members can be added or re-activated. */
export function isMemberQuotaBlocked(quota: MemberQuotaInfo | null | undefined): boolean {
  if (!quota) return false;
  const max = Number(quota.max_users) || 0;
  return quota.is_locked || !quota.can_add_more || quota.active_users >= max;
}

/** Message explaining why adding/activating members is blocked. */
export function getMemberQuotaMessage(quota: MemberQuotaInfo | null | undefined): string {
  if (!quota) return "";
  if (quota.quota_message) return quota.quota_message;
  const max = Number(quota.max_users) || 0;
  if (max <= 0) return "Your current plan allows 0 team members. Upgrade your plan to add members.";
  return `Plan member limit reached (${quota.active_users}/${max} active). Deactivate an active member or upgrade your plan.`;
}

/** e.g. "2 / 3 active members" or "0 members allowed". */
export function getMemberQuotaUsageLabel(quota: MemberQuotaInfo): string {
  const max = Number(quota.max_users) || 0;
  if (max <= 0) return "0 members allowed on your plan";
  return `${quota.active_users} / ${max} active members`;
}

/** Recompute the quota locally after a member was activated/deactivated. */
export function applyMemberToggleToQuota(
  prev: MemberQuotaInfo | null,
  isNowActive: boolean
): MemberQuotaInfo | null {
  if (!prev) return prev;
  const max = Number(prev.max_users) || 0;
  const activeUsers = isNowActive ? prev.active_users + 1 : Math.max(0, prev.active_users - 1);
  const isLocked = activeUsers >= max;
  return {
    ...prev,
    active_users: activeUsers,
    remaining_users: Math.max(0, max - activeUsers),
    can_add_more: !isLocked,
    is_locked: isLocked,
    // The backend message describes the old counts; let the UI derive a fresh one.
    quota_message: isLocked ? "" : prev.quota_message,
  };
}

/** Plans page for the members tab's dashboard. */
export function getPlansPathForRole(role: "industry" | "college" | "mentor"): string {
  return `/${role}/dashboard/plans`;
}
