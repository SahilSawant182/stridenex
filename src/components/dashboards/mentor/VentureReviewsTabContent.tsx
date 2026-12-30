"use client";

import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, ArrowRight, Briefcase, CalendarClock, Loader2, Mail, Search } from "lucide-react";
import { REVIEW_DECISIONS, ventureReviewService, type MentorVentureReview } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { EmptyState, VLButton, inputClass } from "@/components/venturelab/shared/primitives";
import JoinMeetLink from "@/components/venturelab/review/JoinMeetLink";
import { DecisionBadge, bookingState, feeLabel, slotLabel } from "@/components/venturelab/review/bookings";
import "@/app/venturelab/venturelab.css";
import CumulativeMentorReviewDashboard from "./CumulativeMentorReviewDashboard";

const LIST = "/mentor/dashboard/venture-reviews";

/** Gate reviews students booked with this mentor. ?booking= opens one, so Back and refresh work. */
export default function VentureReviewsTabContent() {
  const router = useRouter();
  const booking = useSearchParams().get("booking");
  if (booking) return <CumulativeMentorReviewDashboard key={booking} bookingId={booking} onBack={() => router.push(LIST)} />;
  return <ReviewList onOpen={(id) => router.push(`${LIST}?booking=${encodeURIComponent(id)}`)} />;
}

function ReviewList({ onOpen }: { onOpen: (booking: string) => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [reviews, setReviews] = useState<MentorVentureReview[] | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(query.trim()), 350);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let live = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- show progress while the new filters load
    setLoading(true);
    ventureReviewService
      .getMentorReviews({ search, status })
      .then((list) => {
        if (!live) return;
        setReviews(list);
        setError(null);
      })
      .catch((e) => live && setError(e instanceof Error && e.message ? e.message : "Something went wrong. Please try again."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [search, status, attempt]);

  return (
    <div className="space-y-5" data-venture-reviews>
      <div>
        <h2 className="text-2xl font-bold text-slate-800">Venture Reviews</h2>
        <p className="mt-1 text-sm text-slate-500">Business Gates that students booked you to review.</p>
      </div>

      <div className="space-y-3">
        <div className="relative max-w-xl">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="venture-review-search" className="sr-only">
            Search venture reviews
          </label>
          <input id="venture-review-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search venture, student, offering or gate" className={cn(inputClass, "pl-9")} />
        </div>
        <div role="group" aria-label="Filter by decision" className="flex flex-wrap gap-2">
          {["", ...REVIEW_DECISIONS].map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={status === s}
              data-status-filter={s || "All"}
              onClick={() => setStatus(s)}
              className={cn("min-h-9 rounded-full border px-3 text-xs font-bold transition", status === s ? "border-[#0f0fbd] bg-[#0f0fbd] text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}
            >
              {s || "All"}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <EmptyState
          icon={<AlertTriangle className="h-7 w-7" />}
          title="Couldn’t load your venture reviews"
          body={error}
          action={
            <VLButton variant="accent" onClick={() => setAttempt((a) => a + 1)}>
              Try again
            </VLButton>
          }
        />
      ) : !reviews ? (
        <p role="status" className="flex h-48 items-center justify-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Loading venture reviews…
        </p>
      ) : reviews.length === 0 ? (
        <EmptyState
          icon={<Briefcase className="h-7 w-7" />}
          title={search || status ? "No reviews match" : "No venture reviews yet"}
          body={search || status ? "Try another search or filter." : "When a student books you for a gate review, it shows up here. Turn on Venture Gate Review Availability under Offerings to be found."}
        />
      ) : (
        <ul className={cn("grid gap-4 md:grid-cols-2 2xl:grid-cols-3", loading && "opacity-60")} aria-busy={loading}>
          {reviews.map((r) => (
            <li key={r.name} data-venture-review={r.name} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <div className="flex flex-wrap items-start gap-2">
                <h3 className="min-w-0 flex-1 basis-40 break-words text-base font-extrabold text-slate-900">{r.venture_name}</h3>
                <DecisionBadge decision={bookingState(r)} />
              </div>
              <p className="mt-1 break-words text-sm font-semibold text-slate-700">{r.student_name}</p>
              {r.student_email && (
                <p className="flex items-start gap-1.5 text-xs text-slate-500">
                  <Mail className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> <span className="min-w-0 break-all">{r.student_email}</span>
                </p>
              )}
              <div className="mt-3 space-y-1 border-t border-slate-100 pt-3 text-sm">
                <p className="break-words font-bold text-slate-800">{r.gate_title}</p>
                {r.offering_name && <p className="break-words text-xs text-slate-600">Offering: {r.offering_name}</p>}
                <p className="flex items-start gap-1.5 text-xs font-medium text-slate-600">
                  <CalendarClock className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden /> {slotLabel(r)}
                </p>
              </div>
              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-4">
                <span className="text-base font-extrabold tabular-nums text-slate-900">{feeLabel(r.fee_amount)}</span>
                <div className="flex flex-wrap gap-2">
                  <JoinMeetLink booking={r} variant="secondary" />
                  <VLButton size="sm" onClick={() => onOpen(r.name)} data-open-review={r.name}>
                    Open Review Dashboard <ArrowRight className="h-4 w-4" aria-hidden />
                  </VLButton>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
