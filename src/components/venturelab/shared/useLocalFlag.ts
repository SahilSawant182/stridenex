"use client";

import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function read(key: string): boolean {
  try {
    return window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

/**
 * One of a fixed set of strings persisted in localStorage (per-viewer UI preference).
 * `legacy` maps an older stored value (read when the key is unset). Server renders `fallback`.
 */
export function useLocalChoice<T extends string>(
  key: string,
  options: readonly T[],
  fallback: T,
  legacy?: () => T | null,
): [T, (next: T) => void] {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    window.addEventListener("storage", l);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", l);
    };
  }, []);

  const value = useSyncExternalStore(
    subscribe,
    () => {
      try {
        const v = window.localStorage.getItem(key);
        if (v && (options as readonly string[]).includes(v)) return v as T;
        return (v === null ? legacy?.() : null) ?? fallback;
      } catch {
        return fallback;
      }
    },
    () => fallback,
  );

  const set = useCallback(
    (next: T) => {
      try {
        window.localStorage.setItem(key, next);
      } catch {
        /* ignore */
      }
      listeners.forEach((l) => l());
    },
    [key],
  );

  return [value, set];
}

/** A boolean persisted in localStorage (per-viewer UI preference). Server renders `false`. */
export function useLocalFlag(key: string): [boolean, (next: boolean) => void] {
  const subscribe = useCallback((l: () => void) => {
    listeners.add(l);
    window.addEventListener("storage", l);
    return () => {
      listeners.delete(l);
      window.removeEventListener("storage", l);
    };
  }, []);

  const value = useSyncExternalStore(subscribe, () => read(key), () => false);

  const set = useCallback(
    (next: boolean) => {
      try {
        window.localStorage.setItem(key, next ? "1" : "0");
      } catch {
        /* ignore */
      }
      listeners.forEach((l) => l());
    },
    [key],
  );

  return [value, set];
}
