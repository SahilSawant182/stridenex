"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Loader2, Recycle } from "lucide-react";
import { executionService, type ReusableMilestone, type VentureMilestone } from "@/services/execution.services";
import type { VentureOffering } from "@/services/offering.services";
import { cn } from "@/lib/utils";
import { Modal, VLButton, inputClass } from "../shared/primitives";
import { OfferingDot } from "../shared/offerings";
import { errMsg } from "./useExecution";

/**
 * "Mark as Already Done": reuse a completed milestone from another offering (e.g. the same
 * customer segment was already validated for Student App). Matching codes are listed first.
 */
export default function ReuseMilestoneModal({
  ventureId,
  milestone,
  offerings,
  onClose,
  onConfirm,
}: {
  ventureId: string;
  milestone: VentureMilestone;
  offerings: VentureOffering[];
  onClose: () => void;
  onConfirm: (from: ReusableMilestone, note: string) => Promise<void>;
}) {
  const [options, setOptions] = useState<ReusableMilestone[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [pick, setPick] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    executionService
      .getReusableMilestones(ventureId, milestone.name)
      .then((list) => {
        if (!live) return;
        const same = (m: ReusableMilestone) => (m.milestone_code && m.milestone_code === milestone.milestone_code ? 0 : 1);
        const sorted = [...list].sort((a, b) => same(a) - same(b) || (a.milestone_code ?? "").localeCompare(b.milestone_code ?? ""));
        setOptions(sorted);
        if (sorted[0] && same(sorted[0]) === 0) setPick(sorted[0].name);
      })
      .catch((e) => live && setLoadError(errMsg(e)));
    return () => {
      live = false;
    };
  }, [ventureId, milestone.name, milestone.milestone_code]);

  const chosen = options?.find((o) => o.name === pick);
  const colorOf = (id: string | null) => offerings.find((o) => o.name === id)?.color_hex ?? "#94a3b8";

  const submit = async () => {
    if (!chosen) return setError("Pick the completed milestone you’re reusing.");
    setBusy(true);
    setError(null);
    try {
      await onConfirm(chosen, note);
    } catch (e) {
      setError(errMsg(e));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      size="lg"
      title="Mark as Already Done"
      description={`Already did this work for another product or service? Reuse it for “${milestone.title}”. Its tasks will be marked Done.`}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton onClick={() => void submit()} disabled={busy || !chosen} data-reuse-confirm>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Recycle className="h-4 w-4" aria-hidden />} Mark as done
          </VLButton>
        </>
      }
    >
      <div className="space-y-4" data-reuse-modal>
        {loadError ? (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-700">
            Couldn’t load completed milestones: {loadError}
          </p>
        ) : !options ? (
          <p className="flex items-center gap-2 text-sm text-slate-500" role="status">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Looking for completed milestones…
          </p>
        ) : !options.length ? (
          <p data-reuse-empty className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            None of your other products or services has a completed milestone yet. Finish this milestone in another offering first, then come back to reuse it here.
          </p>
        ) : (
          <fieldset>
            <legend className="text-xs font-bold text-slate-700">Reuse which completed milestone?</legend>
            <ul className="mt-1.5 max-h-64 space-y-1.5 overflow-y-auto pr-1">
              {options.map((o) => (
                <li key={o.name}>
                  <label
                    data-reuse-option={o.name}
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border p-3 transition",
                      pick === o.name ? "border-[#0f0fbd] bg-[#0f0fbd]/5 ring-1 ring-[#0f0fbd]" : "border-slate-200 hover:border-slate-300",
                    )}
                  >
                    <input type="radio" name="vl-reuse" value={o.name} checked={pick === o.name} onChange={() => setPick(o.name)} className="mt-1 h-4 w-4 accent-[#0f0fbd]" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-bold leading-snug text-slate-900">{o.title}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-slate-500">
                        <span className="inline-flex items-center gap-1">
                          <OfferingDot color={colorOf(o.offering)} /> {o.offering_name ?? "Another offering"}
                        </span>
                        <span className="inline-flex items-center gap-1 text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" aria-hidden /> {Math.round(o.completion_percent)}% done
                        </span>
                        {o.milestone_code && o.milestone_code === milestone.milestone_code && <span className="rounded bg-emerald-50 px-1.5 text-[10px] font-bold text-emerald-700">Same milestone</span>}
                      </span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        {!!options?.length && (
          <div>
            <label htmlFor="vl-reuse-note" className="text-xs font-bold text-slate-700">
              Why does it apply? <span className="font-medium text-slate-400">(optional)</span>
            </label>
            <input
              id="vl-reuse-note"
              value={note}
              maxLength={300}
              onChange={(e) => setNote(e.target.value)}
              className={cn(inputClass, "mt-1.5")}
              placeholder={chosen?.offering_name ? `Same customer segment validated in ${chosen.offering_name}` : "e.g. Same customer segment validated in Student App"}
            />
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}
      </div>
    </Modal>
  );
}
