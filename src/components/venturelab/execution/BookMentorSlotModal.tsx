"use client";

import { useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarClock, CalendarDays, CheckCircle2, Clock, CreditCard, FlaskConical, Loader2, MapPin, Search, UserSearch } from "lucide-react";
import { format } from "date-fns";
import type { BusinessGate } from "@/services/execution.services";
import { ventureReviewService, type BookedSlot, type ReviewBooking, type ReviewMentor, type ReviewSlot, type SlotCalendar } from "@/services/ventureReview.services";
import { TEST_PAYMENTS_ALLOWED, loadCheckout, payWithRazorpay, saveCheckout, type RazorpayPayment } from "@/lib/razorpay";
import { cn } from "@/lib/utils";
import { useAuth } from "@/context/AuthContext";
import { Avatar, Badge, Modal, VLButton, inputClass } from "../shared/primitives";
import { dayLabel, feeLabel, slotLabel, slotTimeLabel } from "../review/bookings";
import { errMsg } from "./useExecution";

const PAGE_SIZE = 20;

/** Today's slots that have already started can't be booked. */
const isPast = (date: string, slot: ReviewSlot, now: string) => `${date}T${slot.from_time}` <= now;

/** The reserved slot that is being paid for. */
type Reservation = BookedSlot & { mentorName: string; session_date: string; from_time: string; to_time: string };

const fromBooking = (b: ReviewBooking, checkout = loadCheckout(b.name)): Reservation => ({
  booking: b.name,
  fee_amount: b.fee_amount,
  requires_payment: b.fee_amount > 0,
  meeting_link: b.meeting_link,
  // The backend's order works on any device; the saved one covers a history that came without it.
  razorpay_key: b.razorpay_key ?? checkout?.key ?? null,
  razorpay_order_id: b.razorpay_order_id ?? checkout?.orderId ?? null,
  mentorName: b.mentor_name,
  session_date: b.session_date ?? "",
  from_time: b.from_time,
  to_time: b.to_time,
});

/** Step 1: search and filter mentors who review ventures. */
function MentorPicker({ onPick }: { onPick: (m: ReviewMentor) => void }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [domain, setDomain] = useState("");
  const [mentors, setMentors] = useState<ReviewMentor[]>([]);
  const [options, setOptions] = useState<{ categories: string[]; domains: string[] }>({ categories: [], domains: [] });
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearch(query.trim());
      setPage(1);
    }, 350);
    return () => window.clearTimeout(t);
  }, [query]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    ventureReviewService
      .getMentors({ search, category, domain, page, page_size: PAGE_SIZE })
      .then((res) => {
        if (!live) return;
        setMentors((prev) => (page === 1 ? res.mentors : [...prev, ...res.mentors.filter((m) => !prev.some((x) => x.name === m.name))]));
        setTotal(res.total);
        // Keep earlier options: a filtered answer may list only what matches.
        setOptions((prev) => ({
          categories: [...new Set([...prev.categories, ...res.categories])].sort(),
          domains: [...new Set([...prev.domains, ...res.domains])].sort(),
        }));
        setError(null);
      })
      .catch((e) => live && setError(errMsg(e)))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [search, category, domain, page, attempt]);

  const filtered = !!(search || category || domain);
  const select = (id: string, label: string, value: string, set: (v: string) => void, list: string[]) => (
    <div className="min-w-0">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <select
        id={id}
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setPage(1);
        }}
        className={inputClass}
      >
        <option value="">{label}: all</option>
        {list.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
    </div>
  );

  return (
    <div className="space-y-4" data-booking-step="mentor">
      <div className="grid gap-2 sm:grid-cols-2">
        <div className="relative sm:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
          <label htmlFor="vl-mentor-search" className="sr-only">
            Search mentors
          </label>
          <input id="vl-mentor-search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search by name or expertise" className={cn(inputClass, "pl-9")} />
        </div>
        {select("vl-mentor-category", "Category", category, setCategory, options.categories)}
        {select("vl-mentor-domain", "Domain", domain, setDomain, options.domains)}
      </div>

      {error ? (
        <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-800">
          <p>{error}</p>
          <VLButton size="sm" variant="outline" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
            Try again
          </VLButton>
        </div>
      ) : mentors.length === 0 && !loading ? (
        <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
          <UserSearch className="mx-auto h-7 w-7 text-slate-400" aria-hidden />
          <p className="mt-2 text-sm font-bold text-slate-800">{filtered ? "No mentors match these filters" : "No mentors are taking venture reviews yet"}</p>
          <p className="mt-1 text-xs text-slate-500">{filtered ? "Try another name, category or domain." : "Check back later, or self-approve this gate to keep moving."}</p>
        </div>
      ) : (
        <ul className={cn("space-y-2", loading && page === 1 && "pointer-events-none opacity-50")} aria-busy={loading}>
          {mentors.map((m) => (
            <li key={m.name}>
              <button
                type="button"
                data-mentor={m.name}
                onClick={() => onPick(m)}
                className="flex w-full items-start gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left transition hover:border-[#0f0fbd]/40 hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/50"
              >
                <Avatar name={m.full_name} />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline justify-between gap-x-3">
                    <span className="min-w-0 break-words text-sm font-bold text-slate-900">{m.full_name}</span>
                    <span className="text-sm font-extrabold tabular-nums text-slate-900">
                      {feeLabel(m.venture_review_fee)} <span className="text-[11px] font-semibold text-slate-500">per gate review</span>
                    </span>
                  </span>
                  <span className="mt-1 flex flex-wrap items-center gap-1.5">
                    {m.type && <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-200">{m.type}</Badge>}
                    {m.domain && <Badge className="bg-slate-100 text-slate-700 ring-slate-200">{m.domain}</Badge>}
                    {m.location && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                        <MapPin className="h-3 w-3" aria-hidden /> {m.location}
                      </span>
                    )}
                  </span>
                  {m.profile_description && <span className="mt-1.5 line-clamp-2 break-words text-xs text-slate-600">{m.profile_description}</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {loading && (
        <p role="status" className="flex items-center justify-center gap-2 py-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading mentors…
        </p>
      )}
      {!loading && !error && mentors.length > 0 && page * PAGE_SIZE < total && (
        <VLButton variant="outline" className="w-full" onClick={() => setPage((p) => p + 1)}>
          Show more mentors
        </VLButton>
      )}
    </div>
  );
}

/** Step 2: the mentor's live calendar. Booked and past slots can't be picked. */
function SlotPicker({ calendar, date, slot, onDate, onSlot }: { calendar: SlotCalendar; date: string | null; slot: ReviewSlot | null; onDate: (d: string) => void; onSlot: (s: ReviewSlot) => void }) {
  const dates = Object.keys(calendar).sort();
  if (!dates.length) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center">
        <CalendarDays className="mx-auto h-7 w-7 text-slate-400" aria-hidden />
        <p className="mt-2 text-sm font-bold text-slate-800">No open slots</p>
        <p className="mt-1 text-xs text-slate-500">This mentor has nothing free right now. Try another mentor.</p>
      </div>
    );
  }
  return (
    <div className="space-y-4">
      <div>
        <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
          <CalendarDays className="h-3.5 w-3.5" aria-hidden /> Date
        </h4>
        <div role="group" aria-label="Date" className="vl-hscroll mt-2 flex gap-2 overflow-x-auto p-0.5 pb-2">
          {dates.map((d) => {
            const open = calendar[d].filter((s) => s.available).length;
            return (
              <button
                key={d}
                type="button"
                data-slot-date={d}
                aria-pressed={d === date}
                disabled={!open}
                onClick={() => onDate(d)}
                className={cn(
                  "shrink-0 rounded-xl border px-3 py-2 text-center transition disabled:cursor-not-allowed disabled:opacity-50",
                  d === date ? "border-[#0f0fbd] bg-[#0f0fbd]/5 text-[#0f0fbd] ring-1 ring-[#0f0fbd]" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
                )}
              >
                <span className="block text-[11px] font-semibold">{dayLabel(d, "EEE")}</span>
                <span className="block whitespace-nowrap text-sm font-extrabold">{dayLabel(d, "d MMM")}</span>
                <span className="block text-[10px] font-semibold text-slate-500">{open ? `${open} open` : "Full"}</span>
              </button>
            );
          })}
        </div>
      </div>
      {date && (
        <div>
          <h4 className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
            <Clock className="h-3.5 w-3.5" aria-hidden /> Time
          </h4>
          <div role="group" aria-label="Time" className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
            {(calendar[date] ?? []).map((s) => {
              const on = slot?.from_time === s.from_time && slot.to_time === s.to_time;
              return (
                <button
                  key={`${s.from_time}-${s.to_time}`}
                  type="button"
                  data-slot={s.from_time}
                  aria-pressed={on}
                  disabled={!s.available}
                  onClick={() => onSlot(s)}
                  className={cn(
                    "min-h-12 rounded-xl border px-2 py-2 text-center text-xs font-bold transition",
                    !s.available
                      ? "cursor-not-allowed border-slate-200 bg-slate-50 text-slate-400"
                      : on
                        ? "border-emerald-500 bg-emerald-50 text-emerald-900 ring-2 ring-emerald-500/20"
                        : "border-emerald-200 bg-white text-slate-800 hover:border-emerald-500",
                  )}
                >
                  {slotTimeLabel(s)}
                  {!s.available && <span className="block text-[10px] font-semibold">Booked</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Book a mentor's 1-on-1 slot for a gate review: pick a mentor, pick a slot, reserve and
 * pay. `resume` jumps to paying for a slot that was reserved earlier.
 */
export default function BookMentorSlotModal({ gate, resume, onClose, onBooked }: { gate: BusinessGate; resume?: ReviewBooking; onClose: () => void; onBooked: (summary: { mentorName: string; slot: string; meetingLink: string | null }) => void }) {
  const { currentUser } = useAuth();
  const [mentor, setMentor] = useState<ReviewMentor | null>(null);
  const [calendar, setCalendar] = useState<SlotCalendar | null>(null);
  const [slotsError, setSlotsError] = useState<string | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const [slot, setSlot] = useState<ReviewSlot | null>(null);
  const [note, setNote] = useState("");
  const [reserved, setReserved] = useState<Reservation | null>(resume ? fromBooking(resume) : null);
  /** Money taken but the booking isn't confirmed yet: only the confirmation is retried. */
  const [paid, setPaid] = useState<RazorpayPayment | null>(() => (resume ? (loadCheckout(resume.name)?.payment ?? null) : null));
  const [busy, setBusy] = useState(false);
  /** Razorpay draws its own overlay; ours has to step aside or it blocks clicks and focus. */
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const slotRequest = useRef(0);

  const loadSlots = async (m: ReviewMentor) => {
    const id = ++slotRequest.current;
    setCalendar(null);
    setSlotsError(null);
    setDate(null);
    setSlot(null);
    try {
      const raw = await ventureReviewService.getSlots(m.name);
      if (id !== slotRequest.current) return;
      const now = format(new Date(), "yyyy-MM-dd'T'HH:mm:ss");
      const upcoming: SlotCalendar = {};
      for (const [d, slots] of Object.entries(raw)) {
        const left = slots.filter((s) => !isPast(d, s, now));
        if (left.length) upcoming[d] = left;
      }
      setCalendar(upcoming);
      setDate(Object.keys(upcoming).sort().find((d) => upcoming[d].some((s) => s.available)) ?? null);
    } catch (e) {
      if (id === slotRequest.current) setSlotsError(errMsg(e));
    }
  };

  const pickMentor = (m: ReviewMentor) => {
    setMentor(m);
    setError(null);
    void loadSlots(m);
  };

  const backToMentors = () => {
    slotRequest.current += 1; // ignore a calendar still on its way
    setMentor(null);
    setError(null);
  };

  const confirm = async (r: Reservation, payment?: RazorpayPayment, reference?: string) => {
    let meetingLink: string | null;
    try {
      ({ meeting_link: meetingLink } = await ventureReviewService.confirmPayment({ booking: r.booking, ...payment, payment_reference: reference ?? payment?.razorpay_payment_id }));
    } catch (e) {
      throw new Error(payment ? `Your payment went through (${payment.razorpay_payment_id}), but the booking isn’t confirmed yet: ${errMsg(e)}` : errMsg(e));
    }
    saveCheckout(r.booking, null);
    onBooked({ mentorName: r.mentorName, slot: slotLabel(r), meetingLink });
  };

  /** Pay for (or, when free, just confirm) a reserved slot. */
  const pay = async (r: Reservation) => {
    if (!r.requires_payment) return confirm(r);
    if (paid) return confirm(r, paid);
    const { razorpay_key: key, razorpay_order_id: orderId } = r;
    // Without an order there is no signature, and the backend would refuse the booking after the money was taken.
    if (!key || !orderId) {
      if (key || !TEST_PAYMENTS_ALLOWED) throw new Error("Payment can’t be opened for this booking. Book another slot or contact support.");
      return; // the pay step offers the marked test payment
    }
    setCheckoutOpen(true);
    let payment: RazorpayPayment | null;
    try {
      payment = await payWithRazorpay({
        key,
        orderId,
        amountInRupees: r.fee_amount,
        name: "StrideNex Mentorship",
        description: `${gate.gate_code} review with ${r.mentorName}`,
        email: currentUser,
      });
    } finally {
      setCheckoutOpen(false);
    }
    if (!payment) throw new Error("Payment wasn’t completed. Your slot is reserved but not confirmed until you pay.");
    setPaid(payment);
    saveCheckout(r.booking, { key, orderId, payment });
    await confirm(r, payment);
  };

  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setBusy(false);
    }
  };

  const reserve = () =>
    run(async () => {
      if (!mentor || !date || !slot) return;
      let r: Reservation;
      try {
        const res = await ventureReviewService.bookSlot({ gate: gate.name, mentor: mentor.name, session_date: date, from_time: slot.from_time, to_time: slot.to_time, student_note: note.trim() });
        r = { ...res, mentorName: mentor.full_name, session_date: date, from_time: slot.from_time, to_time: slot.to_time };
      } catch (e) {
        void loadSlots(mentor); // someone may have just taken it
        throw e;
      }
      saveCheckout(r.booking, { key: r.razorpay_key, orderId: r.razorpay_order_id });
      setReserved(r);
      await pay(r);
    });

  const testMode = !!reserved?.requires_payment && !paid && !reserved.razorpay_key && TEST_PAYMENTS_ALLOWED;
  const step = reserved ? 3 : mentor ? 2 : 1;
  const title = reserved ? "Confirm your booking" : mentor ? "Pick a date and time" : "Book a mentor review";

  return (
    <Modal
      open={!checkoutOpen}
      onOpenChange={(o) => !o && !busy && onClose()}
      size="lg"
      title={title}
      description={`${gate.gate_code} · Step ${step} of 3`}
      footer={
        reserved ? (
          <>
            <VLButton variant="outline" onClick={onClose} disabled={busy}>
              Close
            </VLButton>
            <VLButton
              data-booking-pay
              disabled={busy}
              onClick={() => void run(() => (testMode ? confirm(reserved, undefined, `TEST-${reserved.booking}`) : pay(reserved)))}
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : testMode ? <FlaskConical className="h-4 w-4" aria-hidden /> : <CreditCard className="h-4 w-4" aria-hidden />}
              {testMode ? "Confirm test payment" : paid ? "Retry confirmation" : reserved.requires_payment ? `Pay ${feeLabel(reserved.fee_amount)}` : "Confirm booking"}
            </VLButton>
          </>
        ) : mentor ? (
          <>
            <VLButton variant="outline" onClick={backToMentors} disabled={busy}>
              <ArrowLeft className="h-4 w-4" aria-hidden /> Mentors
            </VLButton>
            <VLButton data-booking-confirm disabled={busy || !date || !slot} onClick={() => void reserve()}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <CalendarClock className="h-4 w-4" aria-hidden />}
              {mentor.venture_review_fee > 0 ? `Confirm Slot & Pay ${feeLabel(mentor.venture_review_fee)}` : "Confirm Slot"}
            </VLButton>
          </>
        ) : undefined
      }
    >
      {/* Stays mounted so "Mentors" returns to the same search. */}
      {!resume && (
        <div hidden={step !== 1}>
          <MentorPicker onPick={pickMentor} />
        </div>
      )}
      {reserved ? (
        <div className="space-y-4" data-booking-step="pay">
          <div className="rounded-xl border border-slate-200 p-4">
            <p className="flex items-center gap-1.5 text-xs font-bold text-emerald-700">
              <CheckCircle2 className="h-4 w-4" aria-hidden /> Slot reserved
            </p>
            <p className="mt-1.5 break-words text-sm font-bold text-slate-900">{reserved.mentorName}</p>
            <p className="text-sm text-slate-600">{slotLabel(reserved)}</p>
            <p className="mt-2 flex items-baseline justify-between border-t border-slate-100 pt-2 text-sm text-slate-600">
              Review fee <span className="text-base font-extrabold tabular-nums text-slate-900">{feeLabel(reserved.fee_amount)}</span>
            </p>
          </div>
          {testMode && (
            <p data-test-payment className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900 ring-1 ring-inset ring-amber-200">
              <FlaskConical className="mt-px h-4 w-4 shrink-0" aria-hidden /> Test mode: Razorpay isn’t configured here, so no money is taken. The booking is confirmed with a test reference.
            </p>
          )}
          {busy && !testMode && (
            <p role="status" className="text-xs font-medium text-slate-500">
              Confirming your booking…
            </p>
          )}
        </div>
      ) : mentor ? (
        <div className="space-y-5" data-booking-step="slot">
          <div className="flex items-center gap-3">
            <Avatar name={mentor.full_name} />
            <div className="min-w-0">
              <p className="break-words text-sm font-bold text-slate-900">{mentor.full_name}</p>
              <p className="text-xs text-slate-600">{feeLabel(mentor.venture_review_fee)} per gate review</p>
            </div>
          </div>
          {slotsError ? (
            <div role="alert" className="rounded-xl bg-rose-50 p-3 text-sm font-medium text-rose-800">
              <p>{slotsError}</p>
              <VLButton size="sm" variant="outline" className="mt-2" onClick={() => void loadSlots(mentor)}>
                Try again
              </VLButton>
            </div>
          ) : !calendar ? (
            <p role="status" className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading available slots…
            </p>
          ) : (
            <SlotPicker
              calendar={calendar}
              date={date}
              slot={slot}
              onDate={(d) => {
                setDate(d);
                setSlot(null);
              }}
              onSlot={setSlot}
            />
          )}
          <div>
            <label htmlFor="vl-review-note" className="text-xs font-bold text-slate-700">
              Note for your mentor <span className="font-medium text-slate-500">(optional)</span>
            </label>
            <textarea id="vl-review-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cn(inputClass, "mt-1.5 py-2")} placeholder="Anything they should look at first?" />
          </div>
        </div>
      ) : null}
      {error && (
        <p role="alert" data-booking-error className="mt-4 break-words rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          {error}
        </p>
      )}
    </Modal>
  );
}
