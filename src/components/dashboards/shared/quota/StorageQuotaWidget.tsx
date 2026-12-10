"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AlertTriangle, ArrowRight, HardDrive, Lock } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useStorageQuota } from "@/hooks/useStorageQuota";
import {
  STORAGE_WARNING_PERCENT,
  formatStorageMb,
  getPlansPathForOrg,
  isStorageLocked,
  isStorageQuotaOwner,
} from "@/services/storageQuota.services";

type Tone = "locked" | "warning" | "ok";

const TONES: Record<Tone, { box: string; icon: string; bar: string; title: string; button: string }> = {
  locked: {
    box: "bg-red-50/80 border-red-200",
    icon: "bg-red-100 text-red-600",
    bar: "bg-red-500",
    title: "text-red-900",
    button: "bg-red-600 hover:bg-red-700 text-white",
  },
  warning: {
    box: "bg-amber-50/80 border-amber-200",
    icon: "bg-amber-100 text-amber-600",
    bar: "bg-amber-500",
    title: "text-amber-900",
    button: "bg-amber-500 hover:bg-amber-600 text-white",
  },
  ok: {
    box: "bg-white border-slate-200/80",
    icon: "bg-slate-100 text-slate-600",
    bar: "bg-emerald-500",
    title: "text-slate-900",
    button: "",
  },
};

/**
 * File Storage Usage widget for Industry / College / Mentor organizations.
 * Renders nothing for unrestricted users (Students, Admins) or while loading.
 */
export default function StorageQuotaWidget({ className = "" }: { className?: string }) {
  const { status } = useStorageQuota();
  const { currentUser } = useAuth();
  const pathname = usePathname() || "";

  if (!status?.is_restricted) return null;

  const quotaGb = status.quota_gb ?? 0;
  const percent = Math.max(0, Math.min(100, Number(status.percent_used) || 0));
  const locked = isStorageLocked(status);
  const tone: Tone = locked ? "locked" : percent >= STORAGE_WARNING_PERCENT ? "warning" : "ok";
  const styles = TONES[tone];
  const isOwner = isStorageQuotaOwner(status, currentUser);
  const plansPath = getPlansPathForOrg(status.org_type, pathname);
  const onPlansPage = /\/dashboard\/plans?\/?$/.test(pathname);

  const title =
    quotaGb <= 0
      ? "0 GB Storage Quota — File uploads and course creation are locked"
      : locked
        ? "Storage Quota Full"
        : tone === "warning"
          ? "Storage Almost Full"
          : "File Storage Usage";

  const subtitle =
    quotaGb <= 0
      ? "Your current plan does not include file storage."
      : `${formatStorageMb(status.used_mb)} of ${quotaGb} GB used${
          status.remaining_mb !== null ? ` · ${formatStorageMb(status.remaining_mb)} remaining` : ""
        }`;

  const showCta = tone !== "ok";

  return (
    <div
      className={`flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-2xl border shadow-xs ${styles.box} ${className}`}
      role={tone === "locked" ? "alert" : undefined}
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${styles.icon}`}>
          {tone === "locked" ? (
            <Lock className="w-5 h-5" />
          ) : tone === "warning" ? (
            <AlertTriangle className="w-5 h-5" />
          ) : (
            <HardDrive className="w-5 h-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-bold ${styles.title}`}>{title}</p>
          <p className="text-xs text-slate-600 mt-0.5">
            {subtitle}
            {status.org_name ? <span className="text-slate-400"> · {status.org_name}</span> : null}
          </p>
          {quotaGb > 0 && (
            <div className="flex items-center gap-2 mt-2 max-w-md">
              <div className="flex-1 h-2 bg-slate-200 rounded-full overflow-hidden">
                <div className={`h-full transition-all duration-300 ${styles.bar}`} style={{ width: `${percent}%` }} />
              </div>
              <span className="text-xs font-semibold text-slate-600 font-mono">{percent.toFixed(0)}%</span>
            </div>
          )}
          {showCta && !isOwner && (
            <p className="text-xs text-slate-600 mt-2">
              Ask your organization admin{status.admin_email ? ` (${status.admin_email})` : ""} to upgrade the plan.
            </p>
          )}
        </div>
      </div>

      {showCta && isOwner && !onPlansPage && (
        <Link
          href={plansPath}
          className={`inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-sm transition shrink-0 ${styles.button}`}
        >
          Upgrade Plan <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      )}
    </div>
  );
}
