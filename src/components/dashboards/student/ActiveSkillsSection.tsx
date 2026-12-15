"use client";

import { useState } from "react";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { BookOpen, CheckCircle2, Loader2, MoreVertical, Pause, Play, ShieldCheck, Trash2 } from "lucide-react";
import { SkillEnrollment } from "@/services/student.services";
import { isAssessmentReady, isEnrollmentVerified } from "@/hooks/useSkillEnrollments";

const FILTERS = ["Active", "Paused", "Completed"] as const;
type Filter = (typeof FILTERS)[number];

export const clampPercent = (value: unknown) => Math.max(0, Math.min(100, Math.round(Number(value) || 0)));

interface ActiveSkillsSectionProps {
  enrollments: SkillEnrollment[];
  loading: boolean;
  /** Enrollment whose assessment questions are being fetched. */
  startingAssessment: string | null;
  onOpen: (enrollment: SkillEnrollment) => void;
  onTakeAssessment: (enrollment: SkillEnrollment) => void;
  onChangeStatus: (enrollment: SkillEnrollment, status: "active" | "paused" | "abandoned") => Promise<unknown>;
  className?: string;
}

const menuItem =
  "flex items-center gap-2 rounded-md px-2.5 py-2 text-xs font-semibold cursor-pointer outline-none data-[highlighted]:bg-slate-100";

function ActiveSkillCard({
  enrollment: e,
  startingAssessment,
  onOpen,
  onTakeAssessment,
  onChangeStatus,
}: { enrollment: SkillEnrollment } & Pick<
  ActiveSkillsSectionProps,
  "startingAssessment" | "onOpen" | "onTakeAssessment" | "onChangeStatus"
>) {
  const [busy, setBusy] = useState(false);
  const verified = isEnrollmentVerified(e);
  const paused = e.status === "Paused";
  const ready = !verified && isAssessmentReady(e);
  const starting = startingAssessment === e.name;
  const pct = verified ? 100 : clampPercent(e.completion_percent);

  const changeStatus = async (status: "active" | "paused" | "abandoned") => {
    if (status === "abandoned" && !window.confirm(`Remove "${e.skill}" from your active skills?`)) return;
    setBusy(true);
    await onChangeStatus(e, status);
    setBusy(false);
  };

  const badge = verified
    ? { text: "Verified", style: "bg-emerald-50 text-emerald-700 border-emerald-100" }
    : paused
      ? { text: "Paused", style: "bg-slate-100 text-slate-600 border-slate-200" }
      : ready
        ? { text: "Ready for Assessment", style: "bg-emerald-50 text-emerald-700 border-emerald-100" }
        : { text: "In Progress", style: "bg-blue-50 text-blue-700 border-blue-100" };

  let action = { label: "Continue Learning", icon: BookOpen, run: () => onOpen(e), style: "bg-blue-600 hover:bg-blue-700" };
  if (verified) action = { label: "View Topics", icon: CheckCircle2, run: () => onOpen(e), style: "bg-slate-700 hover:bg-slate-800" };
  else if (paused) action = { label: "Resume", icon: Play, run: () => void changeStatus("active"), style: "bg-slate-700 hover:bg-slate-800" };
  else if (ready) action = { label: "Take Assessment", icon: ShieldCheck, run: () => onTakeAssessment(e), style: "bg-emerald-600 hover:bg-emerald-700" };
  const ActionIcon = action.icon;

  return (
    <div className="relative min-w-0 flex flex-col gap-3 rounded-xl border border-slate-200/60 bg-white p-4 shadow-sm hover:shadow-md hover:border-slate-300/70 transition-all">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-bold text-slate-800 break-words">
            {/* The ::after layer makes the whole card open the skill. */}
            <button
              type="button"
              onClick={() => onOpen(e)}
              className="text-left max-w-full break-words rounded after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-blue-500"
            >
              {e.skill}
            </button>
          </h4>
          {e.source_career_path && (
            <p className="mt-0.5 text-[11px] font-medium text-slate-500 break-words">From {e.source_career_path}</p>
          )}
        </div>
        {!verified && (
          <DropdownMenu.Root modal={false}>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                disabled={busy}
                aria-label={`Options for ${e.skill}`}
                className="relative z-10 shrink-0 -mr-1.5 -mt-1 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <MoreVertical className="w-4 h-4" />}
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={4}
                className="z-[80] min-w-[9rem] rounded-lg border border-slate-200 bg-white p-1 shadow-lg text-slate-700"
              >
                {paused ? (
                  <DropdownMenu.Item className={menuItem} onSelect={() => void changeStatus("active")}>
                    <Play className="w-3.5 h-3.5" /> Resume
                  </DropdownMenu.Item>
                ) : (
                  <DropdownMenu.Item className={menuItem} onSelect={() => void changeStatus("paused")}>
                    <Pause className="w-3.5 h-3.5" /> Pause
                  </DropdownMenu.Item>
                )}
                <DropdownMenu.Item className={`${menuItem} text-rose-600`} onSelect={() => void changeStatus("abandoned")}>
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </DropdownMenu.Item>
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>
        )}
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-semibold">{e.target_level}</span>
        <span className={`px-2 py-0.5 rounded-md border text-[11px] font-semibold ${badge.style}`}>{badge.text}</span>
      </div>

      <div>
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all duration-500 ${ready || verified ? "bg-emerald-500" : "bg-blue-500"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-2 text-[11px] font-semibold text-slate-500">
          <span>{pct}%</span>
          <span>
            {Number(e.total_points) > 0 ? `${e.completed_points} / ${e.total_points} topics` : "No topics listed"}
          </span>
        </div>
      </div>

      <button
        type="button"
        onClick={action.run}
        disabled={busy || starting}
        className={`relative z-10 mt-auto w-full inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold text-white transition-colors disabled:opacity-60 ${action.style}`}
      >
        {starting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ActionIcon className="w-3.5 h-3.5 shrink-0" />}
        {starting ? "Loading test..." : action.label}
      </button>
    </div>
  );
}

/** Skills the student is learning on their own, next to the career path. Hidden when there are none. */
export default function ActiveSkillsSection({
  enrollments,
  loading,
  className = "",
  ...cardProps
}: ActiveSkillsSectionProps) {
  const [filter, setFilter] = useState<Filter>("Active");

  const groups: Record<Filter, SkillEnrollment[]> = {
    Active: enrollments.filter((e) => e.status === "Active" && !isEnrollmentVerified(e)),
    Paused: enrollments.filter((e) => e.status === "Paused" && !isEnrollmentVerified(e)),
    Completed: enrollments.filter(isEnrollmentVerified),
  };
  const available = FILTERS.filter((f) => groups[f].length > 0);
  if (!loading && available.length === 0) return null;

  // If the chosen tab just emptied (e.g. its last skill was paused), show one that has skills.
  const current = groups[filter].length > 0 ? filter : available[0] ?? "Active";

  return (
    <section className={`rounded-xl border border-slate-200/60 bg-slate-50/60 p-4 sm:p-5 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-blue-50 border border-blue-100 flex items-center justify-center shrink-0">
            <BookOpen className="w-4 h-4 text-blue-600" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-800">Active Skills</h3>
            <p className="text-xs font-medium text-slate-500 mt-0.5">Finish the topics, then pass the assessment</p>
          </div>
        </div>
        {!loading && available.length > 1 && (
          <div className="flex flex-wrap gap-1.5">
            {available.map((f) => (
              <button
                key={f}
                type="button"
                aria-pressed={f === current}
                onClick={() => setFilter(f)}
                className={`px-2.5 py-1 rounded-md border text-[11px] font-semibold transition-colors ${
                  f === current
                    ? "bg-slate-800 border-slate-800 text-white"
                    : "bg-white border-slate-200 text-slate-600 hover:border-slate-300"
                }`}
              >
                {f} ({groups[f].length})
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {loading
          ? [0, 1, 2].map((i) => (
              <div key={i} className="flex flex-col gap-3 rounded-xl border border-slate-200/60 bg-white p-4 animate-pulse">
                <div className="h-4 w-2/5 rounded bg-slate-200" />
                <div className="h-5 w-1/2 rounded-md bg-slate-100" />
                <div className="h-1.5 w-full rounded-full bg-slate-100" />
                <div className="h-8 w-full rounded-lg bg-slate-100" />
              </div>
            ))
          : groups[current].map((e) => <ActiveSkillCard key={e.name} enrollment={e} {...cardProps} />)}
      </div>
    </section>
  );
}
