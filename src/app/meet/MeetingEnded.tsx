"use client";

import { useState } from "react";
import Link from "next/link";
import { ClipboardCheck, Rocket, VideoOff, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const button =
  "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2";
const outline = `${button} border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50`;

export default function MeetingEnded() {
  const role = useAuth().role?.toLowerCase();
  const [stillOpen, setStillOpen] = useState(false);

  const close = () => {
    window.close();
    // Browsers ignore close() on tabs the user opened themselves.
    window.setTimeout(() => setStillOpen(true), 400);
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section aria-labelledby="meeting-ended" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0f0fbd]/10 text-[#0f0fbd]">
          <VideoOff className="h-7 w-7" aria-hidden />
        </span>
        <h1 id="meeting-ended" className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">
          Meeting Ended
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">Your Venture Gate Review session has ended. You can close this tab or return to your dashboard.</p>
        <div className="mt-6 space-y-2.5">
          <button type="button" onClick={close} className={`${button} bg-[#0f0fbd] text-white hover:bg-[#2e2ed9]`}>
            <X className="h-4 w-4" aria-hidden /> Close Tab
          </button>
          <p role="status" className="text-xs font-medium text-slate-600 empty:hidden">
            {stillOpen && "Your browser didn’t allow this. Please close the tab yourself."}
          </p>
          {/* Each role can open only its own; both are offered when we don't know who this is. */}
          {role !== "mentor" && (
            <Link href="/venturelab/execution" className={outline}>
              <Rocket className="h-4 w-4" aria-hidden /> Go to Execution Hub
            </Link>
          )}
          {role !== "student" && (
            <Link href="/mentor/dashboard/venture-reviews" className={outline}>
              <ClipboardCheck className="h-4 w-4" aria-hidden /> Go to Mentor Reviews
            </Link>
          )}
        </div>
      </section>
    </div>
  );
}
