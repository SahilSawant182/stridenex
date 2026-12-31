"use client";

import Link from "next/link";
import { LayoutDashboard, VideoOff } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

const DASHBOARD: Record<string, string> = {
  student: "/student/dashboard",
  mentor: "/mentor/dashboard",
};

/** Shown after every kind of call: mentorship, group session, workshop and venture review. */
export default function MeetingEnded() {
  const role = useAuth().role?.toLowerCase() ?? "";

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10">
      <section aria-labelledby="meeting-ended" className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-[#0f0fbd]/10 text-[#0f0fbd]">
          <VideoOff className="h-7 w-7" aria-hidden />
        </span>
        <h1 id="meeting-ended" className="mt-5 text-2xl font-extrabold tracking-tight text-slate-900">
          Meeting Ended
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-600">Your session has ended. Thanks for joining!</p>
        <Link
          href={DASHBOARD[role] ?? "/"}
          replace
          className="mt-6 inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#0f0fbd] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#2e2ed9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2"
        >
          <LayoutDashboard className="h-4 w-4" aria-hidden /> Close &amp; Go to Dashboard
        </Link>
      </section>
    </div>
  );
}
