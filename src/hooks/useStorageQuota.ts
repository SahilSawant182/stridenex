"use client";

import { useCallback, useEffect, useState } from "react";
import {
  StorageQuotaStatus,
  getCachedStorageQuota,
  loadStorageQuota,
  subscribeStorageQuota,
} from "@/services/storageQuota.services";

interface UseStorageQuotaResult {
  status: StorageQuotaStatus | null;
  loading: boolean;
  /** Refetch from the backend, ignoring the cache. */
  refresh: () => Promise<StorageQuotaStatus | null>;
}

/**
 * Shared file-storage quota status for the logged-in user's organization.
 * All components using this hook share one cached request.
 */
export function useStorageQuota(): UseStorageQuotaResult {
  const [status, setStatus] = useState<StorageQuotaStatus | null>(() => getCachedStorageQuota());
  const [loading, setLoading] = useState<boolean>(() => getCachedStorageQuota() === null);

  useEffect(() => {
    let active = true;
    const unsubscribe = subscribeStorageQuota((s) => {
      if (active) setStatus(s);
    });
    loadStorageQuota().then((s) => {
      if (!active) return;
      setStatus(s);
      setLoading(false);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const refresh = useCallback(() => loadStorageQuota(true), []);

  return { status, loading, refresh };
}

export default useStorageQuota;
