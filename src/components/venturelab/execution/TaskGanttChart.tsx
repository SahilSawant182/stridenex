"use client";

import { useCallback, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Crosshair, Lock, Search, SlidersHorizontal, X } from "lucide-react";
import { TASK_PRIORITIES, type TaskPriority, type TaskStatus, type VentureMilestone, type VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { FilterSelect } from "./TaskKanbanBoard";
import { MilestoneStatusBadge } from "./MilestoneStrip";
import type { TaskGate } from "./useExecution";

/* ------------------------------------------------------------------ dates */

/** Dates are handled as whole UTC day numbers so DST never shifts a bar. */
const DAY_MS = 86_400_000;
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
function dayOf(iso?: string | null): number | null {
  const m = iso?.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? Math.floor(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY_MS) : null;
}
const utc = (n: number) => new Date(n * DAY_MS);
const fmt = (n: number) => {
  const d = utc(n);
  return `${d.getUTCDate()} ${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
};
const todayNum = () => {
  const d = new Date();
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY_MS);
};

export interface GanttSpan {
  start: number;
  /** Inclusive last day. */
  end: number;
  /** True when start or end was inferred (dashed bar). */
  estimated: boolean;
}

/**
 * Where a task sits on the timeline.
 * Start: start_date → due_date − 5 days (not before the venture / task was created) → creation.
 * End: end_date → due_date → start. Always end ≥ start (a 1-day bar at minimum).
 */
export function taskSpan(t: VentureTask, ventureCreatedAt?: string | null, today = todayNum()): GanttSpan {
  const created = dayOf(t.creation) ?? dayOf(ventureCreatedAt) ?? today;
  const floor = dayOf(ventureCreatedAt) ?? dayOf(t.creation);
  const due = dayOf(t.due_date);
  const explicitStart = dayOf(t.start_date);
  const explicitEnd = dayOf(t.end_date);
  let start = explicitStart ?? (due !== null ? Math.min(due, Math.max(due - 5, floor ?? -Infinity)) : created);
  let end = explicitEnd ?? due ?? start;
  if (end < start) {
    if (explicitEnd !== null && explicitStart === null) start = end;
    else end = start;
  }
  return { start, end, estimated: explicitStart === null || explicitEnd === null };
}

/* ----------------------------------------------------------------- styles */

const BAR: Record<TaskStatus, { solid: string; est: string }> = {
  Done: { solid: "bg-emerald-500 text-white", est: "bg-emerald-50 text-emerald-900 border-emerald-500" },
  "In Progress": { solid: "bg-indigo-500 text-white", est: "bg-indigo-50 text-indigo-900 border-indigo-500" },
  "In Review": { solid: "bg-amber-400 text-amber-950", est: "bg-amber-50 text-amber-900 border-amber-500" },
  "To Do": { solid: "bg-slate-400 text-white", est: "bg-slate-50 text-slate-700 border-slate-400" },
  Backlog: { solid: "bg-slate-400 text-white", est: "bg-slate-50 text-slate-700 border-slate-400" },
};

type Zoom = "day" | "week" | "month";
const PX_PER_DAY: Record<Zoom, number> = { day: 40, week: 16, month: 5 };
const HEAD_H = 48;
const MS_H = 44;
const TASK_H = 36;
const BAR_H = 22;

/** ≥640px → wide label column; phones get ~140px. */
function useWide() {
  return useSyncExternalStore(
    (cb) => {
      const mq = window.matchMedia("(min-width: 640px)");
      mq.addEventListener("change", cb);
      return () => mq.removeEventListener("change", cb);
    },
    () => window.matchMedia("(min-width: 640px)").matches,
    () => true,
  );
}

const initials = (name?: string | null) =>
  (name ?? "")
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");

/* -------------------------------------------------------------- component */

type Row =
  | { kind: "ms"; key: string; m: VentureMilestone | null; tasks: VentureTask[]; y: number; collapsed: boolean }
  | { kind: "task"; key: string; t: VentureTask; span: GanttSpan; y: number };

interface Tip {
  t: VentureTask;
  x: number;
  y: number;
}

export default function TaskGanttChart({
  tasks,
  milestones,
  milestoneFilter,
  onMilestoneFilter,
  ventureCreatedAt,
  onOpen,
  gateOf,
}: {
  /** Already narrowed by milestone + assignee. */
  tasks: VentureTask[];
  milestones: VentureMilestone[];
  milestoneFilter: string;
  onMilestoneFilter: (name: string | null) => void;
  ventureCreatedAt?: string | null;
  onOpen: (t: VentureTask) => void;
  gateOf?: (t: VentureTask) => TaskGate;
}) {
  const wide = useWide();
  const LEFT = wide ? 288 : 140;
  const [zoom, setZoom] = useState<Zoom>("week");
  const [query, setQuery] = useState("");
  const [priority, setPriority] = useState<TaskPriority | "">("");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  const [tip, setTip] = useState<Tip | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const today = todayNum();
  const ppd = PX_PER_DAY[zoom];

  const q = query.trim().toLowerCase();
  const filtering = !!q || !!priority;
  const shown = tasks.filter((t) => (!priority || t.priority === priority) && (!q || t.title.toLowerCase().includes(q) || (t.description ?? "").toLowerCase().includes(q)));

  const spans = useMemo(() => new Map(shown.map((t) => [t.name, taskSpan(t, ventureCreatedAt, today)])), [shown, ventureCreatedAt, today]);

  /* Groups: milestones by sequence (empty ones only when nothing narrows the list), then loose tasks. */
  const groups = useMemo(() => {
    const known = new Set(milestones.map((m) => m.name));
    const byStart = (a: VentureTask, b: VentureTask) => spans.get(a.name)!.start - spans.get(b.name)!.start || a.order_in_column - b.order_in_column;
    const out: { key: string; m: VentureMilestone | null; tasks: VentureTask[] }[] = [...milestones]
      .filter((m) => !milestoneFilter || m.name === milestoneFilter)
      .sort((a, b) => a.sequence - b.sequence)
      .map((m) => ({ key: m.name, m, tasks: shown.filter((t) => t.milestone === m.name).sort(byStart) }))
      .filter((g) => g.tasks.length || !filtering);
    const loose = shown.filter((t) => !t.milestone || !known.has(t.milestone)).sort(byStart);
    if (loose.length) out.push({ key: "__none", m: null, tasks: loose });
    return out;
  }, [milestones, milestoneFilter, shown, spans, filtering]);

  /* Rows with y offsets. */
  const rows: Row[] = [];
  let y = 0;
  for (const g of groups) {
    const isCollapsed = collapsed.has(g.key);
    rows.push({ kind: "ms", key: g.key, m: g.m, tasks: g.tasks, y, collapsed: isCollapsed });
    y += MS_H;
    if (!isCollapsed)
      for (const t of g.tasks) {
        rows.push({ kind: "task", key: t.name, t, span: spans.get(t.name)!, y });
        y += TASK_H;
      }
  }
  const bodyH = y;

  /* Milestone summary spans. */
  const msSpan = (m: VentureMilestone | null, list: VentureTask[]) => {
    const target = dayOf(m?.target_date);
    if (!list.length) return target === null ? null : { start: target, end: target, target };
    const start = Math.min(...list.map((t) => spans.get(t.name)!.start));
    const end = Math.max(...list.map((t) => spans.get(t.name)!.end), target ?? -Infinity);
    return { start, end, target };
  };

  /* Timeline range: earliest − 7 days … latest + 14 days (today always included). */
  const points = [today, ...[...spans.values()].flatMap((s) => [s.start, s.end]), ...milestones.map((m) => dayOf(m.target_date)).filter((n): n is number => n !== null)];
  const first = Math.min(...points) - 7;
  const last = Math.max(...points) + 14;
  const days = last - first + 1;
  const width = days * ppd;
  const xOf = (n: number) => (n - first) * ppd;

  /* Ticks + month bands. */
  const ticks: { x: number; label: string; strong?: boolean }[] = [];
  const months: { x: number; w: number; label: string }[] = [];
  for (let n = first; n <= last; n++) {
    const d = utc(n);
    if (d.getUTCDate() === 1 || n === first) {
      const next = Math.floor(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1) / DAY_MS);
      months.push({ x: xOf(n), w: (Math.min(next, last + 1) - n) * ppd, label: zoom === "month" ? MON[d.getUTCMonth()] : `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` });
    }
    if (zoom === "day") ticks.push({ x: xOf(n), label: String(d.getUTCDate()), strong: d.getUTCDay() === 1 });
    else if (zoom === "week" && d.getUTCDay() === 1) ticks.push({ x: xOf(n), label: String(d.getUTCDate()), strong: true });
    else if (zoom === "month" && d.getUTCDate() === 1) ticks.push({ x: xOf(n), label: String(d.getUTCFullYear()).slice(2), strong: true });
  }

  /* Centre the today line in the visible timeline. */
  const centreToday = useCallback(() => {
    const el = scroller.current;
    if (!el) return;
    el.scrollLeft = Math.max(0, (today - first) * ppd + ppd / 2 - (el.clientWidth - LEFT) / 2);
  }, [today, first, ppd, LEFT]);
  useLayoutEffect(() => {
    centreToday();
    // Re-centre only when the scale changes, not on every data update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, LEFT]);

  /* Dependency arrows (collapsed groups anchor to their summary bar). */
  const rowOfTask = new Map<string, { y: number; h: number; x1: number; x2: number }>();
  const groupOf = new Map<string, string>();
  for (const g of groups) for (const t of g.tasks) groupOf.set(t.name, g.key);
  for (const r of rows) {
    if (r.kind === "task") rowOfTask.set(r.key, { y: r.y, h: TASK_H, x1: xOf(r.span.start), x2: xOf(r.span.end + 1) });
  }
  const anchor = (name: string) => {
    const direct = rowOfTask.get(name);
    if (direct) return { ...direct, key: name };
    const gk = groupOf.get(name);
    const r = gk ? rows.find((row) => row.kind === "ms" && row.key === gk && row.collapsed) : undefined;
    if (!r || r.kind !== "ms") return null;
    const s = msSpan(r.m, r.tasks);
    return s ? { y: r.y, h: MS_H, x1: xOf(s.start), x2: xOf(s.end + 1), key: r.key } : null;
  };
  const statusOf = new Map(tasks.map((t) => [t.name, t.status]));
  const arrows: { key: string; from: string; to: string; d: string; done: boolean }[] = [];
  for (const t of shown) {
    for (const dep of t.dependencies) {
      const a = anchor(dep.depends_on_task);
      const b = anchor(t.name);
      // Both ends folded into the same collapsed milestone → nothing to draw.
      if (!a || !b || a.key === b.key) continue;
      const sx = a.x2;
      const sy = a.y + a.h / 2;
      const ex = b.x1;
      const ey = b.y + b.h / 2;
      const gap = 8;
      const d =
        ex - gap >= sx + gap
          ? `M${sx},${sy} H${sx + gap} V${ey} H${ex}`
          : `M${sx},${sy} H${sx + gap} V${ey - (ey > sy ? b.h / 2 : -b.h / 2)} H${ex - gap} V${ey} H${ex}`;
      const done = (statusOf.get(dep.depends_on_task) ?? dep.depends_on_status) === "Done";
      arrows.push({ key: `${dep.depends_on_task}->${t.name}`, from: dep.depends_on_task, to: t.name, d, done });
    }
  }

  const allCollapsed = groups.length > 0 && groups.every((g) => collapsed.has(g.key));
  const toggleAll = () => setCollapsed(allCollapsed ? new Set() : new Set(groups.map((g) => g.key)));
  const toggle = (k: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const active = [milestoneFilter, priority, q].filter(Boolean).length;
  const msTitle = (name?: string | null) => milestones.find((m) => m.name === name);

  const showTip = (t: VentureTask) => (e: React.MouseEvent) => setTip({ t, x: e.clientX, y: e.clientY });
  const hideTip = () => setTip(null);

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-gantt>
      {/* Filter bar + toolbar */}
      <div role="search" aria-label="Filter timeline" className="space-y-3 border-b border-slate-200 bg-slate-50/70 p-3 sm:p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-[minmax(0,1.4fr)_repeat(2,minmax(0,1fr))]">
          <label className="relative col-span-2 min-w-0 md:col-span-1">
            <span className="sr-only">Search tasks</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search tasks…"
              data-gantt-search
              className={cn(
                "h-10 w-full rounded-xl border bg-white pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#0f0fbd]/20",
                q ? "border-[#0f0fbd]/50" : "border-slate-200",
              )}
            />
          </label>
          <FilterSelect label="Milestone" value={milestoneFilter} onChange={(v) => onMilestoneFilter(v || null)}>
            <option value="">All milestones</option>
            {[...milestones]
              .sort((a, b) => a.sequence - b.sequence)
              .map((m) => (
                <option key={m.name} value={m.name}>
                  M{m.sequence} · {m.title}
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
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="Zoom" className="inline-flex rounded-xl bg-slate-200/60 p-1">
            {(["day", "week", "month"] as const).map((z) => (
              <button
                key={z}
                type="button"
                role="radio"
                aria-checked={zoom === z}
                data-gantt-zoom={z}
                onClick={() => setZoom(z)}
                className={cn("min-h-8 rounded-lg px-2.5 text-xs font-bold capitalize transition", zoom === z ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
              >
                {z}
              </button>
            ))}
          </div>
          <button type="button" onClick={centreToday} data-gantt-today className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50">
            <Crosshair className="h-3.5 w-3.5 text-red-500" aria-hidden /> Today
          </button>
          <button type="button" onClick={toggleAll} data-gantt-toggle-all disabled={!groups.length} className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-40">
            {allCollapsed ? <ChevronsUpDown className="h-3.5 w-3.5" aria-hidden /> : <ChevronsDownUp className="h-3.5 w-3.5" aria-hidden />}
            {allCollapsed ? "Expand all" : "Collapse all"}
          </button>
          <span className="ml-auto inline-flex items-center gap-2 text-xs font-semibold text-slate-500">
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden />
            <span aria-live="polite" data-results>
              {active ? `Showing ${shown.length} of ${tasks.length} tasks` : `${tasks.length} tasks`}
            </span>
            {active > 0 && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPriority("");
                  onMilestoneFilter(null);
                }}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-bold text-[#0f0fbd] hover:bg-[#0f0fbd]/10"
              >
                <X className="h-3 w-3" aria-hidden /> Clear
              </button>
            )}
          </span>
        </div>
      </div>

      {groups.length === 0 ? (
        <p className="p-8 text-center text-sm text-slate-500">No tasks match these filters.</p>
      ) : (
        <div ref={scroller} className="relative max-w-full overflow-x-auto overscroll-x-contain" data-gantt-scroller onScroll={hideTip}>
          <div className="relative" style={{ width: LEFT + width }}>
            {/* Header */}
            <div className="flex border-b border-slate-200 bg-white" style={{ height: HEAD_H }}>
              <div className="sticky left-0 z-30 flex shrink-0 items-end border-r border-slate-200 bg-white px-3 pb-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500" style={{ width: LEFT }}>
                Milestone / Task
              </div>
              <div className="relative shrink-0" style={{ width }}>
                {months.map((m) => (
                  <div key={m.x} className="absolute top-0 h-6 truncate border-l border-slate-200 px-1.5 pt-1 text-[11px] font-bold text-slate-700" style={{ left: m.x, width: m.w }}>
                    {m.w >= 32 ? m.label : null}
                  </div>
                ))}
                {zoom !== "month" &&
                  ticks.map((t) => (
                    <div key={t.x} className="absolute bottom-0 h-6 pl-1 pt-1 text-[10px] font-semibold tabular-nums text-slate-500" style={{ left: t.x, width: zoom === "day" ? ppd : 7 * ppd }}>
                      {t.label}
                    </div>
                  ))}
              </div>
            </div>

            {/* Body */}
            <div className="relative" style={{ height: bodyH }}>
              {/* Grid lines + today line (behind rows' content, in the timeline area) */}
              <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: LEFT, width }}>
                {ticks.map((t) => (
                  <div key={t.x} className={cn("absolute inset-y-0 w-px", t.strong ? "bg-slate-100" : "bg-slate-50")} style={{ left: t.x }} />
                ))}
                <div data-gantt-today-line className="absolute inset-y-0 z-10 w-0.5 bg-red-500/70" style={{ left: xOf(today) + ppd / 2 }}>
                  <span className="absolute -left-1 -top-1 h-2.5 w-2.5 rounded-full bg-red-500" />
                </div>
              </div>

              {rows.map((r) =>
                r.kind === "ms" ? (
                  <MilestoneRow key={`ms-${r.key}`} r={r} left={LEFT} width={width} span={msSpan(r.m, r.tasks)} xOf={xOf} onToggle={() => toggle(r.key)} />
                ) : (
                  <div key={r.key} data-gantt-row={r.key} className="absolute inset-x-0 flex border-b border-slate-100" style={{ top: r.y, height: TASK_H }}>
                    <button
                      type="button"
                      onClick={() => onOpen(r.t)}
                      onMouseMove={showTip(r.t)}
                      onMouseLeave={hideTip}
                      aria-label={`Open task ${r.t.title}`}
                      className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-slate-200 bg-white pl-6 pr-2 text-left text-xs text-slate-800 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f0fbd]/40 sm:pl-9"
                      style={{ width: LEFT }}
                    >
                      {r.t.is_blocked && <Lock className="h-3 w-3 shrink-0 text-amber-600" aria-label="Blocked" />}
                      <span className="min-w-0 flex-1 truncate font-medium" data-gantt-title>
                        {r.t.title}
                      </span>
                      {wide && (
                        <span title={r.t.assigned_to_name ?? "Unassigned"} className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold", r.t.assigned_to ? "bg-[#0f0fbd]/10 text-[#0f0fbd]" : "border border-dashed border-slate-300 text-slate-400")}>
                          {r.t.assigned_to ? initials(r.t.assigned_to_name ?? r.t.assigned_to) : "–"}
                        </span>
                      )}
                    </button>
                    <div className="relative shrink-0" style={{ width }}>
                      <TaskBar t={r.t} span={r.span} x={xOf(r.span.start)} w={(r.span.end - r.span.start + 1) * ppd} overdue={Boolean(r.t.end_date || r.t.due_date) && r.span.end < today && r.t.status !== "Done"} onOpen={() => onOpen(r.t)} onTip={showTip(r.t)} onLeave={hideTip} />
                    </div>
                  </div>
                ),
              )}

              {/* Dependency arrows */}
              <svg aria-hidden className="pointer-events-none absolute top-0 z-[15] overflow-visible" style={{ left: LEFT, width, height: bodyH }} width={width} height={bodyH}>
                <defs>
                  <marker id="vl-gantt-open" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M0,0 L8,4 L0,8 z" fill="#d97706" />
                  </marker>
                  <marker id="vl-gantt-done" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M0,0 L8,4 L0,8 z" fill="#10b981" />
                  </marker>
                </defs>
                {arrows.map((a) => (
                  <path key={a.key} data-gantt-arrow={a.key} data-state={a.done ? "done" : "open"} d={a.d} fill="none" stroke={a.done ? "#10b981" : "#d97706"} strokeWidth={1.5} strokeDasharray={a.done ? undefined : "4 3"} markerEnd={`url(#vl-gantt-${a.done ? "done" : "open"})`} />
                ))}
              </svg>
            </div>
          </div>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-slate-200 px-3 py-2.5 text-[11px] font-semibold text-slate-500 sm:px-4">
        {(
          [
            ["Done", "bg-emerald-500"],
            ["In Progress", "bg-indigo-500"],
            ["In Review", "bg-amber-400"],
            ["To Do / Backlog", "bg-slate-400"],
          ] as const
        ).map(([l, c]) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2.5 w-4 rounded-sm", c)} /> {l}
          </span>
        ))}
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm border-2 border-dashed border-slate-400" /> Estimated dates
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm ring-2 ring-red-500" /> Overdue
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg width="18" height="8" aria-hidden>
            <path d="M0,4 H14" stroke="#d97706" strokeWidth="1.5" strokeDasharray="4 3" />
          </svg>
          Waiting on prerequisite
        </span>
      </div>

      {tip && <Tooltip tip={tip} span={spans.get(tip.t.name)} milestone={msTitle(tip.t.milestone)} gate={gateOf?.(tip.t)} />}
    </div>
  );
}

/* ----------------------------------------------------------------- pieces */

function MilestoneRow({
  r,
  left,
  width,
  span,
  xOf,
  onToggle,
}: {
  r: Extract<Row, { kind: "ms" }>;
  left: number;
  width: number;
  span: { start: number; end: number; target: number | null } | null;
  xOf: (n: number) => number;
  onToggle: () => void;
}) {
  const pct = Math.round(r.m?.completion_percent ?? 0);
  const label = r.m ? `M${r.m.sequence} · ${r.m.title}` : "No milestone";
  return (
    <div data-gantt-milestone={r.key} data-collapsed={r.collapsed ? "1" : "0"} className="absolute inset-x-0 flex border-b border-slate-200 bg-slate-50/80" style={{ top: r.y, height: MS_H }}>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={!r.collapsed}
        aria-label={`${r.collapsed ? "Expand" : "Collapse"} ${label}`}
        className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 border-r border-slate-200 bg-slate-50 px-2 text-left transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f0fbd]/40"
        style={{ width: left }}
      >
        {r.collapsed ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" aria-hidden /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" aria-hidden />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-bold text-slate-900" title={label}>
            {label}
          </span>
          <span className="mt-0.5 flex items-center gap-1.5">
            {r.m && <span className="hidden sm:inline-flex">{<MilestoneStatusBadge status={r.m.status} />}</span>}
            <span className="text-[11px] font-bold tabular-nums text-slate-600">{r.m ? `${pct}%` : `${r.tasks.length} tasks`}</span>
          </span>
        </span>
      </button>
      <div className="relative shrink-0" style={{ width }}>
        {span && span.end >= span.start && r.tasks.length > 0 && (
          <div
            data-gantt-summary={r.key}
            title={`${label}: ${fmt(span.start)} → ${fmt(span.end)} · ${pct}%`}
            className="absolute top-1/2 h-3 -translate-y-1/2 overflow-hidden rounded-full bg-slate-300/70"
            style={{ left: xOf(span.start), width: Math.max(xOf(span.end + 1) - xOf(span.start), 6) }}
          >
            <div className="h-full rounded-full bg-[#0f0fbd]" style={{ width: `${pct}%` }} />
          </div>
        )}
        {span?.target != null && (
          <span
            data-gantt-target={r.key}
            title={`Target: ${fmt(span.target)}`}
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 border-white bg-[#0f0fbd] shadow"
            style={{ left: xOf(span.target + 1) }}
          />
        )}
      </div>
    </div>
  );
}

function TaskBar({
  t,
  span,
  x,
  w,
  overdue,
  onOpen,
  onTip,
  onLeave,
}: {
  t: VentureTask;
  span: GanttSpan;
  x: number;
  w: number;
  overdue: boolean;
  onOpen: () => void;
  onTip: (e: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const tone = BAR[t.status];
  return (
    <button
      type="button"
      onClick={onOpen}
      onMouseMove={onTip}
      onMouseLeave={onLeave}
      data-gantt-bar={t.name}
      data-status={t.status}
      data-estimated={span.estimated ? "1" : "0"}
      data-overdue={overdue ? "1" : "0"}
      aria-label={`${t.title}: ${fmt(span.start)} to ${fmt(span.end)}${span.estimated ? " (estimated)" : ""}`}
      className={cn(
        "absolute top-1/2 z-[16] flex -translate-y-1/2 items-center gap-1 overflow-hidden rounded-md px-1.5 text-left text-[11px] font-semibold shadow-sm transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]",
        span.estimated ? cn("border-2 border-dashed", tone.est) : tone.solid,
        overdue && "ring-2 ring-red-500 ring-offset-1",
      )}
      style={{ left: x, width: Math.max(w, 6), height: BAR_H }}
    >
      {t.is_blocked && w > 30 && <Lock className="h-3 w-3 shrink-0" aria-hidden />}
      {w > 48 && <span className="truncate">{t.title}</span>}
    </button>
  );
}

function Tooltip({ tip, span, milestone, gate }: { tip: Tip; span?: GanttSpan; milestone?: VentureMilestone; gate?: TaskGate }) {
  const W = 280;
  const vw = typeof window === "undefined" ? 1024 : window.innerWidth;
  const left = Math.min(tip.x + 14, vw - W - 8);
  const blockers = gate?.blockers ?? [];
  return (
    <div role="tooltip" data-gantt-tooltip className="pointer-events-none fixed z-[60] rounded-xl bg-slate-900 p-3 text-xs text-slate-100 shadow-xl" style={{ left: Math.max(8, left), top: tip.y + 16, width: W }}>
      <p className="font-bold text-white">{tip.t.title}</p>
      <dl className="mt-1.5 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <dt className="text-slate-400">Milestone</dt>
        <dd className="truncate">{milestone ? `M${milestone.sequence} · ${milestone.title}` : "—"}</dd>
        <dt className="text-slate-400">Status</dt>
        <dd>{tip.t.status}</dd>
        <dt className="text-slate-400">Priority</dt>
        <dd>{tip.t.priority}</dd>
        <dt className="text-slate-400">Assignee</dt>
        <dd className="truncate">{tip.t.assigned_to_name || tip.t.assigned_to || "Unassigned"}</dd>
        {span && (
          <>
            <dt className="text-slate-400">Dates</dt>
            <dd>
              {fmt(span.start)} → {fmt(span.end)}
            </dd>
          </>
        )}
      </dl>
      {blockers.length > 0 && <p className="mt-1.5 text-amber-300">Blocked by {blockers.map((b) => b.title).join(", ")}</p>}
      {span?.estimated && <p className="mt-1.5 italic text-slate-400">Estimated from due/created date — click to set Start &amp; End dates</p>}
    </div>
  );
}
