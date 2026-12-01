"use client";

import { useState } from "react";
import { ArrowRightLeft, CalendarDays, Check, CheckSquare, Flag, GripVertical, Inbox, Plus } from "lucide-react";
import { TASK_STATUSES, type TaskPriority, type TaskStatus, type VentureMilestone, type VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { Dropdown, DropdownContent, DropdownItem, DropdownLabel, DropdownTrigger } from "../shared/primitives";
import { dueInfo } from "./dates";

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
      <CheckSquare className="h-3 w-3" aria-hidden /> ✓ {done}/{t.checklist.length}
    </span>
  );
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
}: {
  t: VentureTask;
  milestone?: VentureMilestone;
  onOpen: () => void;
  onMove: (s: TaskStatus) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  dragging: boolean;
}) {
  const done = t.status === "Done";
  const due = dueInfo(t.due_date, done);
  return (
    <li
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData("text/plain", t.name);
        e.dataTransfer.effectAllowed = "move";
        onDragStart();
      }}
      onDragEnd={onDragEnd}
      data-task={t.name}
      className={cn(
        "group relative cursor-grab rounded-xl border bg-white p-3 shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition hover:-translate-y-px hover:shadow-md active:cursor-grabbing",
        done ? "border-emerald-200" : "border-slate-200",
        dragging && "rotate-1 opacity-50",
      )}
    >
      <div className="flex items-center gap-1.5">
        <PriorityBadge priority={t.priority} />
        {!t.is_custom && <span className="rounded-full bg-indigo-50 px-1.5 py-0.5 text-[10px] font-bold text-indigo-700">Template</span>}
        <GripVertical className="ml-auto hidden h-4 w-4 text-slate-300 lg:block" aria-hidden />
        <MoveMenu task={t} onMove={onMove} className="-my-1 -mr-1.5" />
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`Open task: ${t.title}`}
        className="mt-1.5 block w-full text-left after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-[#0f0fbd]/50"
      >
        <span className={cn("line-clamp-2 text-[13px] font-semibold leading-snug text-slate-900", done && "text-slate-500 line-through decoration-slate-300")}>{t.title}</span>
      </button>
      {milestone && (
        <p className="mt-2 inline-flex max-w-full items-center gap-1 rounded-md bg-slate-50 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-inset ring-slate-100">
          <Flag className="h-3 w-3 shrink-0" aria-hidden />
          <span className="truncate">
            M{milestone.sequence} · {milestone.title}
          </span>
        </p>
      )}
      {(t.due_date || t.checklist.length > 0) && (
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-semibold">
          {t.due_date && (
            <span className={cn("inline-flex items-center gap-1", due.tone)}>
              <CalendarDays className="h-3 w-3" aria-hidden /> {due.label}
            </span>
          )}
          <ChecklistPill t={t} />
        </div>
      )}
    </li>
  );
}

function ListRow({ t, milestone, onOpen, onMove }: { t: VentureTask; milestone?: VentureMilestone; onOpen: () => void; onMove: (s: TaskStatus) => void }) {
  const done = t.status === "Done";
  const due = dueInfo(t.due_date, done);
  return (
    <li data-task={t.name} className="relative flex items-start gap-3 px-3 py-2.5 transition hover:bg-slate-50">
      <span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", STATUS_TONE[t.status].dot)} aria-hidden />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          aria-label={`Open task: ${t.title}`}
          className="block w-full text-left after:absolute after:inset-0 focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-[#0f0fbd]/50"
        >
          <span className={cn("line-clamp-2 text-sm font-semibold text-slate-900", done && "text-slate-500 line-through")}>{t.title}</span>
        </button>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold text-slate-500">
          <PriorityBadge priority={t.priority} />
          {milestone && <span className="max-w-[180px] truncate">M{milestone.sequence} · {milestone.title}</span>}
          {t.due_date && <span className={due.tone}>{due.label}</span>}
          <ChecklistPill t={t} />
        </div>
      </div>
      <MoveMenu task={t} onMove={onMove} />
    </li>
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
}: {
  tasks: VentureTask[];
  milestones: VentureMilestone[];
  filteredBy: VentureMilestone | null;
  view: "board" | "list";
  onOpen: (t: VentureTask) => void;
  onMove: (t: VentureTask, s: TaskStatus) => void;
  onAdd: (s: TaskStatus) => void;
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
    if (tasks.length === 0) return <EmptyBoard filteredBy={filteredBy} onAdd={() => onAdd("To Do")} />;
    return (
      <div className="space-y-3">
        {columns.map(({ status, items }) => (
          <section key={status} aria-label={`${status} (${items.length})`} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <header className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/70 px-3 py-2">
              <span className={cn("h-2 w-2 rounded-full", STATUS_TONE[status].dot)} aria-hidden />
              <h3 className={cn("text-xs font-extrabold uppercase tracking-wide", STATUS_TONE[status].head)}>{status}</h3>
              <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold tabular-nums text-slate-600 ring-1 ring-inset ring-slate-200">{items.length}</span>
              <button
                type="button"
                onClick={() => onAdd(status)}
                aria-label={`Add task to ${status}`}
                className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-lg px-2 text-xs font-bold text-[#0f0fbd] hover:bg-[#0f0fbd]/5"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden /> Add
              </button>
            </header>
            {items.length === 0 ? (
              <p className="px-3 py-3 text-xs font-medium text-slate-400">No tasks</p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {items.map((t) => (
                  <ListRow key={t.name} t={t} milestone={msOf(t)} onOpen={() => onOpen(t)} onMove={(s) => onMove(t, s)} />
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    );
  }

  return (
    <>
      {tasks.length === 0 && <EmptyBoard filteredBy={filteredBy} onAdd={() => onAdd("To Do")} compact />}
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
                  />
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => onAdd(status)}
              aria-label={`Add task to ${status}`}
              className="mt-2 inline-flex min-h-9 items-center justify-center gap-1 rounded-xl text-xs font-bold text-slate-500 transition hover:bg-white hover:text-[#0f0fbd]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden /> Add
            </button>
          </section>
        ))}
      </div>
    </>
  );
}

function EmptyBoard({ filteredBy, onAdd, compact }: { filteredBy: VentureMilestone | null; onAdd: () => void; compact?: boolean }) {
  return (
    <div className={cn("mb-3 flex flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 bg-white px-6 text-center", compact ? "py-6" : "py-10")}>
      <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-500">
        <Inbox className="h-5 w-5" aria-hidden />
      </span>
      <p className="text-sm font-bold text-slate-900">{filteredBy ? `No tasks in “${filteredBy.title}” yet` : "No tasks yet"}</p>
      <p className="max-w-sm text-xs text-slate-500">Break your milestones into small, doable tasks and move them across the board as you go.</p>
      <button type="button" onClick={onAdd} className="mt-1 inline-flex min-h-9 items-center gap-1 rounded-xl bg-[#0f0fbd] px-3 text-xs font-bold text-white hover:bg-[#2e2ed9]">
        <Plus className="h-3.5 w-3.5" aria-hidden /> Add a task
      </button>
    </div>
  );
}
