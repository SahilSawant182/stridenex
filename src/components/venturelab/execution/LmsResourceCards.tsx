"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, ExternalLink, FileText, GraduationCap, Layers, PlayCircle, type LucideIcon } from "lucide-react";
import type { LmsResource, LmsResourceType } from "@/services/execution.services";
import { cn } from "@/lib/utils";

/*
 * LMS recommendations as course / video cards. Everyone (Viewer included) can open them;
 * each opens in a new tab so the student keeps their place in the Execution Hub.
 * /lms/… links are relative on purpose: next.config.js serves them from the LMS app.
 */

const TYPE: Record<LmsResourceType, { label: string; icon: LucideIcon; bg: string; plays: boolean }> = {
  "Full Course": { label: "Course", icon: GraduationCap, bg: "from-[#0f0fbd] via-indigo-500 to-sky-400", plays: false },
  Chapter: { label: "Chapter", icon: BookOpen, bg: "from-sky-600 via-sky-500 to-cyan-400", plays: false },
  Lesson: { label: "Lesson", icon: PlayCircle, bg: "from-violet-600 via-fuchsia-500 to-pink-400", plays: true },
  Video: { label: "Video", icon: PlayCircle, bg: "from-rose-500 via-orange-500 to-amber-400", plays: true },
  "External Link": { label: "Link", icon: ExternalLink, bg: "from-slate-600 via-slate-500 to-slate-400", plays: false },
};

const PRIORITY: Record<LmsResource["priority"], string> = {
  Mandatory: "bg-rose-50 text-rose-700 ring-rose-200",
  Recommended: "bg-indigo-50 text-indigo-700 ring-indigo-200",
  Reference: "bg-slate-100 text-slate-600 ring-slate-200",
};

const actionLabel = (r: LmsResource) =>
  r.resource_type === "Video" || r.resource_type === "Lesson" ? "Watch Video" : r.resource_type === "External Link" ? "Open Link" : "Open in LMS";

const lessonsLabel = (n?: number) => (n && n > 0 ? `${n} lesson${n === 1 ? "" : "s"}` : null);

/** Cover image, or a gradient + icon when there is none or it fails to load. */
function Thumb({ r, className, iconSize = "h-8 w-8", badge = true }: { r: LmsResource; className?: string; iconSize?: string; badge?: boolean }) {
  const [broken, setBroken] = useState(false);
  const t = TYPE[r.resource_type];
  const Icon = r.resource_type === "Full Course" || r.resource_type === "Chapter" ? BookOpen : t.icon;
  const showImg = !!r.image && !broken;
  return (
    <span className={cn("relative block shrink-0 overflow-hidden bg-gradient-to-br", t.bg, className)} data-thumb={showImg ? "image" : "placeholder"}>
      {showImg ? (
        // A plain <img>: covers come from the Frappe backend, whose files aren't all known to next/image.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={r.image!} alt="" loading="lazy" onError={() => setBroken(true)} className="h-full w-full object-cover transition duration-300 group-hover:scale-105" />
      ) : (
        <span className="flex h-full w-full items-center justify-center text-white/90">
          <Icon className={iconSize} aria-hidden />
        </span>
      )}
      {showImg && t.plays && (
        <span className="absolute inset-0 flex items-center justify-center bg-slate-900/20" aria-hidden>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/90 text-slate-900 shadow">
            <PlayCircle className="h-5 w-5" />
          </span>
        </span>
      )}
      {badge && (
        <span className="absolute left-2 top-2 rounded-md bg-slate-900/70 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white backdrop-blur-sm">{t.label}</span>
      )}
    </span>
  );
}

function PriorityPill({ r }: { r: LmsResource }) {
  return <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset", PRIORITY[r.priority])}>{r.priority}</span>;
}

/** A card is a link when we have somewhere to send the student; otherwise it's shown without one. */
function CardLink({ r, className, children }: { r: LmsResource; className: string; children: React.ReactNode }) {
  const label = `${actionLabel(r)}: ${r.title} (opens in a new tab)`;
  return r.url ? (
    <a href={r.url} target="_blank" rel="noopener noreferrer" data-resource={r.name} aria-label={label} title={r.title} className={cn(className, "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/50")}>
      {children}
    </a>
  ) : (
    <div data-resource={r.name} className={className} title={r.title}>
      {children}
    </div>
  );
}

const subline = (r: LmsResource) => (r.resource_type === "Lesson" || r.resource_type === "Chapter") && r.course_title ? `From: ${r.course_title}` : null;

/** Gate panel: full cards in half the panel, two side by side (one on phones). */
function GridCard({ r }: { r: LmsResource }) {
  const from = subline(r);
  return (
    <CardLink r={r} className="group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md">
      <Thumb r={r} className="h-36 w-full" />
      <span className="flex min-w-0 flex-1 flex-col p-3">
        <span className="flex min-w-0 items-center gap-1.5">
          <PriorityPill r={r} />
          {r.topic_label && <span className="min-w-0 truncate text-[11px] font-semibold text-slate-500">{r.topic_label}</span>}
        </span>
        <span className="mt-1.5 line-clamp-2 break-words text-sm font-extrabold leading-snug text-slate-900">{r.title}</span>
        {from && <span className="mt-0.5 truncate text-[11px] font-semibold text-slate-500">{from}</span>}
        {r.short_introduction && <span className="mt-1 line-clamp-2 break-words text-xs text-slate-500">{r.short_introduction}</span>}
        <span className="mt-auto flex items-center gap-2 pt-3 text-[11px] font-bold">
          {lessonsLabel(r.lessons_count) && (
            <span className="inline-flex items-center gap-1 text-slate-500">
              <Layers className="h-3 w-3" aria-hidden /> {lessonsLabel(r.lessons_count)}
            </span>
          )}
          {r.url && (
            <span className="ml-auto inline-flex items-center gap-1 text-[#0f0fbd] group-hover:underline">
              {actionLabel(r)} <ArrowRight className="h-3 w-3 transition group-hover:translate-x-0.5" aria-hidden />
            </span>
          )}
        </span>
      </span>
    </CardLink>
  );
}

/** Task drawer: stacked horizontal cards. */
function StackCard({ r }: { r: LmsResource }) {
  const meta = subline(r) ?? r.topic_label;
  return (
    <CardLink r={r} className="group flex min-w-0 items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5 transition hover:border-indigo-200 hover:shadow-sm">
      <Thumb r={r} className="h-16 w-16 rounded-lg" iconSize="h-6 w-6" badge={false} />
      <span className="min-w-0 flex-1">
        <span className="flex min-w-0 items-center gap-1.5">
          <PriorityPill r={r} />
          <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">{TYPE[r.resource_type].label}</span>
        </span>
        <span className="mt-0.5 line-clamp-2 break-words text-[13px] font-bold leading-snug text-slate-900">{r.title}</span>
        {meta && <span className="block truncate text-[11px] font-semibold text-slate-500">{meta}</span>}
        {r.url && (
          <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-bold text-[#0f0fbd] group-hover:underline">
            {actionLabel(r)} <ArrowRight className="h-3 w-3" aria-hidden />
          </span>
        )}
      </span>
    </CardLink>
  );
}

/** Milestone card: one slim row per resource so the card doesn't grow much. */
function CompactRow({ r }: { r: LmsResource }) {
  return (
    <CardLink r={r} className="group relative z-10 flex min-w-0 items-center gap-2 rounded-lg bg-slate-50 p-1.5 pr-2 ring-1 ring-inset ring-slate-100 transition hover:bg-indigo-50 hover:ring-indigo-100">
      <Thumb r={r} className="h-7 w-7 rounded-md" iconSize="h-3.5 w-3.5" badge={false} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] font-bold leading-tight text-slate-800">{r.title}</span>
        <span className="block text-[10px] font-semibold leading-tight text-slate-400">{TYPE[r.resource_type].label}</span>
      </span>
      {r.url && <span className="shrink-0 text-[10px] font-bold text-[#0f0fbd]">Open →</span>}
    </CardLink>
  );
}

export function LmsResourceCards({
  resources,
  variant,
  empty,
  max,
  className,
}: {
  resources?: LmsResource[];
  variant: "grid" | "stack" | "compact";
  /** Shown when there's nothing to recommend (omit to render nothing). */
  empty?: string;
  /** Compact rows only: show this many, then "+N more". */
  max?: number;
  className?: string;
}) {
  if (!resources?.length) return empty ? <p className={cn("text-xs text-slate-500", className)}>{empty}</p> : null;
  const shown = max ? resources.slice(0, max) : resources;
  const rest = resources.length - shown.length;
  const Card = variant === "grid" ? GridCard : variant === "stack" ? StackCard : CompactRow;
  return (
    <ul
      data-resources={resources.length}
      data-variant={variant}
      className={cn(variant === "grid" ? cn("grid grid-cols-1 gap-3", resources.length > 1 && "sm:grid-cols-2") : variant === "stack" ? "space-y-2.5" : "space-y-1", className)}
    >
      {shown.map((r) => (
        <li key={r.name || r.title} className="min-w-0">
          <Card r={r} />
        </li>
      ))}
      {rest > 0 && (
        <li className="px-1 text-[10px] font-bold text-slate-500">
          <FileText className="mr-1 inline h-3 w-3" aria-hidden />+{rest} more
        </li>
      )}
    </ul>
  );
}
