"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertCircle, CalendarDays, Loader2, Rocket } from "lucide-react";
import { ventureReviewService } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

/** Mentor opt-in to paid Venture Gate reviews, with the fee per gate. */
export default function VentureReviewSettingsCard() {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState({ available: false, fee: "0" });
  const [available, setAvailable] = useState(false);
  const [fee, setFee] = useState("0");
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const s = await ventureReviewService.getSettings();
      const next = { available: !!s.available_for_venture_review, fee: String(s.venture_review_fee) };
      setSaved(next);
      setAvailable(next.available);
      setFee(next.fee);
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set only after the request answers
    void load();
  }, [load]);

  const amount = Number(fee);
  const feeInvalid = fee.trim() === "" || !Number.isFinite(amount) || amount < 0;
  const dirty = available !== saved.available || fee !== saved.fee;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (feeInvalid || saving) return;
    setSaving(true);
    try {
      await ventureReviewService.updateSettings({ available_for_venture_review: available ? 1 : 0, venture_review_fee: amount });
      setSaved({ available, fee });
      showToast(available ? "You’re open for venture gate reviews" : "Venture gate reviews turned off", "success");
    } catch (err) {
      showToast(errMsg(err), "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <section aria-labelledby="venture-review-settings" data-review-settings className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-600">
          <Rocket className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h3 id="venture-review-settings" className="text-base font-bold text-slate-800">
            Venture Gate Review Availability
          </h3>
          <p className="mt-0.5 text-sm text-slate-500">Let students book one of your time slots to review a Business Gate of their venture.</p>
        </div>
      </div>

      {loading ? (
        <p role="status" className="mt-4 flex items-center gap-2 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Loading settings…
        </p>
      ) : error ? (
        <div role="alert" className="mt-4 flex flex-wrap items-center gap-3 rounded-xl bg-red-50 p-3 text-sm text-red-700">
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 flex-1 break-words">{error}</span>
          <button
            type="button"
            onClick={() => {
              setLoading(true);
              void load();
            }}
            className="font-bold underline"
          >
            Try again
          </button>
        </div>
      ) : (
        <form onSubmit={save} noValidate className="mt-4 grid gap-4 md:grid-cols-[1fr_1fr_auto] md:items-end">
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-slate-200 px-3 py-2">
            <span id="venture-review-toggle" className="text-sm font-semibold text-slate-700">
              Available for Venture Review
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={available}
              aria-labelledby="venture-review-toggle"
              onClick={() => setAvailable((a) => !a)}
              className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2", available ? "bg-emerald-500" : "bg-slate-300")}
            >
              <span aria-hidden className={cn("absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform", available && "translate-x-5")} />
            </button>
          </div>
          <div>
            <label htmlFor="venture-review-fee" className="mb-1.5 block text-xs font-semibold text-slate-600">
              Entrepreneurship Mentorship Fee per Gate (₹)
            </label>
            <input
              id="venture-review-fee"
              type="number"
              inputMode="decimal"
              min={0}
              step="any"
              value={fee}
              onChange={(e) => setFee(e.target.value)}
              aria-invalid={feeInvalid}
              aria-describedby={feeInvalid ? "venture-review-fee-error" : undefined}
              className="min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm text-slate-900 focus:border-orange-400 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
            />
          </div>
          <button type="submit" disabled={!dirty || feeInvalid || saving} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-orange-500 px-5 text-sm font-bold text-white transition-colors hover:bg-orange-600 disabled:opacity-50">
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {saving ? "Saving…" : "Save"}
          </button>
          {feeInvalid && (
            <p id="venture-review-fee-error" role="alert" className="text-xs font-semibold text-red-600 md:col-span-3">
              Enter a fee of ₹0 or more. Use 0 for free reviews.
            </p>
          )}
          <p className="flex items-start gap-1.5 text-xs text-slate-500 md:col-span-3">
            <CalendarDays className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
            <span>
              Students can only book open time slots. Set yours in{" "}
              <Link href="/mentor/dashboard/schedule" className="font-semibold text-orange-600 underline underline-offset-2">
                Schedule
              </Link>
              .
            </span>
          </p>
        </form>
      )}
    </section>
  );
}
