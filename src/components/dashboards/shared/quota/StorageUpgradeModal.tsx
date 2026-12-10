"use client";

import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { usePathname, useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, HardDrive, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useStorageQuota } from "@/hooks/useStorageQuota";
import {
  STORAGE_UPGRADE_EVENT,
  StorageUpgradeEventDetail,
  formatStorageMb,
  getPlansPathForOrg,
  isStorageQuotaOwner,
} from "@/services/storageQuota.services";

/**
 * Listens for storage-quota rejections (raised by the upload service layer)
 * and shows an Upgrade Plan modal. Mount once per Industry / College / Mentor dashboard.
 */
export default function StorageUpgradeModal() {
  const [message, setMessage] = useState<string | null>(null);
  // false during SSR/hydration, true on the client: the portal needs document.body.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false
  );
  const { status } = useStorageQuota();
  const { currentUser } = useAuth();
  const router = useRouter();
  const pathname = usePathname() || "";

  useEffect(() => {
    const onUpgrade = (e: Event) => {
      const detail = (e as CustomEvent<StorageUpgradeEventDetail>).detail;
      setMessage(detail?.message || "Your organization's file storage quota has been reached.");
    };
    window.addEventListener(STORAGE_UPGRADE_EVENT, onUpgrade);
    return () => window.removeEventListener(STORAGE_UPGRADE_EVENT, onUpgrade);
  }, []);

  useEffect(() => {
    if (!message) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMessage(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [message]);

  if (!mounted) return null;

  const close = () => setMessage(null);
  const isOwner = isStorageQuotaOwner(status, currentUser);
  const plansPath = getPlansPathForOrg(status?.org_type ?? null, pathname);
  const quotaGb = status?.quota_gb ?? null;

  return createPortal(
    <AnimatePresence>
      {message && (
        <div className="fixed inset-0 z-[99999] flex items-center justify-center p-4 sm:p-6">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 bg-slate-900/60 backdrop-blur-sm"
            onClick={close}
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="storage-upgrade-title"
            initial={{ opacity: 0, scale: 0.95, y: 15 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 15 }}
            transition={{ type: "spring", bounce: 0, duration: 0.35 }}
            className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden relative z-10 border border-slate-100"
          >
            <button
              type="button"
              onClick={close}
              className="absolute top-4 right-4 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>

            <div className="pt-8 px-6 pb-2 text-center flex flex-col items-center">
              <div className="w-16 h-16 rounded-2xl bg-red-50 text-red-600 flex items-center justify-center mb-4">
                <HardDrive className="w-8 h-8" />
              </div>
              <h2 id="storage-upgrade-title" className="text-xl font-bold text-slate-900 tracking-tight">
                File Storage Limit Reached
              </h2>
              <p className="mt-2 text-sm text-slate-600 max-w-sm leading-relaxed">{message}</p>
              {status?.is_restricted && quotaGb !== null && quotaGb > 0 && (
                <p className="mt-3 text-xs font-semibold text-slate-500">
                  {formatStorageMb(status.used_mb)} of {quotaGb} GB used
                </p>
              )}
              {!isOwner && (
                <p className="mt-3 text-xs text-slate-500">
                  Ask your organization admin{status?.admin_email ? ` (${status.admin_email})` : ""} to upgrade the plan.
                </p>
              )}
            </div>

            <div className="p-6 pt-4 flex flex-col gap-2.5">
              {isOwner && (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    router.push(plansPath);
                  }}
                  className="w-full flex items-center justify-center gap-2 py-3 px-5 bg-orange-500 hover:bg-orange-600 text-white font-semibold rounded-xl transition shadow-md shadow-orange-500/20 text-sm"
                >
                  <span>Upgrade Plan</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={close}
                className="w-full py-2.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition"
              >
                {isOwner ? "Maybe Later" : "Close"}
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}
