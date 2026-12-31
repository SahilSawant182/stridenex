"use client";

import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Clock, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ventureReviewService, type LiveMeetingItem } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { MeetLink } from "./JoinMeetLink";
import { slotTimeLabel } from "./bookings";

const POLL_MS = 60_000;

const dismissKey = (booking: string) => `dismissed_live_meet_${booking}`;
/** Closing a "starting soon" banner hides it only until the call is live. */
const isDismissed = (m: LiveMeetingItem) => {
  try {
    const at = window.sessionStorage.getItem(dismissKey(m.booking));
    return !!at && !(at === "starting_soon" && m.live_status === "live");
  } catch {
    return false;
  }
};

/** The user's calls that are on now or about to start, minus the ones they closed. */
function useLiveMeetings() {
  const { isAuthenticated } = useAuth();
  const [meetings, setMeetings] = useState<LiveMeetingItem[]>([]);
  const last = useRef(0);

  useEffect(() => {
    if (!isAuthenticated) return;
    let live = true;
    const load = async () => {
      // A hidden tab catches up when it is shown again; showing it fires two events at once.
      if (document.visibilityState !== "visible" || Date.now() - last.current < 1000) return;
      const id = (last.current = Date.now());
      const next = await ventureReviewService.getLiveMeetings();
      if (live && id === last.current) setMeetings(next.filter((m) => !isDismissed(m)));
    };
    last.current = 0;
    void load();
    const timer = window.setInterval(() => void load(), POLL_MS);
    const refresh = () => void load();
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      live = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [isAuthenticated]);

  const dismiss = useCallback(({ booking, live_status }: LiveMeetingItem) => {
    try {
      window.sessionStorage.setItem(dismissKey(booking), live_status);
    } catch {
      /* it comes back with the next refresh */
    }
    setMeetings((prev) => prev.filter((m) => m.booking !== booking));
  }, []);

  return { meetings: isAuthenticated ? meetings : [], dismiss };
}

const sessionTag = (m: LiveMeetingItem) => (m.is_venture_review ? "Venture Review" : m.offering_type ?? "Mentor Session");

/** `more` goes with the first meeting's buttons: it shows or hides the other ones. */
function MeetingRow({ m, onDismiss, more }: { m: LiveMeetingItem; onDismiss: () => void; more?: ReactNode }) {
  const titleId = useId();
  const live = m.live_status === "live";
  const time = slotTimeLabel(m);
  return (
    <li
      data-live-meeting={m.booking}
      data-live-status={m.live_status}
      className={cn(
        "relative flex flex-col gap-3 rounded-2xl border border-l-4 p-4 shadow-sm lg:flex-row lg:items-center lg:gap-5",
        live ? "border-emerald-200 border-l-emerald-500 bg-emerald-50/90" : "border-amber-200 border-l-amber-500 bg-amber-50/90",
      )}
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pr-9 text-xs font-semibold text-slate-600 lg:pr-0">
          <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-extrabold leading-none tracking-wide", live ? "bg-emerald-700 text-white" : "bg-amber-200 text-amber-950")}>
            {live ? (
              <span className="relative flex h-2 w-2" aria-hidden>
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-200 opacity-75 motion-reduce:animate-none" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-300" />
              </span>
            ) : (
              <Clock className="h-3 w-3" aria-hidden />
            )}
            {live ? "LIVE NOW" : m.starts_in_minutes > 0 ? `STARTING IN ${m.starts_in_minutes} MIN` : "STARTING NOW"}
          </span>
          <span data-session-tag className={cn("rounded-md border bg-white px-2 py-0.5 text-slate-700", live ? "border-emerald-200" : "border-amber-200")}>
            {sessionTag(m)}
          </span>
          {time && <span className="whitespace-nowrap">{time}</span>}
        </div>
        <p id={titleId} className="mt-2 break-words text-base font-bold leading-snug text-slate-900">
          {m.title}
          {m.counterpart_name && <span className="text-sm font-medium text-slate-600"> with {m.counterpart_name}</span>}
        </p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center lg:shrink-0 lg:flex-nowrap">
        <MeetLink href={m.meeting_link} id={m.booking} label="Join Meet" className={cn("min-h-10", live && "bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-700")} />
        {m.role === "mentor" && !!m.is_venture_review && m.dashboard_url && (
          <Link
            href={m.dashboard_url}
            data-open-live-review
            className="inline-flex min-h-10 items-center justify-center whitespace-nowrap rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2"
          >
            Open Review
          </Link>
        )}
        {more}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss meeting banner"
        aria-describedby={titleId}
        data-dismiss-live
        className="absolute right-2 top-2 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-black/5 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] lg:static lg:-ml-3"
      >
        <X className="h-4 w-4" aria-hidden />
      </button>
    </li>
  );
}

/** Calls the user should be in now or shortly, with one click to join. Takes no space without any. */
export default function LiveMeetingBanner({ className }: { className?: string }) {
  const { meetings, dismiss } = useLiveMeetings();
  const [showAll, setShowAll] = useState(false);
  if (!meetings.length) return null;
  const more = meetings.length - 1;
  const toggle = more > 0 && (
    <button
      type="button"
      data-more-live
      aria-expanded={showAll}
      onClick={() => setShowAll((s) => !s)}
      className="inline-flex min-h-10 items-center justify-center gap-1 whitespace-nowrap rounded-full border border-slate-300 bg-white/70 px-3 text-xs font-bold text-slate-700 transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]"
    >
      {showAll ? "Show less" : `+${more} more`} <ChevronDown className={cn("h-4 w-4 transition-transform", showAll && "rotate-180")} aria-hidden />
    </button>
  );
  return (
    <section aria-label="Your meetings now" data-live-banner className={cn("min-w-0", className)}>
      <ul className="space-y-2">
        {(showAll ? meetings : meetings.slice(0, 1)).map((m, i) => (
          <MeetingRow key={m.booking} m={m} onDismiss={() => dismiss(m)} more={i === 0 && toggle} />
        ))}
      </ul>
    </section>
  );
}
