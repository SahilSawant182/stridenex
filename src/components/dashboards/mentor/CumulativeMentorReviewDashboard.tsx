"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, ArrowLeft, BadgeCheck, CalendarClock, CheckCircle2, ChevronDown, ExternalLink, Eye, FileText, FlaskConical, Loader2, Lock, Mail, PauseCircle, Recycle, RotateCcw, XCircle } from "lucide-react";
import { resolveFileUrl, type BusinessGate, type VentureMilestone, type VentureTask } from "@/services/execution.services";
import { buildThreads, ventureReviewService, type GateDecision, type MentorReviewDashboard, type ReviewBooking, type ReviewComment, type ReviewDeliverable } from "@/services/ventureReview.services";
import { BMC_BLOCKS, BMC_ICONS, BMC_STORY_ORDER, bmcBlockIdByName, stageBadge } from "@/lib/venturelab/constants";
import type { BmcBlockId } from "@/types/venturelab";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { Badge, Card, EmptyState, Modal, ProgressBar, VLButton, inputClass } from "@/components/venturelab/shared/primitives";
import { OfferingBadges } from "@/components/venturelab/shared/offerings";
import { GateStatusBadge, shortGateTitle } from "@/components/venturelab/execution/gates";
import { DeliverableStatus } from "@/components/venturelab/execution/deliverables";
import { LinkedBlockPills, MilestoneStatusBadge } from "@/components/venturelab/execution/MilestoneStrip";
import { LeverTag, leverCounts, leverMeta } from "@/components/venturelab/execution/levers";
import { ReviewCommentsProvider } from "@/components/venturelab/review/ReviewCommentsProvider";
import ReviewCommentsThread, { CommentThreads } from "@/components/venturelab/review/ReviewCommentsThread";
import JoinMeetLink from "@/components/venturelab/review/JoinMeetLink";
import GateReviewHistory from "@/components/venturelab/review/GateReviewHistory";
import { DecisionBadge, bookingState, slotLabel, stampLabel } from "@/components/venturelab/review/bookings";
import "@/app/venturelab/venturelab.css";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");
const label = "text-[11px] font-bold uppercase tracking-wide text-slate-500";

function Section({ id, title, sub, children }: { id: string; title: string; sub?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} data-section={id} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <h3 id={id} className="text-lg font-extrabold tracking-tight text-slate-900">
          {title}
        </h3>
        {sub && <span className="text-xs font-semibold text-slate-500">{sub}</span>}
      </div>
      {children}
    </section>
  );
}

/* ---------------- Gate decision ---------------- */

const DECISIONS: { value: GateDecision; button: string; title: string; body: string; icon: typeof BadgeCheck; className: string }[] = [
  { value: "Pass", button: "Approve Gate (Unlock Next)", title: "Approve this gate?", body: "The gate is marked Approved, the next gate unlocks for the student, and this booking is completed.", icon: BadgeCheck, className: "bg-emerald-600 text-white hover:bg-emerald-700" },
  { value: "Rework Required", button: "Request Rework", title: "Request rework?", body: "The student can update their work and send this gate back to you without paying again.", icon: RotateCcw, className: "border border-rose-200 bg-white text-rose-700 hover:bg-rose-50" },
  { value: "Hold", button: "Hold", title: "Put this gate on hold?", body: "The student sees that the gate is on hold, with your notes.", icon: PauseCircle, className: "border border-orange-200 bg-white text-orange-800 hover:bg-orange-50" },
  { value: "Not Approved", button: "Not Approved", title: "Mark this gate as not approved?", body: "The gate is closed as Not Approved and the next gate stays locked.", icon: XCircle, className: "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50" },
];

/** From Hold the backend accepts only these two. */
const FROM_HOLD: GateDecision[] = ["Pass", "Rework Required"];

function DecisionPanel({ gateCode, onHold, onDecide }: { gateCode: string; onHold: boolean; onDecide: (decision: GateDecision, notes: string) => Promise<void> }) {
  const { showToast } = useToast();
  const [notes, setNotes] = useState("");
  const [asking, setAsking] = useState<(typeof DECISIONS)[number] | null>(null);
  const [busy, setBusy] = useState(false);

  const decide = async () => {
    if (!asking) return;
    setBusy(true);
    try {
      await onDecide(asking.value, notes);
      setAsking(null);
      setNotes("");
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-decision-panel className="border-t border-slate-100 p-4 sm:p-5">
      <label htmlFor="gate-review-notes" className="text-sm font-bold text-slate-800">
        Decision for {gateCode}
      </label>
      <textarea id="gate-review-notes" rows={3} maxLength={5000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes for the student: what works, what to change" className={cn(inputClass, "mt-1.5 py-2")} />
      <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {DECISIONS.filter((d) => !onHold || FROM_HOLD.includes(d.value)).map((d) => (
          <VLButton key={d.value} data-decide={d.value} className={d.className} onClick={() => setAsking(d)}>
            <d.icon className="h-4 w-4 shrink-0" aria-hidden /> {d.button}
          </VLButton>
        ))}
      </div>
      <Modal
        open={!!asking}
        onOpenChange={(o) => !o && !busy && setAsking(null)}
        size="sm"
        title={asking ? `${gateCode}: ${asking.title}` : ""}
        description={asking?.body}
        footer={
          <>
            <VLButton variant="outline" onClick={() => setAsking(null)} disabled={busy}>
              Cancel
            </VLButton>
            <VLButton onClick={() => void decide()} disabled={busy} data-decide-confirm>
              {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {asking?.value === "Pass" ? "Approve gate" : asking?.button}
            </VLButton>
          </>
        }
      >
        {notes.trim() ? (
          <p className="whitespace-pre-line break-words rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{notes.trim()}</p>
        ) : (
          <p className="text-sm text-slate-600">{asking?.value === "Pass" ? "You haven’t added notes. That’s fine for an approval." : "You haven’t added notes, so the student won’t know what to change. Cancel to add some."}</p>
        )}
      </Modal>
    </div>
  );
}

/* ---------------- Past reviews ---------------- */

/** Comments written under that booking, or on that gate itself. */
const commentsOf = (b: ReviewBooking, comments: ReviewComment[]) => comments.filter((c) => (c.booking ? c.booking === b.name : c.entity_type === "Gate" && c.entity_id === b.gate));

function PastReviews({ reviews, comments }: { reviews: ReviewBooking[]; comments: ReviewComment[] }) {
  if (!reviews.length) return <p className="rounded-2xl border border-dashed border-slate-200 bg-white p-5 text-sm text-slate-500">No other gate of this venture has been reviewed by a mentor yet.</p>;
  return (
    <GateReviewHistory
      bookings={reviews}
      showFees={false}
      showMeet={false}
      extra={(b) => {
        const threads = buildThreads(commentsOf(b, comments));
        if (!threads.length) return null;
        return (
          <details className="group mt-2" data-past-comments={threads.length}>
            <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-bold text-[#0f0fbd] [&::-webkit-details-marker]:hidden">
              {threads.length} comment thread{threads.length === 1 ? "" : "s"} <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden />
            </summary>
            <div className="mt-2">
              <CommentThreads threads={threads} />
            </div>
          </details>
        );
      }}
    />
  );
}

/* ---------------- Business Model Canvas ---------------- */

/** A faint colour per block to tell them apart. No green or amber: those mark validated notes and assumptions. */
const BLOCK_TINT: Record<BmcBlockId, { block: string; icon: string }> = {
  kp: { block: "border-indigo-200/70 bg-indigo-50/70", icon: "text-indigo-700" },
  ka: { block: "border-sky-200/70 bg-sky-50/70", icon: "text-sky-700" },
  kr: { block: "border-violet-200/70 bg-violet-50/70", icon: "text-violet-700" },
  vp: { block: "border-orange-200/70 bg-orange-50/70", icon: "text-orange-700" },
  cr: { block: "border-rose-200/70 bg-rose-50/70", icon: "text-rose-700" },
  ch: { block: "border-cyan-200/70 bg-cyan-50/70", icon: "text-cyan-700" },
  cs: { block: "border-fuchsia-200/70 bg-fuchsia-50/70", icon: "text-fuchsia-700" },
  co: { block: "border-slate-300/70 bg-slate-100/80", icon: "text-slate-700" },
  rs: { block: "border-blue-200/70 bg-blue-50/70", icon: "text-blue-700" },
};

function CanvasSnapshot({ bmc }: { bmc: MentorReviewDashboard["bmc"] }) {
  const byId = <T,>(map: Record<string, T>) => new Map(Object.entries(map).map(([name, v]) => [bmcBlockIdByName(name), v]));
  const notes = byId(bmc.blocks);
  const progress = byId(bmc.block_progress);
  return (
    <div className="vl-bmc-grid" data-bmc-snapshot>
      {BMC_STORY_ORDER.map((id) => {
        const Icon = BMC_ICONS[id];
        const items = notes.get(id) ?? [];
        const p = progress.get(id);
        return (
          <div key={id} style={{ gridArea: id }} data-bmc-block={id} className={cn("min-w-0 rounded-2xl border p-3.5", BLOCK_TINT[id].block)}>
            <div className="flex items-center gap-2">
              <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white shadow-sm", BLOCK_TINT[id].icon)}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <h4 className="min-w-0 text-sm font-extrabold leading-tight text-slate-900">{BMC_BLOCKS[id].name}</h4>
            </div>
            {!!p?.total_linked && (
              <div className="mt-2">
                <ProgressBar value={Math.round(p.progress_percent)} label={`${BMC_BLOCKS[id].name}: linked milestones`} className="h-1.5 bg-slate-200" tone={p.block_status === "Completed" ? "success" : "primary"} />
                <p className="mt-1 text-[11px] font-semibold text-slate-600">
                  {p.completed_linked}/{p.total_linked} milestones · {Math.round(p.progress_percent)}%
                </p>
              </div>
            )}
            {items.length ? (
              <ul className="mt-2.5 space-y-2">
                {items.map((n) => (
                  <li key={n.row_id} className={cn("rounded-xl border p-2 text-[13px] leading-snug text-slate-800", n.is_assumption ? "border-amber-200/80 bg-amber-50" : "border-emerald-200/80 bg-emerald-50")}>
                    <p className="break-words font-medium">{n.item_text}</p>
                    <OfferingBadges badges={n.offering_badges} />
                    <p className={cn("mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold", n.is_assumption ? "text-amber-800" : "text-emerald-800")}>
                      {n.is_assumption ? <FlaskConical className="h-3 w-3" aria-hidden /> : <BadgeCheck className="h-3 w-3" aria-hidden />}
                      {n.is_assumption ? "Assumption" : "Validated"}
                    </p>
                    <ReviewCommentsThread variant="dialog" className="mt-1" entityType="BMC Item" entityId={n.row_id} title={n.item_text} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2.5 text-xs text-slate-600">Nothing here yet</p>
            )}
          </div>
        );
      })}
    </div>
  );
}

/* ---------------- Execution ---------------- */

/** Students type these links, so only real web addresses become clickable. */
const webLink = (url: string | null) => (url && /^https?:\/\//i.test(url.trim()) ? url.trim() : null);

const fileName = (url: string) => {
  const last = url.split("/").pop() || "File";
  try {
    return decodeURIComponent(last);
  } catch {
    return last;
  }
};

function DeliverableCard({ d, canReview, onReviewed }: { d: ReviewDeliverable; canReview: boolean; onReviewed: () => Promise<void> }) {
  const { showToast } = useToast();
  const [reworking, setReworking] = useState(false);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const file = resolveFileUrl(d.file_url);
  const link = webLink(d.link_url);
  const handedIn = !!(d.file_url || d.link_url || d.text_content);

  const review = async (status: "Accepted" | "Rework Required") => {
    setBusy(true);
    try {
      await ventureReviewService.reviewDeliverable(d.name, status, status === "Accepted" ? undefined : comment);
      showToast(status === "Accepted" ? `“${d.title}” accepted` : `Rework requested for “${d.title}”`, "success");
      setReworking(false);
      setComment("");
      await onReviewed();
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const evidenceLink = "inline-flex max-w-full items-center gap-1.5 text-xs font-bold text-[#0f0fbd] hover:underline";
  return (
    <li data-review-deliverable={d.name} data-status={d.status} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-start gap-2">
        <div className="min-w-0 flex-1 basis-40">
          <p className="break-words text-sm font-bold text-slate-900">
            {d.title}
            {d.is_mandatory ? <span className="ml-1.5 text-[10px] font-bold uppercase text-rose-600">Required</span> : null}
          </p>
          <p className="break-words text-[11px] font-medium text-slate-500">
            {d.source}
            {d.submitted_on && ` · Submitted ${stampLabel(d.submitted_on)}`}
          </p>
        </div>
        {d.version_number > 0 && <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">v{d.version_number}</span>}
        <DeliverableStatus d={d} />
      </div>

      {handedIn ? (
        <div className="mt-2 space-y-2">
          {d.text_content && <p className="max-h-60 overflow-y-auto whitespace-pre-line break-words rounded-lg bg-slate-50 p-2.5 text-[13px] text-slate-700">{d.text_content}</p>}
          {d.link_url &&
            (link ? (
              <a href={link} target="_blank" rel="noopener noreferrer" className={cn(evidenceLink, "flex")}>
                <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{link}</span>
              </a>
            ) : (
              <p className="break-all text-xs text-slate-600">{d.link_url}</p>
            ))}
          {file && (
            <a href={file} target="_blank" rel="noopener noreferrer" download className={cn(evidenceLink, "flex")}>
              <FileText className="h-3.5 w-3.5 shrink-0" aria-hidden /> <span className="truncate">{fileName(file)}</span>
            </a>
          )}
        </div>
      ) : (
        <p className="mt-2 text-xs text-slate-500">Nothing submitted yet.</p>
      )}
      {d.reviewer_comment && <p className="mt-2 whitespace-pre-line break-words rounded-lg bg-violet-50 px-2.5 py-2 text-xs text-violet-900">Reviewer: {d.reviewer_comment}</p>}

      {canReview && handedIn && d.status !== "Pending" && (
        <div className="mt-2.5">
          {reworking ? (
            <div className="space-y-2">
              <label htmlFor={`rework-${d.name}`} className="text-xs font-bold text-slate-700">
                What should change?
              </label>
              <textarea id={`rework-${d.name}`} rows={2} autoFocus maxLength={2000} value={comment} onChange={(e) => setComment(e.target.value)} className={cn(inputClass, "py-2")} />
              <div className="flex flex-wrap gap-2">
                <VLButton size="sm" className="min-h-9 bg-rose-600 hover:bg-rose-700" disabled={busy} onClick={() => void review("Rework Required")} data-deliverable-rework-send>
                  {busy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} Request rework
                </VLButton>
                <VLButton size="sm" variant="ghost" className="min-h-9" disabled={busy} onClick={() => setReworking(false)}>
                  Cancel
                </VLButton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap gap-2">
              {d.status !== "Accepted" && (
                <VLButton size="sm" className="min-h-9 bg-emerald-600 hover:bg-emerald-700" disabled={busy} onClick={() => void review("Accepted")} data-deliverable-accept>
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />} Accept
                </VLButton>
              )}
              {d.status !== "Rework Required" && (
                <VLButton size="sm" variant="outline" className="min-h-9" disabled={busy} onClick={() => setReworking(true)} data-deliverable-rework>
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden /> Request Rework
                </VLButton>
              )}
            </div>
          )}
        </div>
      )}
      <ReviewCommentsThread className="mt-2" entityType="Deliverable" entityId={d.name} title={d.title} />
    </li>
  );
}

const TASK_TONE: Record<string, string> = {
  Done: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "In Progress": "bg-blue-50 text-[#0f0fbd] ring-blue-200",
  "In Review": "bg-violet-50 text-violet-800 ring-violet-200",
};

function TaskRows({ tasks }: { tasks: VentureTask[] }) {
  return (
    <ul className="divide-y divide-slate-100">
      {tasks.map((t) => (
        <li key={t.name} data-review-task={t.name} className="min-w-0 py-2.5">
          <div className="flex flex-wrap items-start gap-x-2 gap-y-1">
            <p className="min-w-0 flex-1 basis-48 break-words text-[13px] font-semibold text-slate-800">{t.title}</p>
            <Badge className={cn("px-2 text-[10px]", TASK_TONE[t.status] ?? "bg-slate-100 text-slate-700 ring-slate-200")}>{t.status}</Badge>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-slate-500">
            <LeverTag lever={t.business_lever} />
            <span>{t.priority} priority</span>
            <span>{t.assigned_to_name ?? "Unassigned"}</span>
          </div>
          <ReviewCommentsThread className="mt-1" entityType="Task" entityId={t.name} title={t.title} />
        </li>
      ))}
    </ul>
  );
}

function MilestoneCard({ m, tasks }: { m: VentureMilestone; tasks: VentureTask[] }) {
  const done = m.done_tasks ?? tasks.filter((t) => t.status === "Done").length;
  const total = m.total_tasks ?? tasks.length;
  const pct = m.status === "Completed" ? 100 : Math.round(m.completion_percent);
  return (
    <li data-review-milestone={m.name} className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
      <div className="flex flex-wrap items-start gap-2">
        <p className="min-w-0 flex-1 basis-48 break-words text-sm font-bold text-slate-900">
          {m.milestone_code && <span className="mr-1.5 text-slate-500">{m.milestone_code}</span>}
          {m.title}
        </p>
        <MilestoneStatusBadge status={m.status} />
      </div>
      <div className="mt-2 flex items-center gap-2">
        <ProgressBar value={pct} label={`${m.title} completion`} className="h-1.5" tone={pct === 100 ? "success" : "primary"} />
        <span className="shrink-0 text-xs font-bold tabular-nums text-slate-700">
          {done}/{total} tasks · {pct}%
        </span>
      </div>
      {m.is_reused ? (
        <p className="mt-2 flex items-start gap-1.5 text-xs text-teal-800">
          <Recycle className="mt-px h-3.5 w-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">Reused from another offering{m.reuse_note ? `: ${m.reuse_note}` : ""}</span>
        </p>
      ) : null}
      {m.linked_bmc_blocks?.length ? (
        <div className="mt-2">
          <LinkedBlockPills blocks={m.linked_bmc_blocks} max={9} />
        </div>
      ) : null}
      <ReviewCommentsThread className="mt-2" entityType="Milestone" entityId={m.name} title={m.title} />
      {tasks.length > 0 && (
        <details className="group mt-2">
          <summary className="inline-flex min-h-8 cursor-pointer list-none items-center gap-1 text-xs font-bold text-[#0f0fbd] [&::-webkit-details-marker]:hidden">
            {tasks.length} task{tasks.length === 1 ? "" : "s"} <ChevronDown className="h-3.5 w-3.5 transition group-open:rotate-180" aria-hidden />
          </summary>
          <TaskRows tasks={tasks} />
        </details>
      )}
    </li>
  );
}

/* ---------------- Gates ---------------- */

/** The part of the payload that belongs to one gate. */
const scopeToGate = ({ milestones, tasks, deliverables }: MentorReviewDashboard, gateId: string) => ({
  milestones: milestones.filter((m) => m.gate === gateId),
  tasks: tasks.filter((t) => t.gate === gateId),
  deliverables: deliverables.filter((d) => d.gate === gateId),
});
type GateScope = ReturnType<typeof scopeToGate>;

function GateKpis({ gate, scope }: { gate: BusinessGate | null; scope: GateScope }) {
  const kpis = [
    { k: `${gate?.gate_code || "Gate"} completion`, v: gate ? `${Math.round(gate.completion_percent)}%` : "–" },
    { k: "Milestones done", v: `${scope.milestones.filter((m) => m.status === "Completed").length}/${scope.milestones.length}` },
    { k: "Tasks done", v: `${scope.tasks.filter((t) => t.status === "Done").length}/${scope.tasks.length}` },
    { k: "Deliverables accepted", v: `${scope.deliverables.filter((d) => d.status === "Accepted").length}/${scope.deliverables.length}` },
  ];
  return (
    <dl data-gate-kpis={gate?.gate_code} className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
      {kpis.map(({ k, v }) => (
        <div key={k} className="min-w-0 rounded-xl bg-slate-50 px-3 py-2">
          <dt className="text-[11px] font-semibold text-slate-600">{k}</dt>
          <dd className="text-lg font-extrabold tabular-nums text-slate-900">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function GateBrief({ gate }: { gate: BusinessGate }) {
  if (!gate.objective && !gate.acceptance_criteria.length) return null;
  return (
    <div className="mt-4 grid gap-4 lg:grid-cols-2">
      {gate.objective && (
        <div className="min-w-0">
          <h4 className={label}>Objective</h4>
          <p className="mt-1 break-words text-sm text-slate-700">{gate.objective}</p>
        </div>
      )}
      {gate.acceptance_criteria.length > 0 && (
        <div className="min-w-0">
          <h4 className={label}>Acceptance criteria</h4>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-sm text-slate-700">
            {gate.acceptance_criteria.map((c) => (
              <li key={c} className="break-words">
                {c}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

const gateButtonId = (gateId: string) => `review-gate-${gateId}`;

/** Every gate of the roadmap, locked ones included, as a switch for what is shown below it. */
function GateSwitcher({ gates, activeId, bookedId, onSelect }: { gates: BusinessGate[]; activeId: string; bookedId: string; onSelect: (gateId: string) => void }) {
  return (
    <ol aria-label="All business gates" className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
      {gates.map((g) => {
        const active = g.name === activeId;
        return (
          <li key={g.name} className="min-w-0">
            <button
              type="button"
              id={gateButtonId(g.name)}
              aria-pressed={active}
              title={g.title}
              data-review-gate={g.gate_code}
              onClick={() => onSelect(g.name)}
              className={cn(
                "flex h-full min-h-[44px] w-full min-w-0 flex-col items-start rounded-xl border bg-white p-2.5 text-left transition hover:border-indigo-300 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2",
                active ? "border-[#0f0fbd] ring-2 ring-[#0f0fbd]" : "border-slate-200",
              )}
            >
              <span className="flex w-full items-center justify-between gap-1 text-xs font-extrabold text-slate-900">
                {g.gate_code} <span className="font-bold tabular-nums text-slate-500">{Math.round(g.completion_percent)}%</span>
              </span>
              <span className="mt-0.5 line-clamp-2 w-full break-words text-[11px] font-semibold leading-snug text-slate-600">{shortGateTitle(g)}</span>
              <span className="mt-auto flex w-full flex-wrap gap-1 pt-1.5">
                <GateStatusBadge status={g.status} className="max-w-full animate-none" />
                {g.name === bookedId && (
                  <span data-booked-gate className="inline-flex max-w-full items-center rounded-full bg-[#0f0fbd] px-2 py-0.5 text-[10px] font-bold text-white">
                    Booked for review
                  </span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

/* ---------------- Dashboard ---------------- */

/**
 * Everything a booked mentor needs to review one gate, from a single endpoint: the venture,
 * past reviews by any mentor, the canvas and the execution of every gate. The student's work
 * is read-only here. The mentor can look at any gate and comment, but decides only on the
 * booked gate and its deliverables.
 */
export default function CumulativeMentorReviewDashboard({ bookingId, onBack }: { bookingId: string; onBack: () => void }) {
  const { showToast } = useToast();
  const [data, setData] = useState<MentorReviewDashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** The gate being looked at; null = the booked one. */
  const [selectedGateId, setSelectedGateId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setData(await ventureReviewService.getDashboard(bookingId));
      setError(null);
    } catch (e) {
      setError(errMsg(e));
    }
  }, [bookingId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set only after the request answers
    void load();
  }, [load]);

  const back = (
    <VLButton variant="ghost" size="sm" className="-ml-3" onClick={onBack} data-back-to-reviews>
      <ArrowLeft className="h-4 w-4" aria-hidden /> Back to Venture Reviews
    </VLButton>
  );

  if (!data) {
    return (
      <div className="space-y-4">
        {back}
        {error ? (
          <EmptyState
            icon={<AlertTriangle className="h-7 w-7" />}
            title="Couldn’t open this review"
            body={error}
            action={
              <VLButton
                variant="accent"
                onClick={() => {
                  setError(null);
                  void load();
                }}
              >
                Try again
              </VLButton>
            }
          />
        ) : (
          <p role="status" className="flex h-64 items-center justify-center gap-2 text-sm text-slate-500">
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Loading the venture review…
          </p>
        )}
      </div>
    );
  }

  const { booking, venture, bmc } = data;
  const bookedGateId = booking.booked_gate || data.current_gate?.name || booking.gate;
  const gate = data.current_gate?.name === bookedGateId ? data.current_gate : (data.gates.find((g) => g.name === bookedGateId) ?? data.current_gate);
  const bookedCode = gate?.gate_code || booking.gate_code || "the booked gate";
  const activeGateId = selectedGateId && data.gates.some((g) => g.name === selectedGateId) ? selectedGateId : bookedGateId;
  const isBookedGate = activeGateId === bookedGateId;
  const viewedGate = isBookedGate ? gate : (data.gates.find((g) => g.name === activeGateId) ?? gate);
  const scope = scopeToGate(data, activeGateId);
  const { milestones, tasks, deliverables } = scope;
  const canReview = booking.review_decision === "In Review" || booking.review_decision === "Rework Requested";
  /** A gate on hold can still be decided. */
  const onHold = booking.review_decision === "Hold";
  const looseTasks = tasks.filter((t) => !t.milestone || !milestones.some((m) => m.name === t.milestone));
  const notStarted = viewedGate?.status === "Locked" && !tasks.some((t) => t.status === "Done");

  const backToBooked = () => {
    setSelectedGateId(bookedGateId);
    // The button that was clicked disappears, so hand keyboard focus to the booked gate.
    document.getElementById(gateButtonId(bookedGateId))?.focus();
  };

  const decide = async (decision: GateDecision, notes: string) => {
    await ventureReviewService.reviewGate(bookedGateId, decision, notes);
    showToast(decision === "Pass" ? `${bookedCode} approved. The next gate is unlocked.` : `Decision saved for ${bookedCode}: ${decision}`, "success");
    await load();
  };

  return (
    <ReviewCommentsProvider ventureId={venture.name || booking.venture} canWrite booking={bookingId} offering={booking.offering ?? undefined} initial={data.comments}>
      <div className="min-w-0 space-y-6" data-mentor-review-dashboard={bookingId}>
        {back}
        {error && (
          <p role="alert" className="flex flex-wrap items-center gap-2 rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            <span className="min-w-0 flex-1 break-words">This page may be out of date: {error}</span>
            <button type="button" onClick={() => void load()} className="font-bold underline">
              Refresh
            </button>
          </p>
        )}

        {/* Venture + booked slot */}
        <Card className="p-4 sm:p-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="min-w-0 break-words text-2xl font-extrabold tracking-tight text-slate-900">{venture.venture_name}</h2>
                {venture.stage && <Badge className={stageBadge(venture.stage)}>{venture.stage}</Badge>}
                {venture.industry_sector && <Badge className="bg-slate-100 text-slate-700 ring-slate-200">{venture.industry_sector}</Badge>}
              </div>
              {venture.tagline && <p className="mt-1 max-w-2xl break-words text-sm text-slate-600">{venture.tagline}</p>}
              <p className="mt-2 text-sm font-semibold text-slate-800">{venture.student_name}</p>
              {venture.student_email && (
                <a href={`mailto:${venture.student_email}`} className="inline-flex max-w-full items-start gap-1.5 text-xs text-slate-600 hover:underline">
                  <Mail className="mt-0.5 h-3 w-3 shrink-0" aria-hidden /> <span className="min-w-0 break-all">{venture.student_email}</span>
                </a>
              )}
              <OfferingBadges badges={data.offerings} />
            </div>
            <div className="w-full shrink-0 lg:w-56">
              <p className="flex justify-between text-xs font-semibold text-slate-600">
                Overall progress <span className="font-extrabold tabular-nums text-slate-900">{Math.round(venture.overall_progress)}%</span>
              </p>
              <ProgressBar value={Math.round(venture.overall_progress)} label="Overall venture progress" className="mt-1.5" />
            </div>
          </div>
          <div data-booked-slot className="mt-4 flex flex-col gap-3 rounded-xl bg-violet-50 p-3 text-sm text-violet-900 sm:flex-row sm:items-center">
            <div className="min-w-0 flex-1">
              <p className="flex items-start gap-2 font-bold">
                <CalendarClock className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span className="min-w-0 break-words">Booked slot: {slotLabel(booking)}</span>
              </p>
              {booking.student_note && <p className="mt-1.5 whitespace-pre-line break-words pl-6 text-[13px]">Student’s note: {booking.student_note}</p>}
            </div>
            <JoinMeetLink booking={booking} />
          </div>
        </Card>

        {/* Gate + decision */}
        <Card className="min-w-0">
          <div className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="min-w-0 break-words text-lg font-extrabold tracking-tight text-slate-900">{gate?.title ?? booking.gate_title}</h3>
              {gate && <GateStatusBadge status={gate.status} />}
              <DecisionBadge decision={bookingState(booking)} />
            </div>
            <GateKpis gate={gate} scope={scopeToGate(data, bookedGateId)} />
            {booking.mentor_notes && (
              <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                <span className="font-bold">Your last notes{booking.reviewed_on ? ` (${stampLabel(booking.reviewed_on)})` : ""}: </span>
                {booking.mentor_notes}
              </p>
            )}
            {gate && <GateBrief gate={gate} />}
            <ReviewCommentsThread className="mt-3" entityType="Gate" entityId={bookedGateId} title={gate?.title ?? booking.gate_title} />
          </div>
          {(canReview || onHold) && <DecisionPanel gateCode={bookedCode} onHold={onHold} onDecide={decide} />}
        </Card>

        <Section id="past-reviews" title="Past Gate Reviews & Comments" sub="Across all mentors">
          <PastReviews reviews={data.past_gate_reviews} comments={data.comments} />
        </Section>

        <Section id="bmc" title="Business Model Canvas" sub={`${bmc.total_items_count} notes · ${bmc.assumptions_count} still assumptions`}>
          <CanvasSnapshot bmc={bmc} />
        </Section>

        <Section id="execution" title="Execution & Deliverables" sub={viewedGate?.gate_code ? `${viewedGate.gate_code}${isBookedGate ? "" : " · read-only"}` : undefined}>
          {data.gates.length > 0 && <GateSwitcher gates={data.gates} activeId={activeGateId} bookedId={bookedGateId} onSelect={setSelectedGateId} />}

          <div role="status">
            {!isBookedGate && viewedGate && (
              <div data-read-only-banner className="flex flex-col gap-2 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950 sm:flex-row sm:items-center">
                <p className="flex min-w-0 flex-1 items-start gap-2 font-semibold">
                  <Eye className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
                  <span className="min-w-0 break-words">
                    Viewing {viewedGate.gate_code} ({viewedGate.title}) in read-only mode. You are booked to review {bookedCode}.
                  </span>
                </p>
                <VLButton size="sm" variant="outline" className="h-auto min-h-[44px] shrink-0 whitespace-normal bg-white" onClick={backToBooked} data-back-to-booked>
                  Jump back to booked gate →
                </VLButton>
              </div>
            )}
          </div>

          {/* The booked gate has its own card at the top, with the decision. */}
          {!isBookedGate && viewedGate && (
            <Card className="min-w-0 p-4 sm:p-5">
              <div data-viewed-gate={viewedGate.gate_code} className="flex flex-wrap items-center gap-2">
                <h4 className="min-w-0 break-words text-base font-extrabold tracking-tight text-slate-900">{viewedGate.title}</h4>
                <GateStatusBadge status={viewedGate.status} className="animate-none" />
              </div>
              {notStarted && (
                <p data-locked-note className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden /> Locked — not yet started by student
                </p>
              )}
              <GateKpis gate={viewedGate} scope={scope} />
              {viewedGate.reviewer_notes && (
                <p className="mt-3 whitespace-pre-line break-words rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                  <span className="font-bold">Reviewer notes: </span>
                  {viewedGate.reviewer_notes}
                </p>
              )}
              <GateBrief gate={viewedGate} />
              <ReviewCommentsThread key={viewedGate.name} className="mt-3" entityType="Gate" entityId={viewedGate.name} title={viewedGate.title} />
            </Card>
          )}

          <Card className="p-4">
            <h4 className={label}>
              Business levers <span className="normal-case tracking-normal text-slate-400">· {viewedGate?.gate_code || "Gate"} tasks</span>
            </h4>
            <ul className="mt-2 grid gap-x-6 gap-y-3 sm:grid-cols-2 xl:grid-cols-3" data-lever-summary>
              {Object.entries(leverCounts(tasks)).map(([l, s]) => (
                <li key={l} className="min-w-0">
                  <p className="flex justify-between gap-2 text-xs font-semibold text-slate-700">
                    <span className="min-w-0 break-words">{l}</span>
                    <span className="shrink-0 tabular-nums text-slate-500">
                      {s.done}/{s.total}
                    </span>
                  </p>
                  <div role="progressbar" aria-label={l} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(s.percent)} className="mt-1 h-1.5 overflow-hidden rounded-full bg-slate-100">
                    <div className={cn("h-full rounded-full", leverMeta(l).bar)} style={{ width: `${Math.max(0, Math.min(100, s.percent))}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          </Card>

          <div className="grid items-start gap-6 xl:grid-cols-2">
            <div className="min-w-0">
              <h4 className={label}>Deliverables</h4>
              {deliverables.length ? (
                <ul className="mt-2 space-y-2">
                  {deliverables.map((d) => (
                    <DeliverableCard key={d.name} d={d} canReview={isBookedGate && (canReview || onHold)} onReviewed={load} />
                  ))}
                </ul>
              ) : viewedGate?.expected_deliverables.length ? (
                <ul data-expected-deliverables className="mt-2 list-disc space-y-1 rounded-xl border border-slate-200 bg-white p-3 pl-7 text-sm text-slate-700">
                  {viewedGate.expected_deliverables.map((d) => (
                    <li key={d} className="break-words">
                      {d} <span className="text-xs text-slate-500">(expected)</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">This gate has no deliverables.</p>
              )}
            </div>
            <div className="min-w-0">
              <h4 className={label}>Milestones & tasks</h4>
              {milestones.length || looseTasks.length ? (
                <ul className="mt-2 space-y-2">
                  {milestones.map((m) => (
                    <MilestoneCard key={m.name} m={m} tasks={tasks.filter((t) => t.milestone === m.name)} />
                  ))}
                  {looseTasks.length > 0 && (
                    <li className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-4">
                      <p className="text-sm font-bold text-slate-900">Gate tasks</p>
                      <TaskRows tasks={looseTasks} />
                    </li>
                  )}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-slate-500">This gate has no milestones or tasks.</p>
              )}
            </div>
          </div>
        </Section>
      </div>
    </ReviewCommentsProvider>
  );
}
