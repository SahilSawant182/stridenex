"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronDown, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { ventureReviewService, type LiveMeetingItem } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { MeetLink } from "./JoinMeetLink";
import { slotTimeLabel } from "./bookings";

const POLL_MS = 60_000;

const dismissKey = (booking: string) => `dismissed_live_meet_${booking}`;
const isDismissed = (booking: string) => {
  try {
    return window.sessionStorage.getItem(dismissKey(booking)) === "1";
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
      if (live && id === last.current) setMeetings(next.filter((m) => !isDismissed(m.booking)));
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

  const dismiss = useCallback((booking: string) => {
    try {
      window.sessionStorage.setItem(dismissKey(booking), "1");
    } catch {
      /* it comes back with the next refresh */
    }
    setMeetings((prev) => prev.filter((m) => m.booking !== booking));
  }, []);

  return { meetings: isAuthenticated ? meetings : [], dismiss };
}

function MeetingRow({ m, onDismiss }: { m: LiveMeetingItem; onDismiss: () => void }) {
  const live = m.live_status === "live";
  return (
    <li
      data-live-meeting={m.booking}
      data-live-status={m.live_status}
      className={cn("relative flex flex-col gap-3 rounded-2xl border border-l-4 p-3 shadow-sm sm:p-4 md:flex-row md:items-center", live ? "border-emerald-200 border-l-emerald-500 bg-emerald-50" : "border-amber-200 border-l-amber-500 bg-amber-50")}
    >
      <div className="min-w-0 flex-1 pr-10 md:pr-0">
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-extrabold tracking-wide", live ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-900")}>
          <span className="relative flex h-2 w-2" aria-hidden>
            {live && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-75 motion-reduce:animate-none" />}
            <span className={cn("relative inline-flex h-2 w-2 rounded-full", live ? "bg-emerald-600" : "bg-amber-500")} />
          </span>
          {live ? "LIVE NOW" : m.starts_in_minutes > 0 ? `STARTING IN ${m.starts_in_minutes} MIN` : "STARTING NOW"}
        </span>
        <p className="mt-1 break-words text-sm font-bold text-slate-900">{m.title}</p>
        <p className="break-words text-xs font-medium text-slate-600">{[m.counterpart_name && `with ${m.counterpart_name}`, slotTimeLabel(m)].filter(Boolean).join(" · ")}</p>
      </div>
      <div className="flex flex-col gap-2 sm:flex-row md:shrink-0 md:items-center">
        <MeetLink href={m.meeting_link} id={m.booking} label="Join Meet" />
        {m.dashboard_url && (
          <Link
            href={m.dashboard_url}
            data-open-live-review
            className="inline-flex min-h-11 items-center justify-center whitespace-nowrap rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2"
          >
            Open Review
          </Link>
        )}
      </div>
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`Dismiss: ${m.title}`}
        data-dismiss-live
        className="absolute right-1.5 top-1.5 inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-black/5 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] md:static"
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
  return (
    <section aria-label="Your meetings now" data-live-banner className={cn("min-w-0", className)}>
      <ul className="space-y-2">
        {(showAll ? meetings : meetings.slice(0, 1)).map((m) => (
          <MeetingRow key={m.booking} m={m} onDismiss={() => dismiss(m.booking)} />
        ))}
      </ul>
      {more > 0 && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll((s) => !s)} className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-[#0f0fbd] hover:bg-[#0f0fbd]/5">
          {showAll ? "Show less" : `+${more} more`} <ChevronDown className={cn("h-4 w-4 transition", showAll && "rotate-180")} aria-hidden />
        </button>
      )}
    </section>
  );
}
