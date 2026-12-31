"use client";

import { useEffect, useRef } from "react";
import { CalendarDays, CheckCircle2, Circle, CircleDashed, FileCheck2, LayoutGrid, Layers, MoreHorizontal, OctagonAlert, Pencil, PlayCircle, Recycle, Trash2, type LucideIcon } from "lucide-react";
import { MILESTONE_STATUSES, type MilestoneStatus, type VentureMilestone } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { bmcShortName } from "@/lib/venturelab/constants";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownSeparator, DropdownTrigger } from "../shared/primitives";
import { dueInfo } from "./dates";
import { milestoneTitle } from "./labels";
export { milestoneLabel, milestoneTitle } from "./labels";
import { isSubmitted } from "./deliverables";
import { LmsResourceCards } from "./LmsResourceCards";
import ReviewCommentsThread from "../review/ReviewCommentsThread";


export const MILESTONE_STATUS_META: Record<MilestoneStatus, { icon: LucideIcon; badge: string; bar: string; dot: string }> = {
  Pending: { icon: Circle, badge: "bg-slate-100 text-slate-700 ring-slate-200", bar: "bg-slate-400", dot: "bg-slate-200 text-slate-700" },
  "In Progress": { icon: PlayCircle, badge: "bg-blue-50 text-[#0f0fbd] ring-blue-200", bar: "bg-gradient-to-r from-[#0f0fbd] to-indigo-500", dot: "bg-[#0f0fbd] text-white" },
  Completed: { icon: CheckCircle2, badge: "bg-emerald-50 text-emerald-800 ring-emerald-200", bar: "bg-gradient-to-r from-emerald-400 to-teal-500", dot: "bg-emerald-500 text-white" },
  Blocked: { icon: OctagonAlert, badge: "bg-red-50 text-red-700 ring-red-200", bar: "bg-red-500", dot: "bg-red-500 text-white" },
};

export function MilestoneStatusBadge({ status }: { status: MilestoneStatus }) {
  const s = MILESTONE_STATUS_META[status];
  const Icon = s.icon;
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset", s.badge)}>
      <Icon className="h-3 w-3" aria-hidden /> {status}
    </span>
  );
}

/** The canvas blocks a milestone moves forward: first 3, then "+N more" (full list on hover / for screen readers). */
export function LinkedBlockPills({ blocks, max = 3 }: { blocks?: string[]; max?: number }) {
  if (!blocks?.length) return null;
  const shown = blocks.slice(0, max);
  const rest = blocks.length - shown.length;
  return (
    <ul data-linked-blocks={blocks.length} aria-label={`Linked canvas blocks: ${blocks.join(", ")}`} className="flex min-w-0 flex-wrap items-center gap-1">
      <li aria-hidden className="text-slate-400">
        <LayoutGrid className="h-3 w-3" />
      </li>
      {shown.map((b) => (
        <li key={b} title={b} className="max-w-full truncate rounded-md bg-violet-50 px-1.5 py-0.5 text-[10px] font-bold text-violet-700 ring-1 ring-inset ring-violet-100">
          {bmcShortName(b)}
        </li>
      ))}
      {rest > 0 && (
        <li title={blocks.slice(max).join(", ")} className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-600">
          +{rest} more
        </li>
      )}
    </ul>
  );
}

function MilestoneCard({
  m,
  taskCount,
  doneCount,
  selected,
  onSelect,
  onStatus,
  onEdit,
  onDelete,
  onReuse,
  gateCode,
  readOnly,
}: {
  m: VentureMilestone;
  taskCount: number;
  doneCount: number;
  selected: boolean;
  onSelect: () => void;
  onStatus: (s: MilestoneStatus) => void;
  onEdit: () => void;
  onDelete: () => void;
  /** "Mark as Already Done" (only offered when another offering could have done it). */
  onReuse?: () => void;
  /** Shown when milestones of several gates are listed together. */
  gateCode?: string;
  readOnly?: boolean;
}) {
  const dels = m.deliverables ?? [];
  const delsDone = dels.filter(isSubmitted).length;
  const canReuse = !!onReuse && !readOnly && m.status !== "Completed";
  const s = MILESTONE_STATUS_META[m.status];
  const due = dueInfo(m.target_date, m.status === "Completed");
  // The backend sends fractions (33.33); show whole numbers.
  const pct = m.status === "Completed" ? 100 : Math.round(m.completion_percent);
  const next: MilestoneStatus | null = m.status === "Pending" || m.status === "Blocked" ? "In Progress" : m.status === "In Progress" ? "Completed" : null;

  return (
    <li className="w-[78vw] max-w-[300px] shrink-0 snap-start sm:w-[264px]" data-milestone={m.milestone_code ?? m.name}>
      <div
        className={cn(
          "relative flex h-full flex-col rounded-2xl border bg-white p-4 shadow-sm transition",
          selected ? "border-[#0f0fbd] ring-2 ring-[#0f0fbd]/20" : "border-slate-200 hover:border-slate-300 hover:shadow-md",
        )}
      >
        <div className="flex items-start gap-3">
          <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-extrabold tabular-nums", s.dot)}>
            {m.status === "Completed" ? <CheckCircle2 className="h-5 w-5" aria-hidden /> : m.sequence}
          </span>
          <button
            type="button"
            onClick={onSelect}
            aria-pressed={selected}
            aria-label={`Show tasks for milestone ${m.milestone_code ?? m.sequence}: ${milestoneTitle(m)}`}
            className="min-w-0 flex-1 text-left after:absolute after:inset-0 after:rounded-2xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#0f0fbd]/50"
          >
            <span className="block text-[11px] font-bold uppercase tracking-wide text-slate-400">
              {gateCode && <span className="mr-1 rounded bg-slate-100 px-1 text-slate-600">{gateCode}</span>}
              {m.milestone_code ?? `Milestone ${m.sequence}`}
            </span>
            <span className="mt-0.5 line-clamp-2 block text-sm font-extrabold leading-snug text-slate-900">{milestoneTitle(m)}</span>
          </button>
          {!readOnly && (
            <Dropdown>
              <DropdownTrigger asChild>
                <button
                  type="button"
                  aria-label={`Actions for ${m.title}`}
                  className="relative z-10 -mr-1 -mt-1 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-slate-100 hover:text-slate-900"
                >
                  <MoreHorizontal className="h-5 w-5" aria-hidden />
                </button>
              </DropdownTrigger>
              <DropdownContent align="end" className="w-56">
                <DropdownLabel>Set status</DropdownLabel>
                {MILESTONE_STATUSES.map((st) => {
                  const I = MILESTONE_STATUS_META[st].icon;
                  return (
                    <DropdownItem key={st} onSelect={() => st !== m.status && onStatus(st)}>
                      <I className="h-4 w-4" aria-hidden /> {st}
                      {st === m.status && <span className="ml-auto text-[11px] font-semibold text-slate-400">Current</span>}
                    </DropdownItem>
                  );
                })}
                <DropdownSeparator />
                {canReuse && (
                  <DropdownItem onSelect={onReuse}>
                    <Recycle className="h-4 w-4" aria-hidden /> Mark as Already Done
                  </DropdownItem>
                )}
                <DropdownItem onSelect={onEdit}>
                  <Pencil className="h-4 w-4" aria-hidden /> Edit milestone
                </DropdownItem>
                <DropdownItem tone="danger" onSelect={onDelete}>
                  <Trash2 className="h-4 w-4" aria-hidden /> Delete milestone
                </DropdownItem>
              </DropdownContent>
            </Dropdown>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <MilestoneStatusBadge status={m.status} />
          {m.is_custom ? <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700 ring-1 ring-inset ring-orange-200">Custom</span> : null}
          {m.is_reused ? (
            <span data-reused title={m.reuse_note ?? "Reused from another offering"} className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2 py-0.5 text-[11px] font-bold text-teal-800 ring-1 ring-inset ring-teal-200">
              <Recycle className="h-3 w-3" aria-hidden /> Already Done (Reused)
            </span>
          ) : null}
        </div>
        {m.is_reused && m.reuse_note ? <p className="mt-1.5 line-clamp-2 text-[11px] italic text-teal-800">“{m.reuse_note}”</p> : null}

        {m.linked_bmc_blocks?.length ? (
          <div className="mt-2">
            <LinkedBlockPills blocks={m.linked_bmc_blocks} />
          </div>
        ) : null}

        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-semibold">
          <span className={cn("inline-flex items-center gap-1.5", due.tone)}>
            <CalendarDays className="h-3.5 w-3.5" aria-hidden /> {due.label}
          </span>
          {dels.length > 0 && (
            <span data-deliverable-count={`${delsDone}/${dels.length}`} className={cn("inline-flex items-center gap-1", delsDone === dels.length ? "text-emerald-700" : "text-slate-500")}>
              <FileCheck2 className="h-3.5 w-3.5" aria-hidden /> {delsDone}/{dels.length} deliverables
            </span>
          )}
        </p>
        <LmsResourceCards resources={m.recommended_resources} variant="compact" max={2} className="mt-2" />
        {/* Above the card-wide "show tasks" button. */}
        <ReviewCommentsThread variant="dialog" className="relative z-10 mt-2 self-start" entityType="Milestone" entityId={m.name} title={milestoneTitle(m)} />

        <div className="mt-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
            <span data-task-progress={`${doneCount}/${taskCount}`} className="tabular-nums">
              {taskCount ? `${doneCount}/${taskCount} tasks` : "No tasks"}
            </span>
            <span className="font-extrabold tabular-nums text-slate-900">{pct}%</span>
          </div>
          <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`${m.title} completion`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
            <div className={cn("h-full rounded-full transition-[width] duration-500", s.bar)} style={{ width: `${pct}%` }} />
          </div>
        </div>

        {next && !readOnly && (
          <button
            type="button"
            onClick={() => onStatus(next)}
            className={cn(
              "relative z-10 mt-3 inline-flex min-h-9 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition active:scale-[0.98]",
              next === "Completed" ? "bg-emerald-50 text-emerald-800 hover:bg-emerald-100" : "bg-[#0f0fbd]/5 text-[#0f0fbd] hover:bg-[#0f0fbd]/10",
            )}
          >
            {next === "Completed" ? <CheckCircle2 className="h-4 w-4" aria-hidden /> : <PlayCircle className="h-4 w-4" aria-hidden />}
            {next === "Completed" ? "Mark completed" : "Start milestone"}
          </button>
        )}
        {canReuse && (
          <button
            type="button"
            onClick={onReuse}
            data-reuse={m.milestone_code ?? m.name}
            className="relative z-10 mt-2 inline-flex min-h-8 items-center justify-center gap-1.5 rounded-xl text-[11px] font-bold text-teal-800 ring-1 ring-inset ring-teal-200 transition hover:bg-teal-50"
          >
            <Recycle className="h-3.5 w-3.5" aria-hidden /> Mark as Already Done
          </button>
        )}
      </div>
    </li>
  );
}

export default function MilestoneStrip({
  milestones,
  taskCounts,
  doneCounts = {},
  totalTasks,
  selected,
  onSelect,
  onStatus,
  onEdit,
  onDelete,
  onReuse,
  gateCodes,
  readOnly = false,
}: {
  milestones: VentureMilestone[];
  onReuse?: (m: VentureMilestone) => void;
  /** gate id → code, to label cards when several gates are shown. */
  gateCodes?: Record<string, string>;
  taskCounts: Record<string, number>;
  /** Done tasks per milestone (live, from the tasks we hold). */
  doneCounts?: Record<string, number>;
  totalTasks: number;
  selected: string | null;
  onSelect: (name: string | null) => void;
  onStatus: (m: VentureMilestone, s: MilestoneStatus) => void;
  onEdit: (m: VentureMilestone) => void;
  onDelete: (m: VentureMilestone) => void;
  /** Viewers: no status menu, edit, delete or quick status button. */
  readOnly?: boolean;
}) {
  const strip = useRef<HTMLOListElement>(null);

  /*
   * While the pointer is over the roadmap, the mouse wheel scrolls it sideways. At either
   * end (or when nothing overflows) the wheel goes back to scrolling the page, and
   * trackpad sideways swipes / pinch-zoom are left alone.
   */
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) >= Math.abs(e.deltaY)) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 0) return;
      if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max - 1)) return;
      e.preventDefault();
      el.scrollLeft += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    };
    // Non-passive so the page doesn't scroll at the same time.
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);

  return (
    <ol ref={strip} aria-label="Milestones" data-roadmap-strip className="vl-hscroll -mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
      <li className="w-[150px] shrink-0 snap-start">
        <button
          type="button"
          onClick={() => onSelect(null)}
          aria-pressed={selected === null}
          className={cn(
            "flex h-full w-full flex-col justify-between rounded-2xl border p-4 text-left transition",
            selected === null
              ? "border-transparent bg-gradient-to-br from-[#0f0fbd] to-indigo-600 text-white shadow-lg shadow-[#0f0fbd]/20"
              : "border-dashed border-slate-300 bg-white text-slate-700 hover:border-[#0f0fbd]/40",
          )}
        >
          <Layers className="h-6 w-6" aria-hidden />
          <span>
            <span className="block text-sm font-extrabold">All milestones</span>
            <span className={cn("block text-xs font-semibold", selected === null ? "text-white/80" : "text-slate-500")}>
              {milestones.length} milestones · {totalTasks} tasks
            </span>
          </span>
        </button>
      </li>
      {milestones.map((m) => (
        <MilestoneCard
          key={m.name}
          m={m}
          taskCount={taskCounts[m.name] ?? m.total_tasks ?? 0}
          doneCount={doneCounts[m.name] ?? (taskCounts[m.name] === undefined ? (m.done_tasks ?? 0) : 0)}
          selected={selected === m.name}
          onSelect={() => onSelect(selected === m.name ? null : m.name)}
          onStatus={(s) => onStatus(m, s)}
          onEdit={() => onEdit(m)}
          onDelete={() => onDelete(m)}
          onReuse={onReuse ? () => onReuse(m) : undefined}
          gateCode={m.gate ? gateCodes?.[m.gate] : undefined}
          readOnly={readOnly}
        />
      ))}
      {milestones.length === 0 && (
        <li className="flex min-h-[120px] flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-200 px-6 text-sm text-slate-500">
          <CircleDashed className="mr-2 h-4 w-4" aria-hidden /> No milestones yet
        </li>
      )}
    </ol>
  );
}
