"use client";

import { useState } from "react";
import { Loader2, Video } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { ventureReviewService, type ReviewBooking } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { activeMeetLink } from "./bookings";

const STYLE = {
  primary: "min-h-11 bg-[#0f0fbd] px-4 text-sm text-white shadow-sm hover:bg-[#2e2ed9]",
  secondary: "min-h-11 border border-slate-200 bg-white px-3 text-sm text-slate-700 hover:border-slate-300 hover:bg-slate-50",
  compact: "min-h-9 bg-[#0f0fbd]/5 px-2.5 text-xs text-[#0f0fbd] hover:bg-[#0f0fbd]/10",
};

/**
 * Leaving a call only switches the Meet app to its own home screen: the address becomes /meet
 * without a request to our server. Load it for real, so our "Meeting Ended" page shows instead.
 * The script runs in the call's tab, so it keeps working when this page is closed.
 */
const LEAVE_HOOK = `(() => {
  for (const name of ["pushState", "replaceState"]) {
    const original = history[name];
    history[name] = function (...args) {
      original.apply(this, args);
      if (/^\\/meet\\/?$/.test(location.pathname)) location.replace("/meet");
    };
  }
})()`;

/** Adds the hook once the room's page is there; gives up after a minute. */
function hookLeave(tab: Window, room: string) {
  const deadline = Date.now() + 60_000;
  const timer = window.setInterval(() => {
    try {
      if (tab.closed || Date.now() > deadline) return window.clearInterval(timer);
      if (tab.location.pathname !== room || !tab.document.body) return;
      window.clearInterval(timer);
      const script = tab.document.createElement("script");
      script.textContent = LEAVE_HOOK;
      tab.document.body.append(script);
    } catch {
      window.clearInterval(timer); // the tab went to another site
    }
  }, 250);
}

type LinkStyle = { variant?: keyof typeof STYLE; className?: string };

/** The video call of an open, paid booking. Renders nothing for any other booking. */
export default function JoinMeetLink({ booking, ...style }: LinkStyle & { booking: ReviewBooking }) {
  const href = activeMeetLink(booking);
  return href ? <MeetLink href={href} id={booking.name} {...style} /> : null;
}

/** Opens a room ("/meet/<room>") in a new tab, signed in as the current user: rooms don't admit guests. */
export function MeetLink({ href, id, label, variant = "primary", className }: LinkStyle & { href: string; id: string; label?: string }) {
  const { showToast } = useToast();
  const [joining, setJoining] = useState(false);

  const join = async () => {
    if (joining) return;
    setJoining(true);
    // Opened before the request: browsers block tabs that a click didn't open directly.
    const tab = window.open("", "_blank");
    if (tab) {
      tab.opener = null;
      tab.document.title = "Joining…";
      tab.document.body.textContent = "Joining your Meet session…";
    }
    try {
      await ventureReviewService.createMeetSession();
      if (!tab) window.location.assign(href);
      else if (!tab.closed) {
        tab.location.replace(new URL(href, window.location.origin).href);
        hookLeave(tab, href);
      }
    } catch (e) {
      tab?.close();
      showToast(e instanceof Error && e.message ? e.message : "Couldn’t open the meeting. Please try again.", "error");
    } finally {
      setJoining(false);
    }
  };

  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      data-join-meet={id}
      aria-busy={joining}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        void join();
      }}
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2",
        STYLE[variant],
        joining && "pointer-events-none opacity-70",
        className,
      )}
    >
      {joining ? <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden /> : <Video className="h-4 w-4 shrink-0" aria-hidden />} {label ?? (variant === "primary" ? "Join Meet Session" : "Join Meet")}
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
