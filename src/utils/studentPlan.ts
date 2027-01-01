"use client";

import { getUserSubscriptionDashboard } from "@/services/common.services";
import { useEffect, useSyncExternalStore } from "react";

/**
 * Checks whether the student has an active paid subscription plan.
 */
export const isStudentPlanActive = (dashboardData: any): boolean => {
  if (!dashboardData) return false;

  // 1. Check active_subscription
  if (
    dashboardData.active_subscription &&
    dashboardData.active_subscription.is_active !== false &&
    String(dashboardData.active_subscription.payment_status || "").toLowerCase() !== "unpaid" &&
    String(dashboardData.active_subscription.payment_status || "").toLowerCase() !== "failed"
  ) {
    return true;
  }

  // 2. Check summary active_subscription
  if (
    dashboardData.summary?.active_subscription === true &&
    dashboardData.summary?.current_package &&
    !String(dashboardData.summary.current_package).toLowerCase().includes("free")
  ) {
    return true;
  }

  // 3. Check history for paid & active packages
  if (Array.isArray(dashboardData.history)) {
    const hasPaidActiveInHistory = dashboardData.history.some(
      (item: any) =>
        item.is_active !== false &&
        String(item.payment_status || "").toLowerCase() === "paid"
    );
    if (hasPaidActiveInHistory) return true;
  }

  return false;
};

/**
 * The plan status confirmed by the server, kept in memory only. It must never be read from
 * localStorage, sessionStorage or a window event: the student can change those from the console.
 */
let verified: { session: string | null; isActive: boolean } | null = null;
let pending: { session: string | null; request: Promise<boolean> } | null = null;
const listeners = new Set<() => void>();

/** The login a status belongs to, so the next user in the same tab doesn't inherit it. */
const currentSession = () => (typeof window === "undefined" ? null : localStorage.getItem("apiKey"));

const getStatus = (): boolean | null =>
  verified && verified.session === currentSession() ? verified.isActive : null;

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

/** Shares a plan status just received from the server with every useStudentPlan(). */
export const setStudentPlanStatus = (isActive: boolean) => {
  verified = { session: currentSession(), isActive };
  listeners.forEach(listener => listener());
};

/** Asks the server for the plan status. A failed request counts as no plan. */
export const fetchStudentPlanStatus = (): Promise<boolean> => {
  const session = currentSession();
  if (pending?.session === session) return pending.request;

  const request = (async () => {
    let isActive = false;
    try {
      isActive = isStudentPlanActive(await getUserSubscriptionDashboard());
    } catch (err) {
      console.error("Error fetching student plan status:", err);
    }
    if (session === currentSession()) setStudentPlanStatus(isActive);
    return isActive;
  })();
  pending = { session, request };
  request.finally(() => {
    if (pending?.request === request) pending = null;
  });
  return request;
};

/**
 * The student's plan status: null (loading) until the server has answered.
 * Only `hasActivePlan === true` may unlock anything.
 */
export function useStudentPlan() {
  const hasActivePlan = useSyncExternalStore(subscribe, getStatus, () => null);

  useEffect(() => {
    // Left behind by earlier versions, which trusted it
    localStorage.removeItem("has_active_student_plan");
    fetchStudentPlanStatus();
  }, []);

  return { hasActivePlan, loading: hasActivePlan === null };
}
