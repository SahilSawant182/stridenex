"use client";

import { Video } from "lucide-react";
import { MeetLink } from "@/components/venturelab/review/JoinMeetLink";
import { toSafeMeetPath } from "@/services/ventureReview.services";
import { BASE_URL } from "@/services/api.services";
import { cn } from "@/lib/utils";

const CLOSED = ["pending", "pending approval", "payment pending", "completed", "cancelled", "canceled", "rejected", "declined"];

const normalize = (v: unknown) => String(v ?? "").trim().toLowerCase();

/** Async reviews are answered in writing, so they never have a call. */
const isAsync = (offeringType: unknown) => normalize(offeringType) === "async review";

/** The student's room ("/meet/<room>") for a booked session, or null unless the booking is confirmed. */
export function scheduledMeetPath(session: { status?: string | null; offering_type?: string | null; meeting_link?: string | null }): string | null {
  const confirmed = ["scheduled", "accepted"].includes(normalize(session.status));
  return confirmed && !isAsync(session.offering_type) ? toSafeMeetPath(session.meeting_link) : null;
}

/** A meeting hosted elsewhere (Zoom, Google Meet, …). Links to our own backend are refused. */
function externalMeetingUrl(raw: unknown): string | null {
  try {
    const url = new URL(String(raw ?? "").trim());
    const backendHost = /^https?:\/\/([^/:]+)/i.exec(BASE_URL)?.[1].toLowerCase();
    return url.protocol === "https:" && url.hostname !== backendHost ? url.href : null;
  } catch {
    return null;
  }
}

interface SessionJoinButtonProps {
  id: string;
  meetingLink?: string | null;
  /** Some mentor endpoints leave it out; they only return booked sessions. */
  status?: string | null;
  offeringType?: string | null;
  className?: string;
}

/** The mentor's Join button for a session. Renders nothing when there is no call to join. */
export default function SessionJoinButton({ id, meetingLink, status, offeringType, className }: SessionJoinButtonProps) {
  if (CLOSED.includes(normalize(status)) || isAsync(offeringType)) return null;
  const style = cn("min-h-9 gap-1.5 px-3 text-sm", className);

  const room = toSafeMeetPath(meetingLink);
  if (room) return <MeetLink href={room} id={id} label="Join" className={style} />;

  const external = externalMeetingUrl(meetingLink);
  if (!external) return null;
  return (
    <a
      href={external}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("relative inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-[#0f0fbd] font-semibold text-white shadow-sm transition-colors hover:bg-[#2e2ed9]", style)}
    >
      <Video className="h-4 w-4 shrink-0" aria-hidden /> Join
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}
