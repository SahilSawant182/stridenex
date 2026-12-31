"use client";

import { useState } from "react";
import { ArrowRightLeft, CalendarDays, CalendarRange, Check, CheckSquare, ChevronDown, Flag, GripVertical, Hourglass, Inbox, Lock, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus, type VentureMilestone, type VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownTrigger, VLButton } from "../shared/primitives";
import { dueInfo, rangeLabel } from "./dates";
import { AssigneeChip, Unassigned } from "./assignee";
import type { TaskGate } from "./useExecution";
import { milestoneLabel } from "./labels";
import { LeverTag } from "./levers";

export const PRIORITY_TONE: Record<TaskPriority, string> = {
  Low: "bg-slate-100 text-slate-700 ring-slate-200",
  Medium: "bg-blue-50 text-blue-700 ring-blue-200",
  High: "bg-amber-50 text-amber-800 ring-amber-200",
  Urgent: "bg-red-50 text-red-700 ring-red-200",
};

export const STATUS_TONE: Record<TaskStatus, { dot: string; head: string; drop: string }> = {
  Backlog: { dot: "bg-slate-400", head: "text-slate-700", drop: "ring-slate-400" },
  "To Do": { dot: "bg-blue-500", head: "text-blue-800", drop: "ring-blue-400" },
  "In Progress": { dot: "bg-[#0f0fbd]", head: "text-[#0f0fbd]", drop: "ring-[#0f0fbd]" },
  "In Review": { dot: "bg-amber-500", head: "text-amber-800", drop: "ring-amber-400" },
  Done: { dot: "bg-emerald-500", head: "text-emerald-800", drop: "ring-emerald-400" },
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ring-1 ring-inset", PRIORITY_TONE[priority])}>
      {priority}
    </span>
  );
}

const checklistDone = (t: VentureTask) => t.checklist.filter((c) => c.is_completed).length;

function ChecklistPill({ t }: { t: VentureTask }) {
  if (!t.checklist.length) return null;
  const done = checklistDone(t);
  const all = done === t.checklist.length;
  return (
    <span
      data-checklist={`${done}/${t.checklist.length}`}
      className={cn("inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums", all ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600")}
    >
      <CheckSquare className="h-3 w-3" aria-hidden /> {done}/{t.checklist.length}
    </span>
  );
}

/** Planned window ("10 Dec – 20 Dec" / "Starts 10 Dec" / "Ends 20 Dec"); nothing when unset. */
export function DateRangePill({ t, className }: { t: VentureTask; className?: string }) {
  const text = rangeLabel(t.start_date, t.end_date);
  if (!text) return null;
  return (
    <span data-date-range-pill={text} title="Planned start – end" className={cn("inline-flex max-w-full items-center gap-1 whitespace-nowrap text-slate-500", className)}>
      <CalendarRange className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{text}</span>
    </span>
  );
}

/**
 * Why a task can't be Done yet: open prerequisites win over open subtasks.
 * Nothing for Done tasks.
 */
export function GateBadge({ t, gate, className }: { t: VentureTask; gate?: TaskGate; className?: string }) {
  if (!gate || t.status === "Done") return null;
  if (gate.blockers.length) {
    const list = gate.blockers.map((b) => `${b.title}${b.milestone_title ? ` (${b.milestone_title})` : ""} — ${b.status || "not started"}`).join("\n");
    return (
      <span
        data-blocked={gate.blockers.length}
        title={`Blocked by:\n${list}`}
        className={cn("inline-flex max-w-full items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-bold text-amber-800 ring-1 ring-inset ring-amber-200", className)}
      >
        <Lock className="h-3 w-3 shrink-0" aria-hidden /> Blocked ({gate.blockers.length})
        <span className="sr-only">by {gate.blockers.map((b) => b.title).join(", ")}</span>
      </span>
    );
  }
  if (gate.openSubtasks > 0) {
    return (
      <span data-subtasks-left={gate.openSubtasks} className={cn("inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600", className)}>
        <Hourglass className="h-3 w-3 shrink-0" aria-hidden /> {gate.openSubtasks} subtask{gate.openSubtasks === 1 ? "" : "s"} left
      </span>
    );
  }
  return null;
}

/** "Move to" menu — the keyboard/touch alternative to dragging. */
function MoveMenu({ task, onMove, className }: { task: VentureTask; onMove: (s: TaskStatus) => void; className?: string }) {
  return (
    <Dropdown>
      <DropdownTrigger asChild>
        <button
          type="button"
          aria-label={`Move ${task.title}`}
          title="Move to…"
          className={cn("relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-900", className)}
        >
          <ArrowRightLeft className="h-4 w-4" aria-hidden />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-48">
        <DropdownLabel>Move to</DropdownLabel>
        {TASK_STATUSES.map((s) => (
          <DropdownItem key={s} onSelect={() => s !== task.status && onMove(s)}>
            <span className={cn("h-2 w-2 rounded-full", STATUS_TONE[s].dot)} aria-hidden /> {s}
            {s === task.status && <Check className="ml-auto h-4 w-4 text-[#0f0fbd]" aria-label="Current" />}
          </DropdownItem>
        ))}
      </DropdownContent>
    </Dropdown>
  );
}

function TaskCard({
  t,
  milestone,
  onOpen,
  onMove,
  onDragStart,
  onDragEnd,
  dragging,
  gate,
  readOnly,
}: {
  t: VentureTask;
  milestone?: VentureMilestone;
  onOpen: () => void;
  onMove: (s: TaskStatus) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  dragging: boolean;
  gate?: TaskGate;
  readOnly?: boolean;
}) {
  const done = t.status === "Done";
  const due = dueInfo(t.due_date, done);
  return (
    <li
      draggable={!readOnly}
      onDragStart={(e) => {
        if (readOnly) return;
        e.dataTransfer.setData("text/plain", t.name);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      data-task={t.name}
      className={cn(
        "group relative rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:-translate-y-px hover:shadow-md",
        !readOnly && "cursor-grab active:cursor-grabbing",
        done ? "border-emerald-200" : "border-slate-200",
        dragging && "rotate-1 opacity-50",
      )}
    >
      <div className="flex items-center gap-1.5">
        <PriorityBadge priority={t.priority} />
        {!t.is_custom && <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">Template</span>}
        {!readOnly && (
          <>
            <GripVertical className="ml-auto hidden h-4 w-4 text-slate-300 lg:block" aria-hidden />
            <MoveMenu task={t} onMove={onMove} className="-my-1 -mr-1.5" />
          </>
        )}
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open task: ${t.title}`}
        className="mt-1.5 block w-full text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#0f0fbd]/50"
      >
        <span className={cn("line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900", done && "text-slate-500 line-through decoration-slate-300")}>{t.title}</span>
      </button>
      <GateBadge t={t} gate={gate} className="mt-2" />
      {t.business_lever && (
        <div className="mt-2 flex">
          <LeverTag lever={t.business_lever} />
        </div>
      )}
      {milestone && (
        <p className="mt-2 inline-flex max-w-full items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-100">
          <Flag className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">
            {milestoneLabel(milestone)}
          </span>
        </p>
      )}
      {(t.due_date || t.start_date || t.end_date || t.checklist.length > 0 || t.assigned_to) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
          {t.due_date && (
            <span className={cn("inline-flex items-center gap-1", due.tone)}>
              <CalendarDays className="h-3 w-3" aria-hidden /> {due.label}
            </span>
          )}
          <DateRangePill t={t} />
          <ChecklistPill t={t} />
          <AssigneeChip task={t} className="ml-auto max-w-[55%]" />
        </div>
      )}
    </li>
  );
}

/** Desktop table columns: status mark · task · status · [milestone] · priority · assignee · due · subtasks · move. */
const listCols = (withMilestone: boolean) =>
  withMilestone
    ? "md:grid-cols-[20px_minmax(0,1fr)_112px_84px_32px] xl:grid-cols-[20px_minmax(0,1fr)_112px_minmax(0,150px)_84px_minmax(0,132px)_124px_64px_32px]"
    : "md:grid-cols-[20px_minmax(0,1fr)_112px_84px_32px] xl:grid-cols-[20px_minmax(0,1fr)_112px_84px_minmax(0,132px)_124px_64px_32px]";

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-slate-700 ring-1 ring-inset ring-slate-200">
      <span className={cn("h-1.5 w-1.5 shrink-0 rounded-full", STATUS_TONE[status].dot)} aria-hidden />
      {status}
    </span>
  );
}

function StatusMark({ status }: { status: TaskStatus }) {
  if (status === "Done") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white" aria-hidden>
        <Check className="h-3 w-3" strokeWidth={3} />
      </span>
    );
  }
  return (
    <span className="flex h-5 w-5 items-center justify-center rounded-full border-2 border-slate-200 bg-white" aria-hidden>
      <span className={cn("h-2 w-2 rounded-full", STATUS_TONE[status].dot)} />
    </span>
  );
}

function TemplateTag({ className }: { className?: string }) {
  return <span className={cn("shrink-0 rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700", className)}>Template</span>;
}

function ListRow({
  t,
  milestone,
  showMilestone,
  onOpen,
  onMove,
  gate,
  readOnly,
}: {
  t: VentureTask;
  milestone?: VentureMilestone;
  showMilestone: boolean;
  onOpen: () => void;
  onMove: (s: TaskStatus) => void;
  gate?: TaskGate;
  readOnly?: boolean;
}) {
  const done = t.status === "Done";
  const due = dueInfo(t.due_date, done);
  const dueText = t.due_date ? (
    <span className={cn("inline-flex items-center gap-1", due.tone)}>
      <CalendarDays className="h-3 w-3 shrink-0" aria-hidden /> {due.label}
    </span>
  ) : null;
  return (
    <li
      data-task={t.name}
      className={cn("group relative grid grid-cols-[20px_minmax(0,1fr)_32px] items-start gap-x-3 px-3 py-3 transition hover:bg-indigo-50/40 sm:px-4 md:items-center md:py-2.5", listCols(showMilestone))}
    >
      <span className="pt-0.5 md:pt-0">
        <StatusMark status={t.status} />
      </span>

      <div className="min-w-0">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open task: ${t.title}`}
          className="flex w-full min-w-0 items-center gap-2 text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#0f0fbd]/50"
        >
          <span
            className={cn(
              "line-clamp-2 text-sm font-semibold leading-snug text-slate-900 group-hover:text-[#0f0fbd] md:line-clamp-1",
              done && "text-slate-400 line-through decoration-slate-300 group-hover:text-slate-500",
            )}
            title={t.title}
          >
            {t.title}
          </span>
          {!t.is_custom && <TemplateTag className="hidden md:inline" />}
          <LeverTag lever={t.business_lever} className="hidden md:inline-flex" />
          <GateBadge t={t} gate={gate} className="hidden shrink-0 md:inline-flex" />
        </button>
        {/* Phone: all details under the title. Tablet: the ones without a column. */}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[11px] font-semibold text-slate-500 xl:hidden">
          <span className="contents md:hidden">
            <StatusPill status={t.status} />
            <PriorityBadge priority={t.priority} />
            {!t.is_custom && <TemplateTag />}
            <LeverTag lever={t.business_lever} />
            <GateBadge t={t} gate={gate} />
          </span>
          {milestone && (
            <span className="inline-flex min-w-0 max-w-full items-center gap-1">
              <Flag className="h-3 w-3 shrink-0" aria-hidden />
              <span className="truncate">
                {milestoneLabel(milestone)}
              </span>
            </span>
          )}
          {dueText}
          <DateRangePill t={t} />
          <ChecklistPill t={t} />
          <AssigneeChip task={t} />
        </div>
      </div>

      {/* Tablet+: one column per detail (milestone, due, subtasks from xl). */}
      <div className="hidden md:block">
        <StatusPill status={t.status} />
      </div>
      {showMilestone && (
        <div className="hidden min-w-0 xl:block">
          {milestone && (
            <span className="inline-flex max-w-full items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-100">
              <Flag className="h-3 w-3 shrink-0" aria-hidden />
              <span className="truncate">
                {milestoneLabel(milestone)}
              </span>
            </span>
          )}
        </div>
      )}
      <div className="hidden md:block">
        <PriorityBadge priority={t.priority} />
      </div>
      <div className="hidden min-w-0 xl:block">{t.assigned_to ? <AssigneeChip task={t} /> : <Unassigned />}</div>
      <div className="hidden min-w-0 whitespace-nowrap text-[11px] font-semibold xl:block">
        {dueText ?? (t.start_date || t.end_date ? null : <span className="text-slate-300">—</span>)}
        <DateRangePill t={t} className={cn("flex text-[10px]", dueText && "mt-0.5")} />
      </div>
      <div className="hidden xl:block">{t.checklist.length ? <ChecklistPill t={t} /> : <span className="text-[11px] text-slate-300">—</span>}</div>

      {readOnly ? <span aria-hidden /> : <MoveMenu task={t} onMove={onMove} className="-my-1 md:my-0" />}
    </li>
  );
}

type TypeFilter = "" | "template" | "custom";

export function FilterSelect({ label, value, onChange, children }: { label: string; value: string; onChange: (v: string) => void; children: React.ReactNode }) {
  const active = value !== "";
  return (
    <label className="relative min-w-0">
      <span className="sr-only">{label}</span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={cn(
          "h-10 w-full min-w-0 cursor-pointer appearance-none truncate rounded-xl border bg-white pl-3 pr-8 text-sm font-semibold transition focus:outline-none focus:ring-2 focus:ring-[#0f0fbd]/20",
          active ? "border-[#0f0fbd]/50 bg-indigo-50 text-[#0f0fbd]" : "border-slate-200 text-slate-700 hover:border-slate-300",
        )}
      >
        {children}
      </select>
      <ChevronDown className={cn("pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2", active ? "text-[#0f0fbd]" : "text-slate-400")} aria-hidden />
    </label>
  );
}

/** List view: every task in one table, narrowed by the filter bar above it. */
function TaskList({
  tasks,
  milestones,
  milestoneFilter,
  onMilestoneFilter,
  msOf,
  onOpen,
  onMove,
  onAdd,
  gateOf,
  readOnly,
}: {
  gateOf?: (t: VentureTask) => TaskGate;
  tasks: VentureTask[];
  milestones: VentureMilestone[];
  milestoneFilter: string;
  onMilestoneFilter: (name: string | null) => void;
  msOf: (t: VentureTask) => VentureMilestone | undefined;
  onOpen: (t: VentureTask) => void;
  onMove: (t: VentureTask, s: TaskStatus) => void;
  onAdd: (s: TaskStatus) => void;
  readOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<TaskStatus | "">("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [type, setType] = useState<TypeFilter>("");

  const q = query.trim().toLowerCase();
  const rows = tasks
    .filter(
      (t) =>
        (!status || t.status === status) &&
        (!priority || t.priority === priority) &&
        (!type || (type === "template" ? !t.is_custom : !!t.is_custom)) &&
        (!q || t.title.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)),
    )
    // Workflow order (Backlog → Done), then the board order inside each status.
    .sort((a, b) => TASK_STATUSES.indexOf(a.status) - TASK_STATUSES.indexOf(b.status) || a.order_in_column - b.order_in_column);

  const active = [milestoneFilter, status, priority, type, q].filter(Boolean).length;
  const clear = () => {
    setQuery("");
    setStatus("");
    setPriority("");
    setType("");
    onMilestoneFilter(null);
  };
  const showMilestone = !milestoneFilter;

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      {/* Filter bar */}
      <div role="search" aria-label="Filter tasks" className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-[minmax(0,1.4fr)_repeat(4,minmax(0,1fr))]">
          <label className="relative col-span-2 min-w-0 md:col-span-4 xl:col-span-1">
            <span className="sr-only">Search tasks</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks…"
              className={cn(
                "h-10 w-full rounded-xl border bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f0fbd]/20",
                q ? "border-[#0f0fbd]/50" : "border-slate-200",
              )}
            />
          </label>
          <FilterSelect label="Milestone" value={milestoneFilter} onChange={(v) => onMilestoneFilter(v || null)}>
            <option value="">All milestones</option>
            {milestones.map((m) => (
              <option key={m.name} value={m.name}>
                {milestoneLabel(m)}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Status" value={status} onChange={(v) => setStatus(v as TaskStatus | "")}>
            <option value="">All statuses</option>
            {TASK_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s} ({tasks.filter((t) => t.status === s).length})
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Priority" value={priority} onChange={(v) => setPriority(v as TaskPriority | "")}>
            <option value="">All priorities</option>
            {TASK_PRIORITIES.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect label="Task type" value={type} onChange={(v) => setType(v as TypeFilter)}>
            <option value="">All types</option>
            <option value="template">Template tasks</option>
            <option value="custom">My tasks</option>
          </FilterSelect>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-slate-500">
          <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
          <span aria-live="polite" data-results>
            {active ? `Showing ${rows.length} of ${tasks.length} tasks` : `${tasks.length} tasks`}
          </span>
          {active > 0 && (
            <button type="button" onClick={clear} className="inline-flex min-h-7 items-center gap-1 rounded-lg px-2 font-bold text-[#0f0fbd] transition hover:bg-[#0f0fbd]/5">
              <X className="h-3.5 w-3.5" aria-hidden /> Clear filters
            </button>
          )}
          {!readOnly && (
            <button
              type="button"
              onClick={() => onAdd(status || "To Do")}
              className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 font-bold text-slate-600 transition hover:bg-white hover:text-[#0f0fbd]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add task
            </button>
          )}
        </div>
      </div>

      {/* Table */}
      <div
        aria-hidden
        className={cn("hidden items-center gap-x-3 border-b border-slate-200 px-4 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400 md:grid", listCols(showMilestone))}
      >
        <span />
        <span>Task</span>
        <span>Status</span>
        {showMilestone && <span className="hidden xl:block">Milestone</span>}
        <span>Priority</span>
        <span className="hidden xl:block">Assignee</span>
        <span className="hidden xl:block">Due</span>
        <span className="hidden xl:block">Subtasks</span>
        <span />
      </div>
      {rows.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-6 py-10 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
            <Search className="h-5 w-5" aria-hidden />
          </span>
          <p className="text-sm font-bold text-slate-900">{tasks.length ? "No tasks match these filters" : "No tasks in this milestone yet"}</p>
          {active > 0 ? (
            <VLButton size="sm" variant="outline" onClick={clear}>
              Clear filters
            </VLButton>
          ) : readOnly ? null : (
            <VLButton size="sm" onClick={() => onAdd("To Do")}>
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add a task
            </VLButton>
          )}
        </div>
      ) : (
        <ul aria-label="Tasks" className="divide-y divide-slate-100">
          {rows.map((t) => (
            <ListRow key={t.name} t={t} milestone={msOf(t)} showMilestone={showMilestone} onOpen={() => onOpen(t)} onMove={(s) => onMove(t, s)} gate={gateOf?.(t)} readOnly={readOnly} />
          ))}
        </ul>
      )}
    </div>
  );
}

export default function TaskKanbanBoard({
  tasks,
  milestones,
  filteredBy,
  view,
  onOpen,
  onMove,
  onAdd,
  onMilestoneFilter,
  gateOf,
  readOnly = false,
}: {
  tasks: VentureTask[];
  milestones: VentureMilestone[];
  filteredBy: VentureMilestone | null;
  view: "board" | "list";
  onOpen: (t: VentureTask) => void;
  onMove: (t: VentureTask, s: TaskStatus) => void;
  onAdd: (s: TaskStatus) => void;
  /** List view's milestone filter (shared with the roadmap strip). */
  onMilestoneFilter: (name: string | null) => void;
  /** Open prerequisites / subtasks per task, for the Blocked and "subtasks left" badges. */
  gateOf?: (t: VentureTask) => TaskGate;
  /** Viewers: no drag-and-drop, "Move to" or add buttons. */
  readOnly?: boolean;
}) {
  const [dragging, setDragging] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const byName = Object.fromEntries(milestones.map((m) => [m.name, m]));
  const msOf = (t: VentureTask) => (!filteredBy && t.milestone ? byName[t.milestone] : undefined);
  const columns = TASK_STATUSES.map((s) => ({
    status: s,
    items: tasks.filter((t) => t.status === s).sort((a, b) => a.order_in_column - b.order_in_column),
  }));

  const drop = (status: TaskStatus, name: string) => {
    const t = tasks.find((x) => x.name === name);
    setOver(null);
    setDragging(null);
    if (t && t.status !== status) onMove(t, status);
  };

  if (view === "list") {
    return (
      <TaskList
        tasks={tasks}
        milestones={milestones}
        milestoneFilter={filteredBy?.name ?? ""}
        onMilestoneFilter={onMilestoneFilter}
        msOf={msOf}
        onOpen={onOpen}
        onMove={onMove}
        onAdd={onAdd}
        gateOf={gateOf}
        readOnly={readOnly}
      />
    );
  }

  return (
    <>
      {tasks.length === 0 && <EmptyBoard filteredBy={filteredBy} onAdd={readOnly ? undefined : () => onAdd("To Do")} compact />}
      <div className="vl-scrollbar-none -mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-5 xl:overflow-visible">
        {columns.map(({ status, items }) => (
          <section
            key={status}
            aria-label={`${status} (${items.length})`}
            onDragOver={(e) => {
              if (!dragging) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              if (over !== status) setOver(status);
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver((o) => (o === status ? null : o));
            }}
            onDrop={(e) => {
              e.preventDefault();
              drop(status, e.dataTransfer.getData("text/plain") || dragging || "");
            }}
            className={cn(
              "flex min-w-[280px] max-w-[300px] shrink-0 snap-start flex-col rounded-2xl bg-slate-100/70 p-2.5 ring-1 ring-inset ring-slate-200/70 transition xl:min-w-0 xl:max-w-none",
              over === status && cn("bg-white ring-2", STATUS_TONE[status].drop),
            )}
          >
            <header className="flex items-center gap-2 px-1 pb-2">
              <span className={cn("h-2 w-2 rounded-full", STATUS_TONE[status].dot)} aria-hidden />
              <h3 className={cn("text-xs font-extrabold uppercase tracking-wide", STATUS_TONE[status].head)}>{status}</h3>
              <span className="ml-auto rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200">{items.length}</span>
            </header>
            {items.length === 0 ? (
              <p className={cn("rounded-xl border border-dashed py-6 text-center text-[11px] font-semibold", over === status ? "border-transparent text-slate-500" : "border-slate-300/80 text-slate-400")}>
                {over === status ? "Drop here" : "Nothing here"}
              </p>
            ) : (
              <ul className="space-y-2">
                {items.map((t) => (
                  <TaskCard
                    key={t.name}
                    t={t}
                    milestone={msOf(t)}
                    onOpen={() => onOpen(t)}
                    onMove={(s) => onMove(t, s)}
                    onDragStart={() => setDragging(t.name)}
                    onDragEnd={() => {
                      setDragging(null);
                      setOver(null);
                    }}
                    dragging={dragging === t.name}
                    gate={gateOf?.(t)}
                    readOnly={readOnly}
                  />
                ))}
              </ul>
            )}
            {!readOnly && (
              <button
                type="button"
                onClick={() => onAdd(status)}
                aria-label={`Add task to ${status}`}
                className="mt-2 inline-flex min-h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold text-slate-500 transition hover:bg-white hover:text-[#0f0fbd]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add
              </button>
            )}
          </section>
        ))}
      </div>
    </>
  );
}

function EmptyBoard({ filteredBy, onAdd, compact }: { filteredBy: VentureMilestone | null; onAdd?: () => void; compact?: boolean }) {
  return (
    <div className={cn("mb-3 flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white px-6 text-center", compact ? "py-6" : "py-10")}>
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <Inbox className="h-5 w-5" aria-hidden />
      </span>
      <p className="text-sm font-bold text-slate-900">{filteredBy ? `No tasks in “${filteredBy.title}” yet` : "No tasks yet"}</p>
      <p className="max-w-sm text-xs text-slate-500">Break your milestones into small, doable tasks and move them across the board as you go.</p>
      {onAdd && (
        <button type="button" onClick={onAdd} className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#0f0fbd] px-3 text-xs font-bold text-white hover:bg-[#2e2ed9]">
          <Plus className="h-3.5 w-3.5" aria-hidden /> Add a task
        </button>
      )}
    </div>
  );
}
