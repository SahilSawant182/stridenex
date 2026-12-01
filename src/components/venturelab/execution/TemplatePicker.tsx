"use client";

import { AlertTriangle, Boxes, CalendarDays, Cpu, Flag, ListChecks, Loader2, Rocket, ShoppingBag, Sparkles, type LucideIcon } from "lucide-react";
import type { RoadmapTemplate } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { VLButton } from "../shared/primitives";

const ARCHETYPE: Record<string, { label: string; icon: LucideIcon; tone: string }> = {
  Tech_SaaS: { label: "Tech & SaaS", icon: Cpu, tone: "bg-indigo-50 text-indigo-700 ring-indigo-200" },
  Hardware: { label: "Hardware", icon: Boxes, tone: "bg-slate-100 text-slate-700 ring-slate-200" },
  D2C: { label: "D2C", icon: ShoppingBag, tone: "bg-pink-50 text-pink-700 ring-pink-200" },
};
export const archetypeMeta = (a: string) =>
  ARCHETYPE[a] ?? { label: a.replace(/_/g, " "), icon: Rocket, tone: "bg-orange-50 text-orange-700 ring-orange-200" };

export const templateTaskCount = (t: RoadmapTemplate) => t.milestones.reduce((n, m) => n + (m.tasks?.length ?? 0), 0);

const weeks = (days: number) => {
  const w = Math.round(days / 7);
  return w >= 2 ? `${w} weeks` : `${days} days`;
};

export default function TemplatePicker({
  status,
  templates,
  error,
  onRetry,
  onPick,
  disabled,
}: {
  status: "idle" | "loading" | "ready" | "error";
  templates: RoadmapTemplate[];
  error?: string;
  onRetry: () => void;
  onPick: (t: RoadmapTemplate) => void;
  disabled?: boolean;
}) {
  if (status === "idle" || status === "loading") {
    return (
      <div className="flex h-40 items-center justify-center text-sm text-slate-500" role="status">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Loading roadmap templates…
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
        <AlertTriangle className="h-6 w-6" aria-hidden />
        <p>Couldn’t load roadmap templates: {error}</p>
        <VLButton size="sm" variant="outline" onClick={onRetry}>
          Try again
        </VLButton>
      </div>
    );
  }
  if (templates.length === 0) {
    return <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">No roadmap templates are available yet.</p>;
  }

  return (
    <ul className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-label="Roadmap templates">
      {templates.map((t) => {
        const a = archetypeMeta(t.archetype);
        const Icon = a.icon;
        const empty = t.milestones.length === 0;
        const phases = [...new Set(t.milestones.map((m) => m.phase_category).filter(Boolean))];
        return (
          <li
            key={t.name}
            className={cn(
              "group relative flex flex-col overflow-hidden rounded-2xl border bg-white p-5 shadow-sm transition",
              empty ? "border-slate-200 opacity-70" : "border-slate-200 hover:-translate-y-0.5 hover:border-[#0f0fbd]/40 hover:shadow-lg",
            )}
          >
            <span aria-hidden className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-[#0f0fbd] via-indigo-500 to-orange-400" />
            <div className="flex items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f0fbd] to-indigo-500 text-white shadow-md shadow-[#0f0fbd]/20">
                <Icon className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h3 className="text-[15px] font-extrabold leading-snug tracking-tight text-slate-900">{t.template_name || t.name}</h3>
                <span className={cn("mt-1 inline-flex rounded-full px-2 py-0.5 text-[11px] font-bold ring-1 ring-inset", a.tone)}>{a.label}</span>
              </div>
            </div>
            {t.description && <p className="mt-3 line-clamp-3 text-sm text-slate-600">{t.description}</p>}

            <dl className="mt-4 grid grid-cols-3 gap-2 text-center">
              {(
                [
                  [CalendarDays, weeks(t.total_duration_days), "Duration"],
                  [Flag, t.milestones.length, "Milestones"],
                  [ListChecks, templateTaskCount(t), "Tasks"],
                ] as const
              ).map(([I, v, l]) => (
                <div key={l} className="rounded-xl bg-slate-50 px-2 py-2 ring-1 ring-inset ring-slate-100">
                  <dt className="sr-only">{l}</dt>
                  <dd className="flex items-center justify-center gap-1 text-sm font-extrabold text-slate-900">
                    <I className="h-3.5 w-3.5 text-slate-400" aria-hidden /> {v}
                  </dd>
                  <span aria-hidden className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                    {l}
                  </span>
                </div>
              ))}
            </dl>

            {phases.length > 0 && (
              <p className="mt-3 flex flex-wrap gap-1.5">
                {phases.map((p) => (
                  <span key={p} className="rounded-full bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {p}
                  </span>
                ))}
              </p>
            )}

            <div className="mt-auto pt-4">
              <VLButton
                className="w-full rounded-xl"
                variant={empty ? "outline" : "primary"}
                disabled={empty || disabled}
                onClick={() => onPick(t)}
                aria-label={`Apply ${t.template_name || t.name}`}
              >
                {empty ? (
                  "No milestones in this template yet"
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden /> Apply Roadmap Template
                  </>
                )}
              </VLButton>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
