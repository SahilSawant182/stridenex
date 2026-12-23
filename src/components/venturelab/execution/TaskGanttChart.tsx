"use client";

import { useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ChevronDown, ChevronRight, Crosshair } from "lucide-react";
import type { TaskStatus, VentureMilestone, VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import type { TaskGate } from "./useExecution";

/* ------------------------------------------------------------------ dates */

/** Dates are whole UTC day numbers so DST never shifts a bar. */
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
  /** True when start or end was inferred (shown lighter). */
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

/** Solid colour for real dates, a lighter shade of the same colour for estimated ones. */
const TONE: Record<TaskStatus, { bar: string; light: string; dot: string }> = {
  Done: { bar: "bg-emerald-500", light: "bg-emerald-200", dot: "bg-emerald-500" },
  "In Progress": { bar: "bg-indigo-500", light: "bg-indigo-200", dot: "bg-indigo-500" },
  "In Review": { bar: "bg-amber-400", light: "bg-amber-200", dot: "bg-amber-400" },
  "To Do": { bar: "bg-slate-400", light: "bg-slate-200", dot: "bg-slate-300" },
  Backlog: { bar: "bg-slate-400", light: "bg-slate-200", dot: "bg-slate-300" },
};

type Zoom = "week" | "month";
const PX_PER_DAY: Record<Zoom, number> = { week: 16, month: 5 };
const HEAD_H = 36;
const ROW_H = 40;
const BAR_H = 20;

/** ≥640px → wide label column; phones get 140px. */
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

/* -------------------------------------------------------------- component */

type Row =
  | { kind: "ms"; key: string; m: VentureMilestone | null; tasks: VentureTask[]; y: number; collapsed: boolean }
  | { kind: "task"; key: string; t: VentureTask; span: GanttSpan; y: number };

export default function TaskGanttChart({
  tasks,
  milestones,
  ventureCreatedAt,
  onOpen,
  gateOf,
}: {
  /** Already narrowed by milestone + assignee. */
  tasks: VentureTask[];
  milestones: VentureMilestone[];
  ventureCreatedAt?: string | null;
  onOpen: (t: VentureTask) => void;
  gateOf?: (t: VentureTask) => TaskGate;
}) {
  const wide = useWide();
  const LEFT = wide ? 260 : 140;
  const [zoom, setZoom] = useState<Zoom>("week");
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set());
  /** The task under the pointer (or focused): its arrows and tooltip are shown. */
  const [hover, setHover] = useState<{ t: VentureTask; x: number; y: number } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const today = todayNum();
  const ppd = PX_PER_DAY[zoom];

  const spans = new Map(tasks.map((t) => [t.name, taskSpan(t, ventureCreatedAt, today)]));

  /* Groups: milestones by sequence, then tasks with no milestone. */
  const known = new Set(milestones.map((m) => m.name));
  const byStart = (a: VentureTask, b: VentureTask) => spans.get(a.name)!.start - spans.get(b.name)!.start || a.order_in_column - b.order_in_column;
  const groups: { key: string; m: VentureMilestone | null; tasks: VentureTask[] }[] = [...milestones]
    .sort((a, b) => a.sequence - b.sequence)
    .map((m) => ({ key: m.name, m, tasks: tasks.filter((t) => t.milestone === m.name).sort(byStart) }))
    .filter((g) => g.tasks.length);
  const loose = tasks.filter((t) => !t.milestone || !known.has(t.milestone)).sort(byStart);
  if (loose.length) groups.push({ key: "__none", m: null, tasks: loose });

  const rows: Row[] = [];
  let y = 0;
  for (const g of groups) {
    const isCollapsed = collapsed.has(g.key);
    rows.push({ kind: "ms", key: g.key, m: g.m, tasks: g.tasks, y, collapsed: isCollapsed });
    y += ROW_H;
    if (!isCollapsed)
      for (const t of g.tasks) {
        rows.push({ kind: "task", key: t.name, t, span: spans.get(t.name)!, y });
        y += ROW_H;
      }
  }
  const bodyH = y;

  /* Timeline range: earliest − 7 days … latest + 14 days (today always included). */
  const points = [today, ...[...spans.values()].flatMap((s) => [s.start, s.end])];
  const first = Math.min(...points) - 7;
  const last = Math.max(...points) + 14;
  const width = (last - first + 1) * ppd;
  const xOf = (n: number) => (n - first) * ppd;

  /* One header row: Mondays in Week zoom, 1st of the month in Month zoom. */
  const ticks: { x: number; label: string }[] = [];
  for (let n = first; n <= last; n++) {
    const d = utc(n);
    if (zoom === "week" && d.getUTCDay() === 1) ticks.push({ x: xOf(n), label: `${d.getUTCDate()} ${MON[d.getUTCMonth()]}` });
    if (zoom === "month" && d.getUTCDate() === 1) ticks.push({ x: xOf(n), label: `${MON[d.getUTCMonth()]} ${d.getUTCFullYear()}` });
  }

  const todayX = (today - first) * ppd + ppd / 2;
  const centreToday = useCallback(() => {
    const el = scroller.current;
    if (el) el.scrollLeft = Math.max(0, todayX - (el.clientWidth - LEFT) / 2);
  }, [todayX, LEFT]);
  useLayoutEffect(() => {
    centreToday();
    // Re-centre only when the scale changes, not on every data update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, LEFT]);

  /* Arrows only for the hovered task: what it waits on, and what waits on it. */
  const taskRows = new Map<string, Extract<Row, { kind: "task" }>>();
  for (const r of rows) if (r.kind === "task") taskRows.set(r.key, r);
  const arrows: { key: string; d: string; done: boolean }[] = [];
  if (hover) {
    const links = [
      ...hover.t.dependencies.map((d) => [d.depends_on_task, hover.t.name] as const),
      ...tasks.filter((t) => t.dependencies.some((d) => d.depends_on_task === hover.t.name)).map((t) => [hover.t.name, t.name] as const),
    ];
    for (const [from, to] of links) {
      const a = taskRows.get(from);
      const b = taskRows.get(to);
      if (!a || !b) continue;
      const sx = xOf(a.span.end + 1);
      const sy = a.y + ROW_H / 2;
      const ex = xOf(b.span.start);
      const ey = b.y + ROW_H / 2;
      const d = ex - 10 >= sx + 10 ? `M${sx},${sy} H${ex - 10} V${ey} H${ex}` : `M${sx},${sy} H${sx + 10} V${(sy + ey) / 2} H${ex - 10} V${ey} H${ex}`;
      arrows.push({ key: `${from}->${to}`, d, done: a.t.status === "Done" });
    }
  }

  const toggle = (k: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  const enter = (t: VentureTask) => (e: React.MouseEvent) => setHover({ t, x: e.clientX, y: e.clientY });
  const leave = () => setHover(null);

  if (!groups.length) {
    return <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500">No tasks to show yet.</div>;
  }

  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm" data-gantt>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-3 py-2.5 sm:px-4">
        <div role="radiogroup" aria-label="Zoom" className="inline-flex rounded-lg bg-slate-100 p-0.5">
          {(["week", "month"] as const).map((z) => (
            <button
              key={z}
              type="button"
              role="radio"
              aria-checked={zoom === z}
              data-gantt-zoom={z}
              onClick={() => setZoom(z)}
              className={cn("min-h-8 rounded-md px-3 text-xs font-semibold capitalize transition", zoom === z ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
            >
              {z}
            </button>
          ))}
        </div>
        <button type="button" onClick={centreToday} data-gantt-today className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold text-slate-600 transition hover:bg-slate-100">
          <Crosshair className="h-3.5 w-3.5 text-rose-500" aria-hidden /> Today
        </button>
      </div>

      <div ref={scroller} className="relative max-w-full overflow-x-auto overscroll-x-contain" data-gantt-scroller onScroll={leave}>
        <div className="relative" style={{ width: LEFT + width }}>
          {/* Header */}
          <div className="flex border-b border-slate-100" style={{ height: HEAD_H }}>
            <div className="sticky left-0 z-30 flex shrink-0 items-center bg-white px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400" style={{ width: LEFT }}>
              Tasks
            </div>
            <div className="relative shrink-0" style={{ width }}>
              {ticks.map((t) => (
                <span key={t.x} className="absolute top-1/2 -translate-y-1/2 whitespace-nowrap pl-1.5 text-[11px] font-medium text-slate-400" style={{ left: t.x }}>
                  {t.label}
                </span>
              ))}
            </div>
          </div>

          {/* Body */}
          <div className="relative" style={{ height: bodyH }}>
            <div aria-hidden className="pointer-events-none absolute inset-y-0" style={{ left: LEFT, width }}>
              {ticks.map((t) => (
                <div key={t.x} className="absolute inset-y-0 w-px bg-slate-100" style={{ left: t.x }} />
              ))}
              <div data-gantt-today-line className="absolute inset-y-0 z-10 w-px bg-rose-400" style={{ left: todayX }} />
            </div>

            {rows.map((r) => {
              if (r.kind === "ms") {
                const pct = Math.round(r.m?.completion_percent ?? 0);
                const label = r.m ? r.m.title : r.tasks.every((t) => t.task_scope === "Gate") ? "Gate tasks" : "Other tasks";
                const s = r.tasks.map((t) => spans.get(t.name)!);
                const start = Math.min(...s.map((x) => x.start));
                const end = Math.max(...s.map((x) => x.end));
                return (
                  <div key={`ms-${r.key}`} data-gantt-milestone={r.key} data-collapsed={r.collapsed ? "1" : "0"} className="absolute inset-x-0 flex bg-slate-50/70" style={{ top: r.y, height: ROW_H }}>
                    <button
                      type="button"
                      onClick={() => toggle(r.key)}
                      aria-expanded={!r.collapsed}
                      aria-label={`${r.collapsed ? "Show" : "Hide"} tasks in ${label}`}
                      className="sticky left-0 z-20 flex shrink-0 items-center gap-1.5 bg-slate-50 px-2 text-left transition hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f0fbd]/40"
                      style={{ width: LEFT }}
                    >
                      {r.collapsed ? <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden /> : <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
                      <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-slate-800" title={label}>
                        {label}
                      </span>
                      {r.m && <span className="shrink-0 text-xs font-semibold tabular-nums text-slate-400">{pct}%</span>}
                    </button>
                    <div className="relative shrink-0" style={{ width }}>
                      <div
                        data-gantt-summary={r.key}
                        title={`${label} · ${pct}% done`}
                        className="absolute top-1/2 h-1.5 -translate-y-1/2 overflow-hidden rounded-full bg-slate-200"
                        style={{ left: xOf(start), width: Math.max(xOf(end + 1) - xOf(start), 6) }}
                      >
                        <div className="h-full rounded-full bg-[#0f0fbd]" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  </div>
                );
              }
              const t = r.t;
              const tone = TONE[t.status];
              const overdue = Boolean(t.end_date || t.due_date) && r.span.end < today && t.status !== "Done";
              const x = xOf(r.span.start);
              const w = Math.max((r.span.end - r.span.start + 1) * ppd, 8);
              const active = hover?.t.name === t.name;
              return (
                <div key={r.key} data-gantt-row={r.key} className="absolute inset-x-0 flex" style={{ top: r.y, height: ROW_H }}>
                  <button
                    type="button"
                    onClick={() => onOpen(t)}
                    aria-label={`Open task ${t.title}`}
                    className="sticky left-0 z-20 flex shrink-0 items-center gap-2 bg-white pl-8 pr-3 text-left text-[13px] text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f0fbd]/40 max-sm:pl-4"
                    style={{ width: LEFT }}
                  >
                    <span className={cn("h-2 w-2 shrink-0 rounded-full", tone.dot)} aria-hidden />
                    <span className="min-w-0 flex-1 truncate" data-gantt-title>
                      {t.title}
                    </span>
                  </button>
                  <div className="relative shrink-0" style={{ width }}>
                    <button
                      type="button"
                      onClick={() => onOpen(t)}
                      onMouseEnter={enter(t)}
                      onMouseMove={enter(t)}
                      onMouseLeave={leave}
                      onFocus={(e) => {
                        const b = e.currentTarget.getBoundingClientRect();
                        setHover({ t, x: b.right, y: b.top });
                      }}
                      onBlur={leave}
                      data-gantt-bar={t.name}
                      data-status={t.status}
                      data-estimated={r.span.estimated ? "1" : "0"}
                      data-overdue={overdue ? "1" : "0"}
                      aria-label={`${t.title}: ${fmt(r.span.start)} to ${fmt(r.span.end)}`}
                      className={cn(
                        "absolute top-1/2 z-[16] -translate-y-1/2 rounded-full transition focus-visible:outline-none",
                        r.span.estimated ? tone.light : tone.bar,
                        active ? "ring-2 ring-[#0f0fbd]/40 ring-offset-1" : "hover:brightness-95",
                      )}
                      style={{ left: x, width: w, height: BAR_H }}
                    />
                    {overdue && <span title="Overdue" data-gantt-overdue className="absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full bg-rose-500" style={{ left: x + w + 4 }} />}
                  </div>
                </div>
              );
            })}

            {/* Arrows for the hovered task only */}
            {arrows.length > 0 && (
              <svg aria-hidden className="pointer-events-none absolute top-0 z-[15] overflow-visible" style={{ left: LEFT, width, height: bodyH }} width={width} height={bodyH}>
                <defs>
                  <marker id="vl-gantt-open" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L8,4 L0,8 z" fill="#f59e0b" />
                  </marker>
                  <marker id="vl-gantt-done" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="6" markerHeight="6" orient="auto">
                    <path d="M0,0 L8,4 L0,8 z" fill="#10b981" />
                  </marker>
                </defs>
                {arrows.map((a) => (
                  <path key={a.key} data-gantt-arrow={a.key} data-state={a.done ? "done" : "open"} d={a.d} fill="none" stroke={a.done ? "#10b981" : "#f59e0b"} strokeWidth={1.5} markerEnd={`url(#vl-gantt-${a.done ? "done" : "open"})`} />
                ))}
              </svg>
            )}
          </div>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 px-3 py-2 text-[11px] text-slate-500 sm:px-4">
        {(
          [
            ["Done", "bg-emerald-500"],
            ["In progress", "bg-indigo-500"],
            ["In review", "bg-amber-400"],
            ["Not started", "bg-slate-400"],
          ] as const
        ).map(([l, c]) => (
          <span key={l} className="inline-flex items-center gap-1.5">
            <span className={cn("h-2 w-2 rounded-full", c)} /> {l}
          </span>
        ))}
        <span className="text-slate-400">Lighter bar = dates not set yet · Hover a bar to see links</span>
      </div>

      {hover && <Tooltip t={hover.t} x={hover.x} y={hover.y} span={spans.get(hover.t.name)} gate={gateOf?.(hover.t)} />}
    </div>
  );
}

function Tooltip({ t, x, y, span, gate }: { t: VentureTask; x: number; y: number; span?: GanttSpan; gate?: TaskGate }) {
  const W = 240;
  const vw = typeof window === "undefined" ? 1024 : window.innerWidth;
  const blockers = gate?.blockers ?? [];
  return (
    <div role="tooltip" data-gantt-tooltip className="pointer-events-none fixed z-[60] space-y-1 rounded-lg bg-slate-900 px-3 py-2 text-xs text-slate-300 shadow-lg" style={{ left: Math.max(8, Math.min(x + 14, vw - W - 8)), top: y + 16, width: W }}>
      <p className="font-semibold text-white">{t.title}</p>
      {span && (
        <p>
          {fmt(span.start)} → {fmt(span.end)}
        </p>
      )}
      <p>
        {t.status} · {t.assigned_to_name || t.assigned_to || "Unassigned"}
      </p>
      {blockers.length > 0 && <p className="text-amber-300">Waiting on: {blockers.map((b) => b.title).join(", ")}</p>}
      {span?.estimated && <p className="text-slate-400">Dates estimated — open the task to set Start &amp; End.</p>}
    </div>
  );
}
