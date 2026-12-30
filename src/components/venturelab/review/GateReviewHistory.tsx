"use client";

import type { ReviewBooking } from "@/services/ventureReview.services";
import JoinMeetLink from "./JoinMeetLink";
import { DecisionBadge, bookingState, feeLabel, isSessionCompleted, slotLabel, stampLabel } from "./bookings";

/** Booked slots, fees and mentor decisions, newest first. `showMeet` is off where the reader isn't part of those calls. `extra` adds content under a booking. */
export default function GateReviewHistory({ bookings, showFees = true, showMeet = true, extra }: { bookings: ReviewBooking[]; showFees?: boolean; showMeet?: boolean; extra?: (b: ReviewBooking) => React.ReactNode }) {
  return (
    <ul className="space-y-2" data-review-history={bookings.length}>
      {bookings.map((b) => (
        <li key={b.name} data-review-booking={b.name} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
          <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
            <p className="min-w-0 flex-1 basis-40 break-words text-[13px] font-bold text-slate-900">{b.gate_title}</p>
            <DecisionBadge decision={bookingState(b)} />
          </div>
          <p className="mt-0.5 break-words text-xs font-medium text-slate-600">
            {b.mentor_name} · {slotLabel(b)}
            {showFees && ` · ${feeLabel(b.fee_amount)}${b.fee_amount > 0 && b.payment_status ? ` (${b.payment_status})` : ""}`}
          </p>
          {showMeet && <JoinMeetLink booking={b} variant="compact" className="mt-2" />}
          {isSessionCompleted(b) && <p className="mt-1 text-[11px] font-semibold text-slate-500">Session completed</p>}
          {b.mentor_notes && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-slate-50 px-2.5 py-2 text-xs text-slate-700">{b.mentor_notes}</p>}
          {b.reviewed_on && <p className="mt-1 text-[11px] font-medium text-slate-500">Reviewed {stampLabel(b.reviewed_on)}</p>}
          {extra?.(b)}
        </li>
      ))}
    </ul>
  );
}
