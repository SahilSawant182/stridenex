"use client";

import { useId } from "react";
import { Flag, Link2, X } from "lucide-react";
import type { TaskDependency, VentureMilestone, VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { inputClass } from "../shared/primitives";
import { milestoneLabel } from "./labels";

/** Status tone for a prerequisite: Done green, in flight indigo, not started amber. */
function statusTone(status: string) {
  if (status === "Done") return "bg-emerald-50 text-emerald-800 ring-emerald-200";
  if (status === "In Progress" || status === "In Review") return "bg-indigo-50 text-indigo-700 ring-indigo-200";
  return "bg-amber-50 text-amber-800 ring-amber-200";
}

interface Resolved {
  name: string;
  title: string;
  status: string;
  milestoneTitle?: string;
}

/** Prefer the live task (status moves as you work); fall back to what the backend sent with the dependency. */
function resolve(d: TaskDependency, byName: Map<string, VentureTask>, milestones: VentureMilestone[]): Resolved {
  const live = byName.get(d.depends_on_task);
  const msName = live?.milestone ?? d.depends_on_milestone;
  return {
    name: d.depends_on_task,
    title: live?.title ?? d.depends_on_title ?? d.depends_on_task,
    status: live?.status ?? d.depends_on_status ?? "",
    milestoneTitle: milestones.find((m) => m.name === msName)?.title ?? d.depends_on_milestone_title,
  };
}

/**
 * "Prerequisites (Depends On)": one chip per prerequisite — milestone, title, status,
 * remove (×) when editable — plus a picker of the venture's other tasks grouped by
 * milestone. Clicking a chip opens that task when `onOpen` is given.
 */
export default function Prerequisites({
  self,
  deps,
  allTasks,
  milestones,
  onAdd,
  onRemove,
  onOpen,
  readOnly,
  busy,
}: {
  /** The task being edited (excluded from the picker); undefined while creating. */
  self?: string;
  deps: TaskDependency[];
  allTasks: VentureTask[];
  milestones: VentureMilestone[];
  onAdd: (task: string) => void;
  onRemove: (task: string) => void;
  onOpen?: (task: string) => void;
  readOnly?: boolean;
  busy?: boolean;
}) {
  const pickerId = useId();
  const byName = new Map(allTasks.map((t) => [t.name, t]));
  const taken = new Set(deps.map((d) => d.depends_on_task));
  const candidates = allTasks.filter((t) => t.name !== self && !taken.has(t.name));
  const groups = [...milestones]
    .sort((a, b) => a.sequence - b.sequence)
    .map((m) => ({ m, tasks: candidates.filter((t) => t.milestone === m.name) }))
    .filter((g) => g.tasks.length);
  const loose = candidates.filter((t) => !t.milestone || !milestones.some((m) => m.name === t.milestone));
  const open = deps.map((d) => resolve(d, byName, milestones)).filter((r) => r.status !== "Done").length;

  return (
    <section aria-labelledby={`${pickerId}-h`} data-prerequisites={deps.length}>
      <div className="flex items-baseline justify-between gap-2">
        <h3 id={`${pickerId}-h`} className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
          Prerequisites (Depends On)
        </h3>
        {deps.length > 0 && (
          <span className={cn("text-xs font-semibold tabular-nums", open ? "text-amber-700" : "text-emerald-700")}>
            {open ? `${open} of ${deps.length} not done` : "All done"}
          </span>
        )}
      </div>

      {deps.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-1.5">
          {deps.map((d) => {
            const r = resolve(d, byName, milestones);
            const label = (
              <>
                {r.milestoneTitle && (
                  <span className="inline-flex min-w-0 items-center gap-1 text-slate-500">
                    <Flag className="h-3 w-3 shrink-0" aria-hidden />
                    <span className="max-w-[9rem] truncate">{r.milestoneTitle}</span>
                  </span>
                )}
                <span className="min-w-0 break-words font-semibold text-slate-900">{r.title}</span>
                <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset", statusTone(r.status))}>{r.status || "—"}</span>
              </>
            );
            return (
              <li key={r.name} data-prerequisite={r.name} className="flex max-w-full items-stretch rounded-xl bg-white text-xs ring-1 ring-inset ring-slate-200">
                {onOpen ? (
                  <button
                    type="button"
                    onClick={() => onOpen(r.name)}
                    title="Open this task"
                    className="flex min-h-9 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-xl px-2.5 py-1 text-left transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/40"
                  >
                    {label}
                  </button>
                ) : (
                  <span className="flex min-h-9 min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 px-2.5 py-1">{label}</span>
                )}
                {!readOnly && (
                  <button
                    type="button"
                    onClick={() => onRemove(r.name)}
                    disabled={busy}
                    aria-label={`Remove prerequisite ${r.title}`}
                    className="flex w-8 shrink-0 items-center justify-center rounded-r-xl border-l border-slate-100 text-slate-400 transition hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-xs text-slate-500">{readOnly ? "No prerequisites." : "None yet — this task can be finished on its own."}</p>
      )}

      {!readOnly && (
        <div className="mt-2">
          <label htmlFor={pickerId} className="sr-only">
            Add a prerequisite task
          </label>
          <div className="relative">
            <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
            <select
              id={pickerId}
              value=""
              disabled={busy || candidates.length === 0}
              onChange={(e) => e.target.value && onAdd(e.target.value)}
              className={cn(inputClass, "pl-9")}
            >
              <option value="">{candidates.length ? "Add a task this depends on…" : "No other tasks to depend on"}</option>
              {groups.map(({ m, tasks }) => (
                <optgroup key={m.name} label={milestoneLabel(m)}>
                  {tasks.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.title} ({t.status})
                    </option>
                  ))}
                </optgroup>
              ))}
              {loose.length > 0 && (
                <optgroup label="No milestone">
                  {loose.map((t) => (
                    <option key={t.name} value={t.name}>
                      {t.title} ({t.status})
                    </option>
                  ))}
                </optgroup>
              )}
            </select>
          </div>
          <p className="mt-1 text-[11px] text-slate-500">A task can’t be marked Done until all its prerequisites are Done.</p>
        </div>
      )}
    </section>
  );
}
