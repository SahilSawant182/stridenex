"use client";

import { format, isValid, parseISO } from "date-fns";
import { AlertTriangle, BadgeCheck, CalendarClock, Clock, Hourglass, PauseCircle, XCircle, type LucideIcon } from "lucide-react";
import type { ReviewBooking } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";

/** ₹1,500 / Free */
export const feeLabel = (fee: number) => (fee > 0 ? `₹${fee.toLocaleString("en-IN")}` : "Free");

/** "14:30:00" → "2:30 PM" */
export function timeLabel(time: string): string {
  const [h, m] = time.split(":").map(Number);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return time;
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const slotTimeLabel = (s: { from_time: string; to_time: string }) => [s.from_time, s.to_time].filter(Boolean).map(timeLabel).join(" – ");

export function dayLabel(iso: string | null, pattern = "EEE, d MMM yyyy"): string {
  const d = iso ? parseISO(iso.slice(0, 10)) : null;
  return d && isValid(d) ? format(d, pattern) : "";
}

/** "Mon, 5 Jan 2026 · 2:00 PM – 3:00 PM" */
export const slotLabel = (b: Pick<ReviewBooking, "session_date" | "from_time" | "to_time">) => [dayLabel(b.session_date), slotTimeLabel(b)].filter(Boolean).join(" · ") || "Slot not set";

/** Frappe timestamps have no timezone: "2026-01-05 14:30:00.123456". */
export function stampLabel(iso: string | null): string {
  const d = iso ? parseISO(iso.replace(" ", "T")) : null;
  return d && isValid(d) ? format(d, "d MMM yyyy, h:mm a") : "";
}

const isCancelled = (b: ReviewBooking) => /cancel|declin|reject/i.test(b.status ?? "");

/** The slot is locked: paid for, or free of charge and confirmed. */
export const isConfirmed = (b: ReviewBooking) => !isCancelled(b) && (b.payment_status?.toLowerCase() === "paid" || (b.fee_amount === 0 && (b.payment_status ?? "").toLowerCase() !== "pending"));

/** Reserved but not paid, for a slot that hasn't started yet. */
export const isAwaitingPayment = (b: ReviewBooking, now = new Date()) =>
  !isCancelled(b) && b.payment_status?.toLowerCase() === "pending" && !!b.session_date && `${b.session_date.slice(0, 10)}T${b.from_time}` > format(now, "yyyy-MM-dd'T'HH:mm:ss");

const DECISION_META: Record<string, { icon: LucideIcon; tone: string }> = {
  "In Review": { icon: Hourglass, tone: "bg-violet-100 text-violet-800 ring-violet-200" },
  "Rework Requested": { icon: AlertTriangle, tone: "bg-rose-100 text-rose-700 ring-rose-200" },
  Approved: { icon: BadgeCheck, tone: "bg-emerald-50 text-emerald-800 ring-emerald-200" },
  Hold: { icon: PauseCircle, tone: "bg-orange-100 text-orange-800 ring-orange-200" },
  "Not Approved": { icon: XCircle, tone: "bg-rose-100 text-rose-700 ring-rose-200" },
  "Payment pending": { icon: Clock, tone: "bg-amber-100 text-amber-800 ring-amber-200" },
};

export function DecisionBadge({ decision, className }: { decision: string | null; className?: string }) {
  const label = decision ?? "Scheduled";
  const { icon: Icon, tone } = DECISION_META[label] ?? { icon: CalendarClock, tone: "bg-slate-100 text-slate-700 ring-slate-200" };
  return (
    <span data-decision={label} className={cn("inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset", tone, className)}>
      <Icon className="h-3 w-3" aria-hidden /> {label}
    </span>
  );
}

const OPEN_DECISIONS = ["In Review", "Rework Requested", "Hold"];

/**
 * The video call of a booking, while it can still be joined: paid (or free) and not decided.
 * Some mentor endpoints leave the payment out; the backend only sends them paid bookings.
 */
export function activeMeetLink(b: ReviewBooking): string | null {
  const payment = b.payment_status?.toLowerCase();
  const paid = !payment || payment === "paid" || (b.fee_amount === 0 && payment !== "pending");
  return paid && !isCancelled(b) && OPEN_DECISIONS.includes(b.review_decision ?? "In Review") ? b.meeting_link : null;
}

/** The mentor closed the review, so there is no call left to join. */
export const isSessionCompleted = (b: ReviewBooking) => !isCancelled(b) && (b.review_decision === "Approved" || b.review_decision === "Not Approved");

/** What to show for a booking: its decision, or that it still has to be paid. */
export const bookingState = (b: ReviewBooking) => (isCancelled(b) ? b.status : b.payment_status?.toLowerCase() === "pending" ? "Payment pending" : b.review_decision);
