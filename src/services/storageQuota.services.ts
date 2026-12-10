/*
 * Storage quota (file storage per organization) for Industry / College / Mentor accounts.
 *
 * Backend: stridenex_app.storage_quota.get_storage_quota_status
 *   - is_restricted = false for Students & Admins → no banner, no upload restrictions.
 *   - quota_gb = 0 → no file uploads and no course creation allowed.
 *
 * This module keeps one shared, cached copy of the status so every component
 * (dashboard widget, upload guard, plans page) reads the same numbers, and
 * exposes an event used to open the "Upgrade Plan" modal from non-React code
 * (e.g. the upload service layer).
 */
import { apiService } from "@/services/api.services";
import { serverMessage } from "@/services/frappe";

export type StorageOrgType = "Industry list" | "College" | "Mentor" | null;

export interface StorageQuotaStatus {
  is_restricted: boolean;
  org_type: StorageOrgType;
  org_name: string | null;
  admin_email: string | null;
  quota_gb: number | null;
  quota_mb: number | null;
  used_bytes: number;
  used_mb: number;
  remaining_mb: number | null;
  percent_used: number;
  can_upload: boolean;
  can_create_course: boolean;
}

const STORAGE_QUOTA_ENDPOINT = "method/stridenex_app.storage_quota.get_storage_quota_status";
const BYTES_PER_GB = 1024 * 1024 * 1024;
/** How long a fetched status is reused before the guard refetches it. */
const CACHE_TTL_MS = 60 * 1000;
export const STORAGE_WARNING_PERCENT = 80;

const toNumber = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};

function normalizeStatus(raw: unknown): StorageQuotaStatus {
  const r = (raw ?? {}) as Record<string, unknown>;
  return {
    is_restricted: Boolean(r.is_restricted),
    org_type: (r.org_type as StorageOrgType) ?? null,
    org_name: (r.org_name as string) ?? null,
    admin_email: (r.admin_email as string) ?? null,
    quota_gb: toNumber(r.quota_gb),
    quota_mb: toNumber(r.quota_mb),
    used_bytes: toNumber(r.used_bytes) ?? 0,
    used_mb: toNumber(r.used_mb) ?? 0,
    remaining_mb: toNumber(r.remaining_mb),
    percent_used: toNumber(r.percent_used) ?? 0,
    can_upload: Boolean(r.can_upload),
    can_create_course: Boolean(r.can_create_course),
  };
}

export async function getStorageQuotaStatus(): Promise<StorageQuotaStatus> {
  const res = await apiService.get(STORAGE_QUOTA_ENDPOINT);
  return normalizeStatus(res?.message ?? res?.data ?? res);
}

/* ------------------------------------------------------------------ */
/* Shared cache + subscribers                                          */
/* ------------------------------------------------------------------ */

let cached: StorageQuotaStatus | null = null;
let cachedAt = 0;
let inflight: Promise<StorageQuotaStatus | null> | null = null;
const listeners = new Set<(s: StorageQuotaStatus | null) => void>();

export function getCachedStorageQuota(): StorageQuotaStatus | null {
  return cached;
}

export function subscribeStorageQuota(fn: (s: StorageQuotaStatus | null) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/**
 * Load the quota status, reusing a fresh cached copy unless `force` is set.
 * Resolves to null when the status cannot be loaded (callers must then fall
 * back to the backend's own enforcement rather than block the user).
 */
export function loadStorageQuota(force = false): Promise<StorageQuotaStatus | null> {
  if (!force && cached && Date.now() - cachedAt < CACHE_TTL_MS) return Promise.resolve(cached);
  if (inflight) return inflight;
  inflight = getStorageQuotaStatus()
    .then((status) => {
      cached = status;
      cachedAt = Date.now();
      listeners.forEach((fn) => fn(status));
      return status;
    })
    .catch((err) => {
      console.warn("Failed to load storage quota status:", err);
      return cached;
    })
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

/** Refresh the shared status in the background (e.g. after a successful upload). */
export function refreshStorageQuota(): void {
  if (typeof window === "undefined") return;
  void loadStorageQuota(true);
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

/** Format megabytes as "x.xx GB" when >= 1024 MB, otherwise "x MB". */
export function formatStorageMb(mb: number | null | undefined): string {
  const value = Number(mb) || 0;
  if (value >= 1024) {
    const gb = value / 1024;
    return `${gb.toFixed(gb >= 10 ? 1 : 2).replace(/\.?0+$/, "")} GB`;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1).replace(/\.0$/, "")} MB`;
}

export function formatBytes(bytes: number): string {
  return formatStorageMb(bytes / (1024 * 1024));
}

/** Whether no more uploads are possible at all (0 GB plan, or quota full). */
export function isStorageLocked(status: StorageQuotaStatus | null): boolean {
  if (!status?.is_restricted) return false;
  return (status.quota_gb ?? 0) <= 0 || !status.can_upload;
}

/** Plans page for the organization the quota belongs to. */
export function getPlansPathForOrg(orgType: StorageOrgType, fallbackPathname?: string): string {
  if (orgType === "Industry list") return "/industry/dashboard/plans";
  if (orgType === "College") return "/college/dashboard/plans";
  if (orgType === "Mentor") return "/mentor/dashboard/plans";
  if (fallbackPathname?.startsWith("/college")) return "/college/dashboard/plans";
  if (fallbackPathname?.startsWith("/mentor")) return "/mentor/dashboard/plans";
  return "/industry/dashboard/plans";
}

/** Org owners can buy a plan; other members must ask their organization admin. */
export function isStorageQuotaOwner(status: StorageQuotaStatus | null, currentUser?: string | null): boolean {
  const admin = (status?.admin_email || "").trim().toLowerCase();
  const me = (currentUser || "").trim().toLowerCase();
  // When the backend does not name an admin we cannot tell, so show the CTA.
  if (!admin) return true;
  return !!me && admin === me;
}

/**
 * Returns a reason message when uploading `files` would exceed the quota,
 * or null when the upload may proceed.
 */
export function checkFilesAgainstQuota(
  status: StorageQuotaStatus | null,
  files: File[]
): string | null {
  if (!status?.is_restricted) return null;

  const quotaGb = status.quota_gb ?? 0;
  if (quotaGb <= 0) {
    return "Your organization's plan includes 0 GB file storage. File uploads and course creation are locked — upgrade your plan to upload files.";
  }
  if (!status.can_upload) {
    return "Your organization's file storage quota is full. Upgrade your plan or remove unused files to upload more.";
  }

  const incoming = files.reduce((sum, f) => sum + (f?.size || 0), 0);
  const limitBytes = quotaGb * BYTES_PER_GB;
  if (status.used_bytes + incoming > limitBytes) {
    const remaining = Math.max(0, limitBytes - status.used_bytes);
    return `This upload (${formatBytes(incoming)}) exceeds your remaining file storage (${formatBytes(remaining)} of ${quotaGb} GB). Upgrade your plan to upload more files.`;
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Upgrade modal event bus                                              */
/* ------------------------------------------------------------------ */

export const STORAGE_UPGRADE_EVENT = "stridenex:storage-quota-upgrade";

export interface StorageUpgradeEventDetail {
  message: string;
}

export function openStorageUpgradeModal(message: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(
    new CustomEvent<StorageUpgradeEventDetail>(STORAGE_UPGRADE_EVENT, { detail: { message } })
  );
}

export class StorageQuotaError extends Error {
  readonly isStorageQuotaError = true;
  constructor(message: string) {
    super(message);
    this.name = "StorageQuotaError";
  }
}

export function isStorageQuotaError(err: unknown): err is StorageQuotaError {
  return !!err && typeof err === "object" && (err as { isStorageQuotaError?: boolean }).isStorageQuotaError === true;
}

/** Collect the File objects inside a FormData body (deduplicated). */
export function filesInFormData(data: FormData): File[] {
  const seen = new Set<File>();
  data.forEach((value) => {
    if (typeof File !== "undefined" && value instanceof File) seen.add(value);
  });
  return Array.from(seen);
}

/**
 * Pre-upload check. Opens the Upgrade Plan modal and throws a StorageQuotaError
 * when the files would not fit; no-op for unrestricted users (Students, Admins)
 * or when the status cannot be loaded (the backend still enforces the quota).
 */
export async function assertStorageAvailable(files: File[]): Promise<void> {
  if (typeof window === "undefined" || files.length === 0) return;
  const status = await loadStorageQuota();
  const reason = checkFilesAgainstQuota(status, files);
  if (reason) {
    openStorageUpgradeModal(reason);
    throw new StorageQuotaError(reason);
  }
}

const QUOTA_ERROR_PATTERN = /storage|quota/i;

/**
 * If an upload failed because of the backend storage quota (a ValidationError
 * mentioning "storage" or "quota"), return the backend's message.
 */
export function getStorageErrorMessage(err: unknown): string | null {
  if (!err) return null;
  const e = err as {
    message?: string;
    data?: Record<string, unknown>;
    response?: { data?: Record<string, unknown> };
  };
  const body = e.response?.data ?? e.data;
  const candidates: (string | null | undefined)[] = [];

  if (body) {
    candidates.push(serverMessage(typeof body._server_messages === "string" ? body._server_messages : undefined));
    if (typeof body.exception === "string") {
      const idx = body.exception.indexOf(":");
      candidates.push(idx !== -1 ? body.exception.slice(idx + 1).trim() : body.exception);
    }
    const msg = body.message as unknown;
    if (typeof msg === "string") candidates.push(msg);
    else if (msg && typeof (msg as { message?: unknown }).message === "string") {
      candidates.push((msg as { message: string }).message);
    }
  }
  candidates.push(e.message);

  // The backend raises a ValidationError; its text is what identifies a quota rejection.
  for (const c of candidates) {
    if (c && QUOTA_ERROR_PATTERN.test(c)) return c.replace(/<[^>]*>/g, "").trim();
  }
  return null;
}

/**
 * Inspect a failed upload; when it was rejected for storage quota, open the
 * Upgrade Plan modal with the backend's exact message and refresh the status.
 * Returns true when the error was a storage quota error.
 */
export function handleStorageUploadError(err: unknown): boolean {
  if (isStorageQuotaError(err)) return true; // modal already shown by the pre-check
  const message = getStorageErrorMessage(err);
  if (!message) return false;
  openStorageUpgradeModal(message);
  refreshStorageQuota();
  return true;
}

/** Wrap an upload: quota pre-check, backend quota error handling, status refresh on success. */
export async function withStorageQuotaGuard<T>(files: File[], upload: () => Promise<T>): Promise<T> {
  if (files.length === 0) return upload();
  await assertStorageAvailable(files);
  try {
    const result = await upload();
    refreshStorageQuota();
    return result;
  } catch (err) {
    handleStorageUploadError(err);
    throw err;
  }
}
