"use client";

import { useState } from "react";
import { AlertTriangle, BadgeCheck, CheckCircle2, ChevronDown, Circle, Clock, Eye, Hourglass, Layers, Loader2, Lock, PauseCircle, PlayCircle, Send, ShieldCheck, Sparkles, XCircle, type LucideIcon } from "lucide-react";
import type { BusinessGate, Deliverable, GateStatus } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { Modal, VLButton, inputClass } from "../shared/primitives";
import { DeliverableList, isSubmitted } from "./deliverables";
import { LmsResourceCards } from "./LmsResourceCards";

export const GATE_META: Record<GateStatus, { label: string; icon: LucideIcon; pill: string; badge: string; bar: string }> = {
  Locked: { label: "Locked", icon: Lock, pill: "border-dashed border-slate-200 bg-slate-50 text-slate-400", badge: "bg-slate-100 text-slate-500 ring-slate-200", bar: "bg-slate-300" },
  "In Progress": { label: "In Progress", icon: PlayCircle, pill: "border-blue-200 bg-white text-slate-800", badge: "bg-blue-50 text-[#0f0fbd] ring-blue-200", bar: "bg-[#0f0fbd]" },
  "Eligible for Review": { label: "Ready for Review", icon: Sparkles, pill: "border-emerald-300 bg-emerald-50/60 text-slate-800", badge: "bg-emerald-100 text-emerald-800 ring-emerald-300", bar: "bg-emerald-500" },
  "Under Review": { label: "Awaiting Mentor", icon: Hourglass, pill: "border-violet-200 bg-violet-50/60 text-slate-800", badge: "bg-violet-100 text-violet-800 ring-violet-200", bar: "bg-violet-500" },
  "Rework Required": { label: "Rework Required", icon: AlertTriangle, pill: "border-rose-200 bg-rose-50/60 text-slate-800", badge: "bg-rose-100 text-rose-700 ring-rose-200", bar: "bg-rose-500" },
  Hold: { label: "On Hold", icon: PauseCircle, pill: "border-orange-200 bg-orange-50/60 text-slate-800", badge: "bg-orange-100 text-orange-800 ring-orange-200", bar: "bg-orange-500" },
  "Not Approved": { label: "Not Approved", icon: XCircle, pill: "border-rose-200 bg-rose-50/60 text-slate-800", badge: "bg-rose-100 text-rose-700 ring-rose-200", bar: "bg-rose-500" },
  Approved: { label: "Approved", icon: BadgeCheck, pill: "border-emerald-200 bg-white text-slate-800", badge: "bg-emerald-50 text-emerald-800 ring-emerald-200", bar: "bg-emerald-500" },
};

/** "Gate 1: Opportunity Identified" / "G1 — Opportunity Identified" → "Opportunity Identified". */
export const shortGateTitle = (g: BusinessGate) => g.title.replace(/^\s*(gate\s*\d+|G\d+|FR)\s*[—–:-]\s*/i, "").trim() || g.title;

/** Footer text colour of a gate card, per status. */
const GATE_TEXT: Record<GateStatus, string> = {
  Locked: "text-slate-400",
  "In Progress": "text-[#0f0fbd]",
  "Eligible for Review": "text-emerald-700",
  "Under Review": "text-violet-700",
  "Rework Required": "text-rose-700",
  Hold: "text-orange-700",
  "Not Approved": "text-rose-700",
  Approved: "text-emerald-700",
};

export function GateStatusBadge({ status, className }: { status: GateStatus; className?: string }) {
  const m = GATE_META[status];
  const Icon = m.icon;
  return (
    <span data-gate-status={status} className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset", m.badge, status === "Eligible for Review" && "animate-pulse", className)}>
      <Icon className="h-3 w-3" aria-hidden /> {m.label}
    </span>
  );
}

/** Highest unlocked gate that isn't approved yet (else the first gate). */
export function defaultGate(gates: BusinessGate[]): string | null {
  const open = gates.filter((g) => g.status !== "Locked" && g.status !== "Approved");
  return (open[open.length - 1] ?? gates[0])?.name ?? null;
}

/**
 * G1–G8 + FR in order; locked gates explain themselves instead of opening.
 * Phones / tablets scroll sideways; from lg the 9 gates + "All" sit in a 5 × 2 grid.
 * Every card has the same rows (header · 2-line title · status + % · bar) so they line up.
 */
export function GateStepper({
  gates,
  selected,
  onSelect,
  onLocked,
}: {
  gates: BusinessGate[];
  /** A gate name, or "all" for every unlocked gate. */
  selected: string;
  onSelect: (gate: string) => void;
  onLocked: (g: BusinessGate) => void;
}) {
  const unlocked = gates.filter((g) => g.status !== "Locked").length;
  const card = "flex h-full w-full flex-col gap-2 rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/50";
  const cell = "flex w-[156px] shrink-0 lg:w-auto";
  const allOn = selected === "all";
  return (
    <ol aria-label="Business gates" data-gate-stepper className="vl-hscroll -mx-4 flex gap-2.5 overflow-x-auto px-4 py-1 pb-2 sm:mx-0 sm:px-1 lg:grid lg:grid-cols-5 lg:gap-3 lg:overflow-visible lg:px-0">
      {gates.map((g) => {
        const m = GATE_META[g.status];
        const on = selected === g.name;
        const locked = g.status === "Locked";
        const approved = g.status === "Approved";
        const pct = approved ? 100 : Math.round(g.completion_percent);
        const Icon = m.icon;
        return (
          <li key={g.name} className={cell}>
            <button
              type="button"
              data-gate={g.gate_code}
              data-gate-state={g.status}
              aria-pressed={on}
              aria-disabled={locked}
              title={locked ? "Complete and approve the previous Business Gate to unlock this gate" : g.title}
              onClick={() => (locked ? onLocked(g) : onSelect(g.name))}
              className={cn(card, m.pill, on && "border-transparent shadow-md ring-2 ring-[#0f0fbd]", !locked && !on && "hover:shadow-sm", locked && "cursor-not-allowed")}
            >
              <span className="flex w-full items-center gap-2">
                <span
                  className={cn(
                    "flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-extrabold",
                    approved ? "bg-emerald-500 text-white" : locked ? "bg-slate-200 text-slate-500" : "bg-[#0f0fbd] text-white",
                  )}
                  aria-hidden
                >
                  {approved ? <CheckCircle2 className="h-4 w-4" /> : locked ? <Lock className="h-3.5 w-3.5" /> : g.gate_code.slice(0, 2)}
                </span>
                <span className={cn("text-xs font-extrabold", locked ? "text-slate-400" : "text-slate-900")}>{g.gate_code}</span>
                {g.target_week && <span className="ml-auto rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">{g.target_week}</span>}
              </span>
              <span className={cn("line-clamp-2 min-h-[2.5em] w-full text-[12.5px] font-bold leading-[1.25]", locked ? "text-slate-400" : "text-slate-800")}>{shortGateTitle(g)}</span>
              <span className="mt-auto block w-full">
                <span className={cn("flex items-center gap-1 text-[10px] font-bold", GATE_TEXT[g.status], g.status === "Eligible for Review" && "animate-pulse")}>
                  <Icon className="h-3 w-3 shrink-0" aria-hidden />
                  <span className="min-w-0 truncate" data-gate-status={g.status}>
                    {m.label}
                  </span>
                  {!locked && <span className="ml-auto tabular-nums text-slate-500">{pct}%</span>}
                </span>
                <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span className={cn("block h-full rounded-full transition-[width] duration-500", m.bar)} style={{ width: `${pct}%` }} />
                </span>
              </span>
            </button>
          </li>
        );
      })}
      <li className={cell}>
        <button
          type="button"
          aria-pressed={allOn}
          data-gate="all"
          onClick={() => onSelect("all")}
          className={cn(card, allOn ? "border-transparent bg-[#0f0fbd] text-white shadow-md" : "border-dashed border-slate-300 bg-white text-slate-700 hover:border-[#0f0fbd]/40")}
        >
          <span className="flex w-full items-center gap-2">
            <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full", allOn ? "bg-white/20" : "bg-slate-100 text-slate-600")} aria-hidden>
              <Layers className="h-4 w-4" />
            </span>
            <span className="text-xs font-extrabold">All</span>
          </span>
          <span className="line-clamp-2 min-h-[2.5em] w-full text-[12.5px] font-bold leading-[1.25]">All Unlocked Gates</span>
          <span className={cn("mt-auto block w-full text-[10px] font-bold", allOn ? "text-white/80" : "text-slate-500")}>
            {unlocked} of {gates.length} unlocked
            <span className={cn("mt-1.5 block h-1.5 overflow-hidden rounded-full", allOn ? "bg-white/20" : "bg-slate-100")} aria-hidden>
              <span className={cn("block h-full rounded-full", allOn ? "bg-white" : "bg-slate-400")} style={{ width: `${gates.length ? (unlocked / gates.length) * 100 : 0}%` }} />
            </span>
          </span>
        </button>
      </li>
    </ol>
  );
}

const section = "text-[11px] font-bold uppercase tracking-wide text-slate-500";

/** Overview of the selected gate: objective, criteria, learning, deliverables and the review actions. */
export function GatePanel({
  gate,
  readOnly,
  onEvidence,
  onReview,
}: {
  gate: BusinessGate;
  readOnly?: boolean;
  onEvidence: (d: Deliverable) => void;
  onReview: (mode: "Mentor" | "Self", note?: string) => Promise<void>;
}) {
  const [open, setOpen] = useState(true);
  const [confirm, setConfirm] = useState<"Mentor" | "Self" | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const pct = Math.round(gate.completion_percent);
  const canSubmit = !readOnly && (gate.status === "Eligible for Review" || gate.status === "Rework Required");
  const required = gate.deliverables.filter((d) => d.is_mandatory);
  const requiredLeft = required.filter((d) => !isSubmitted(d)).length;
  const msLeft = Math.max(0, gate.milestones_total - gate.milestones_completed);
  const tasksLeft = Math.max(0, gate.gate_tasks_total - gate.gate_tasks_done);
  const approved = gate.status === "Approved";

  const review = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      await onReview(confirm, note);
      setConfirm(null);
      setNote("");
    } catch {
      // The reason was already shown as a toast; keep the dialog open to retry.
    } finally {
      setBusy(false);
    }
  };

  return (
    <section aria-labelledby="vl-gate-title" data-gate-panel={gate.gate_code} className="rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="flex flex-wrap items-start gap-3 p-4 sm:p-5">
        <span className={cn("flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-sm font-extrabold", approved ? "bg-emerald-500 text-white" : "bg-[#0f0fbd] text-white")}>
          {approved ? <CheckCircle2 className="h-5 w-5" aria-hidden /> : gate.gate_code}
        </span>
        <div className="min-w-0 flex-1 basis-56">
          <div className="flex flex-wrap items-center gap-2">
            <h3 id="vl-gate-title" className="min-w-0 break-words text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
              {gate.title}
            </h3>
            <GateStatusBadge status={gate.status} />
          </div>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs font-semibold text-slate-500">
            {gate.execution_window && (
              <span className="inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden /> Weeks {gate.execution_window.replace(/^W/, "")}
              </span>
            )}
            <span className="tabular-nums">
              {gate.milestones_completed}/{gate.milestones_total} milestones · {gate.gate_tasks_done}/{gate.gate_tasks_total} gate tasks
            </span>
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`${gate.gate_code} completion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
              <div className={cn("h-full rounded-full transition-[width] duration-500", GATE_META[gate.status].bar)} style={{ width: `${pct}%` }} />
            </div>
            <span className="text-xs font-extrabold tabular-nums text-slate-900">{pct}%</span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-expanded={open}
          aria-controls="vl-gate-body"
          className="inline-flex min-h-9 items-center gap-1 rounded-lg px-2 text-xs font-bold text-slate-500 hover:bg-slate-100 hover:text-slate-900"
        >
          {open ? "Hide details" : "Show details"} <ChevronDown className={cn("h-4 w-4 transition", open && "rotate-180")} aria-hidden />
        </button>
      </div>

      {(gate.status === "Rework Required" || gate.status === "Hold" || gate.status === "Not Approved") && gate.reviewer_notes && (
        <div role="alert" data-reviewer-notes className="mx-4 mb-3 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900 sm:mx-5">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          <div className="min-w-0">
            <p className="font-bold">{gate.status === "Hold" ? "Your mentor put this gate on hold" : "Your mentor asked for changes"}</p>
            <p className="mt-0.5 whitespace-pre-line break-words">{gate.reviewer_notes}</p>
          </div>
        </div>
      )}

      {/* Review actions / what's left */}
      <div className="mx-4 mb-4 sm:mx-5">
        {canSubmit ? (
          <div data-gate-actions className="flex flex-col gap-2 rounded-xl bg-emerald-50 p-3 ring-1 ring-inset ring-emerald-200 sm:flex-row sm:items-center">
            <p className="flex-1 text-sm font-semibold text-emerald-900">
              {gate.status === "Rework Required" ? "Updated your evidence? Send this gate back for review." : "All work for this gate is done — it’s ready for review."}
            </p>
            <VLButton variant="outline" className="rounded-xl bg-white" onClick={() => setConfirm("Mentor")} data-gate-mentor>
              <Send className="h-4 w-4" aria-hidden /> Submit for Mentor Review
            </VLButton>
            <VLButton className="rounded-xl bg-emerald-600 hover:bg-emerald-700" onClick={() => setConfirm("Self")} data-gate-self>
              <ShieldCheck className="h-4 w-4" aria-hidden /> Self-Approve & Unlock Next Gate
            </VLButton>
          </div>
        ) : gate.status === "In Progress" ? (
          <p data-gate-todo className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
            <Circle className="h-3.5 w-3.5 text-slate-400" aria-hidden /> To submit this gate:
            <span>
              {[
                msLeft > 0 && `finish ${msLeft} milestone${msLeft === 1 ? "" : "s"}`,
                tasksLeft > 0 && `${tasksLeft} gate task${tasksLeft === 1 ? "" : "s"}`,
                requiredLeft > 0 && `submit ${requiredLeft} required deliverable${requiredLeft === 1 ? "" : "s"}`,
              ]
                .filter(Boolean)
                .join(" · ") || "almost there — refreshing status…"}
            </span>
          </p>
        ) : gate.status === "Under Review" ? (
          <p className="flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2 text-xs font-semibold text-violet-800">
            <Hourglass className="h-3.5 w-3.5" aria-hidden /> Sent to your mentor{gate.submitted_on ? ` on ${new Date(gate.submitted_on).toLocaleDateString()}` : ""}. You’ll see their decision here.
          </p>
        ) : approved ? (
          <p className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            <BadgeCheck className="h-3.5 w-3.5" aria-hidden /> {gate.approval_mode === "Self" ? "Self-approved" : "Approved by your mentor"}
            {gate.reviewed_on ? ` on ${new Date(gate.reviewed_on).toLocaleDateString()}` : ""}.
          </p>
        ) : readOnly && gate.status === "Eligible for Review" ? (
          <p className="flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-600">
            <Eye className="h-3.5 w-3.5" aria-hidden /> Ready for review — the owner or an editor can submit it.
          </p>
        ) : null}
      </div>

      {open && (
        <div id="vl-gate-body" className="grid gap-5 border-t border-slate-100 p-4 sm:p-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-4">
            {gate.objective && (
              <div>
                <h4 className={section}>Objective</h4>
                <p className="mt-1 text-sm text-slate-700">{gate.objective}</p>
              </div>
            )}
            {gate.acceptance_criteria.length > 0 && (
              <div>
                <h4 className={section}>Acceptance criteria</h4>
                <ul className="mt-1.5 space-y-1.5" data-criteria={gate.acceptance_criteria.length}>
                  {gate.acceptance_criteria.map((c) => (
                    <li key={c} className="flex items-start gap-2 text-sm text-slate-700">
                      <CheckCircle2 className={cn("mt-0.5 h-4 w-4 shrink-0", approved ? "text-emerald-500" : "text-slate-300")} aria-hidden />
                      <span className="min-w-0 break-words">{c}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h4 className={section}>
              Gate deliverables
              {required.length > 0 && (
                <span className="ml-1.5 normal-case tracking-normal text-slate-400">
                  · {required.length - requiredLeft}/{required.length} required submitted
                </span>
              )}
            </h4>
            <div className="mt-1.5">
              <DeliverableList deliverables={gate.deliverables} readOnly={readOnly || gate.status === "Locked"} onSubmit={onEvidence} compact />
            </div>
          </div>
          {/* Full width so the cards get 1 / 2 / 3 columns. */}
          <div className="min-w-0 lg:col-span-2" data-gate-learning>
            <h4 className={section}>
              Recommended learning
              {gate.recommended_resources.length > 0 && <span className="ml-1.5 normal-case tracking-normal text-slate-400">· {gate.recommended_resources.length}</span>}
            </h4>
            <LmsResourceCards resources={gate.recommended_resources} variant="grid" empty="No learning resources linked to this gate yet." className="mt-2" />
          </div>
        </div>
      )}

      <Modal
        open={!!confirm}
        onOpenChange={(o) => !o && !busy && setConfirm(null)}
        size="sm"
        title={confirm === "Self" ? "Self-approve this gate?" : "Submit for mentor review?"}
        description={
          confirm === "Self"
            ? `Self-approve this gate and unlock the next Business Gate? ${gate.gate_code} will be marked Approved.`
            : `Your mentor will review ${gate.gate_code} and its evidence. The next gate unlocks once they approve it.`
        }
        footer={
          <>
            <VLButton variant="outline" onClick={() => setConfirm(null)} disabled={busy}>
              Cancel
            </VLButton>
            <VLButton onClick={() => void review()} disabled={busy} data-gate-confirm className={confirm === "Self" ? "bg-emerald-600 hover:bg-emerald-700" : undefined}>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
              {confirm === "Self" ? "Self-approve" : "Submit for review"}
            </VLButton>
          </>
        }
      >
        {confirm === "Mentor" ? (
          <div>
            <label htmlFor="vl-gate-note" className="text-xs font-bold text-slate-700">
              Note for your mentor <span className="font-medium text-slate-400">(optional)</span>
            </label>
            <textarea id="vl-gate-note" rows={3} maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} className={cn(inputClass, "mt-1.5 py-2")} placeholder="Anything they should look at first?" />
          </div>
        ) : (
          <p className="text-sm text-slate-600">Use this when you’re confident the acceptance criteria are met. You can still ask a mentor for feedback later.</p>
        )}
      </Modal>
    </section>
  );
}
