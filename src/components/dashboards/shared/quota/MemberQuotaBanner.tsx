"use client";

import Link from "next/link";
import { ArrowRight, Lock, Users } from "lucide-react";
import type { MemberQuotaInfo } from "@/services/industry.services";
import {
  getMemberQuotaMessage,
  getMemberQuotaUsageLabel,
  getPlansPathForRole,
  isMemberQuotaBlocked,
} from "@/utils/memberQuota";

type Accent = "purple" | "blue" | "emerald";

const ACCENTS: Record<Accent, { icon: string; bar: string; gradient: string }> = {
  purple: { icon: "bg-purple-100 text-purple-700", bar: "bg-purple-600", gradient: "to-purple-50/40" },
  blue: { icon: "bg-blue-100 text-blue-700", bar: "bg-blue-600", gradient: "to-blue-50/40" },
  emerald: { icon: "bg-emerald-100 text-emerald-700", bar: "bg-emerald-600", gradient: "to-emerald-50/40" },
};

interface MemberQuotaBannerProps {
  quota: MemberQuotaInfo;
  role: "industry" | "college" | "mentor";
  accent: Accent;
  /** Owners/admins get the Upgrade Plan button; others are told to ask their admin. */
  canManage: boolean;
  fallbackPackageName?: string;
}

/** Plan member limit banner shown on the Members / Team tabs. */
export default function MemberQuotaBanner({
  quota,
  role,
  accent,
  canManage,
  fallbackPackageName = "Current Plan",
}: MemberQuotaBannerProps) {
  const blocked = isMemberQuotaBlocked(quota);
  const max = Number(quota.max_users) || 0;
  const styles = ACCENTS[accent];
  const percent = max > 0 ? Math.min(100, (quota.active_users / max) * 100) : 100;

  return (
    <div
      className={`flex flex-col gap-3 p-4 rounded-2xl border shadow-xs ${
        blocked ? "bg-amber-50/70 border-amber-200" : `bg-gradient-to-r from-slate-50 ${styles.gradient} border-slate-200/80`
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold text-sm ${
              blocked ? "bg-amber-100 text-amber-700" : styles.icon
            }`}
          >
            {blocked ? <Lock className="w-5 h-5" /> : <Users className="w-5 h-5" />}
          </div>
          <div>
            <div className="flex items-center gap-2">
              <p className="text-sm font-bold text-slate-900">{quota.active_package || fallbackPackageName}</p>
              {blocked && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                  {max <= 0 ? "No Member Slots" : "Quota Full"}
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500">{getMemberQuotaUsageLabel(quota)}</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          {max > 0 && (
            <div className="hidden sm:flex items-center gap-2">
              <div className="w-28 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${blocked ? "bg-amber-500" : styles.bar}`}
                  style={{ width: `${percent}%` }}
                />
              </div>
              <span className="text-xs font-semibold text-slate-600 font-mono">
                {quota.active_users}/{max}
              </span>
            </div>
          )}

          {blocked && canManage && (
            <Link
              href={getPlansPathForRole(role)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-white shadow-sm transition"
            >
              Upgrade Plan <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {blocked && (
        <p className="text-xs text-amber-800 leading-relaxed">
          {getMemberQuotaMessage(quota)}
          {!canManage && " Ask your organization admin to upgrade the plan."}
        </p>
      )}
    </div>
  );
}
