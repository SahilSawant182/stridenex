"use client";

import { Briefcase, Cog, Landmark, Layers, Megaphone, TrendingUp, Users, type LucideIcon } from "lucide-react";
import { BUSINESS_LEVER_NAMES, type LeverStat, type VentureTask } from "@/services/execution.services";
import { cn } from "@/lib/utils";

/** Colour + icon per lever, used on the strip, task cards and list rows. */
export const LEVER_META: Record<string, { short: string; icon: LucideIcon; tag: string; bar: string; ring: string }> = {
  "Leadership & Strategy": { short: "Leadership", icon: Briefcase, tag: "bg-indigo-50 text-indigo-700 ring-indigo-100", bar: "bg-indigo-500", ring: "ring-indigo-500" },
  "Operations & Product Delivery": { short: "Operations", icon: Cog, tag: "bg-sky-50 text-sky-700 ring-sky-100", bar: "bg-sky-500", ring: "ring-sky-500" },
  "Sales & Revenue": { short: "Sales", icon: TrendingUp, tag: "bg-emerald-50 text-emerald-700 ring-emerald-100", bar: "bg-emerald-500", ring: "ring-emerald-500" },
  "Marketing & Customer Growth": { short: "Marketing", icon: Megaphone, tag: "bg-pink-50 text-pink-700 ring-pink-100", bar: "bg-pink-500", ring: "ring-pink-500" },
  "HR & Talent": { short: "HR & Talent", icon: Users, tag: "bg-amber-50 text-amber-800 ring-amber-100", bar: "bg-amber-500", ring: "ring-amber-500" },
  "Finance & Compliance": { short: "Finance", icon: Landmark, tag: "bg-teal-50 text-teal-700 ring-teal-100", bar: "bg-teal-500", ring: "ring-teal-500" },
};

const FALLBACK = { short: "", icon: Layers, tag: "bg-slate-100 text-slate-700 ring-slate-200", bar: "bg-slate-400", ring: "ring-slate-400" };
export const leverMeta = (lever: string) => LEVER_META[lever] ?? { ...FALLBACK, short: lever };

/** Compact lever tag for task cards / rows. Renders nothing for untagged tasks. */
export function LeverTag({ lever, className }: { lever?: string | null; className?: string }) {
  if (!lever) return null;
  const m = leverMeta(lever);
  const Icon = m.icon;
  return (
    <span data-lever-tag={lever} title={lever} className={cn("inline-flex max-w-full shrink-0 items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset", m.tag, className)}>
      <Icon className="h-3 w-3 shrink-0" aria-hidden />
      <span className="truncate">{m.short}</span>
    </span>
  );
}

/** done / total / left per lever, worked out from the tasks on screen so it moves the moment a task does. */
export function leverCounts(tasks: VentureTask[]): Record<string, LeverStat> {
  const out: Record<string, LeverStat> = {};
  for (const lever of BUSINESS_LEVER_NAMES) out[lever] = { total: 0, done: 0, left: 0, percent: 0 };
  for (const t of tasks) {
    if (!t.business_lever) continue;
    const s = (out[t.business_lever] ??= { total: 0, done: 0, left: 0, percent: 0 });
    s.total += 1;
    if (t.status === "Done") s.done += 1;
  }
  for (const s of Object.values(out)) {
    s.left = s.total - s.done;
    s.percent = s.total ? Math.round((s.done / s.total) * 100) : 0;
  }
  return out;
}

/** The 6 business levers: live counters + a filter for Board / List / Gantt. */
export function LeverStrip({ tasks, selected, onSelect }: { tasks: VentureTask[]; selected: string | null; onSelect: (lever: string | null) => void }) {
  const counts = leverCounts(tasks);
  const tagged = Object.values(counts).reduce((a, s) => ({ total: a.total + s.total, done: a.done + s.done }), { total: 0, done: 0 });
  const cell = "flex w-[168px] shrink-0 flex-col rounded-2xl border p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/50 xl:w-auto";
  return (
    <div role="group" aria-label="Filter tasks by business lever" data-lever-strip className="vl-hscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0 xl:grid xl:grid-cols-7 xl:overflow-visible">
      <button
        type="button"
        aria-pressed={selected === null}
        data-lever-all
        onClick={() => onSelect(null)}
        className={cn(cell, selected === null ? "border-transparent bg-[#0f0fbd] text-white shadow-md shadow-[#0f0fbd]/20" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300")}
      >
        <span className="inline-flex items-center gap-1.5 text-xs font-extrabold">
          <Layers className="h-3.5 w-3.5" aria-hidden /> All Levers
        </span>
        <span className={cn("mt-1 text-[11px] font-semibold tabular-nums", selected === null ? "text-white/80" : "text-slate-500")}>
          {tagged.done}/{tagged.total} done · {tagged.total - tagged.done} left
        </span>
      </button>
      {Object.entries(counts).map(([lever, s]) => {
        const m = leverMeta(lever);
        const Icon = m.icon;
        const on = selected === lever;
        return (
          <button
            key={lever}
            type="button"
            aria-pressed={on}
            data-lever-card={lever}
            data-counts={`${s.done}/${s.total}/${s.left}`}
            onClick={() => onSelect(on ? null : lever)}
            className={cn(cell, "bg-white", on ? cn("border-transparent ring-2", m.ring) : "border-slate-200 hover:border-slate-300")}
          >
            <span className="flex items-start gap-1.5">
              <span className={cn("flex h-6 w-6 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset", m.tag)}>
                <Icon className="h-3.5 w-3.5" aria-hidden />
              </span>
              <span className="line-clamp-2 text-[12px] font-extrabold leading-tight text-slate-900">{lever}</span>
            </span>
            <span className="mt-auto pt-2 text-[11px] font-semibold tabular-nums text-slate-500">
              {s.done}/{s.total} done · {s.left} left
            </span>
            <span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`${lever} done`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={s.percent}>
              <span className={cn("block h-full rounded-full transition-[width] duration-500", m.bar)} style={{ width: `${s.percent}%` }} />
            </span>
          </button>
        );
      })}
    </div>
  );
}
