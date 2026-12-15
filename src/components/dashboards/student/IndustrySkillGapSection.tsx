"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Briefcase, CheckCircle2, Loader2, Plus, ShieldCheck, TrendingUp } from "lucide-react";
import {
  getRelatedSkillRecommendations,
  IndustryGapSkill,
  IndustrySkillGapResult,
  SkillEnrollment,
  SkillLevel,
} from "@/services/student.services";
import { isEnrollmentVerified } from "@/hooks/useSkillEnrollments";

const LIMIT = 6;
const HIGH_DEMAND = 50;

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const isAbortError = (err: unknown) => {
  const e = err as { name?: string; code?: string } | null;
  return e?.name === "CanceledError" || e?.name === "AbortError" || e?.code === "ERR_CANCELED";
};

const LEVELS: SkillLevel[] = ["Beginner", "Intermediate", "Advanced"];

interface SkillActions {
  /** False until the student's enrollments are known, so "Activate" never flashes on an active skill. */
  enrollmentsReady: boolean;
  findEnrollment: (skill: string) => SkillEnrollment | undefined;
  onActivate: (skill: string, level: SkillLevel) => Promise<unknown>;
  onOpen: (enrollment: SkillEnrollment) => void;
}

function SkillCardAction({ skill, actions }: { skill: string; actions: SkillActions }) {
  const [level, setLevel] = useState<SkillLevel>("Beginner");
  const [activating, setActivating] = useState(false);

  if (!actions.enrollmentsReady) return <div className="h-8 rounded-lg bg-slate-100 animate-pulse" />;

  const enrollment = actions.findEnrollment(skill);
  if (enrollment) {
    const verified = isEnrollmentVerified(enrollment);
    return (
      <button
        type="button"
        onClick={() => actions.onOpen(enrollment)}
        className={`w-full inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold transition-colors ${
          verified
            ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
            : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
        }`}
      >
        {verified && <ShieldCheck className="w-3.5 h-3.5 shrink-0" />}
        {verified ? "Verified ✓" : `${enrollment.status} · Continue`}
        {!verified && <ArrowRight className="w-3.5 h-3.5 shrink-0" />}
      </button>
    );
  }

  return (
    <div className="flex flex-wrap gap-2">
      <select
        aria-label={`Level for ${skill}`}
        value={level}
        disabled={activating}
        onChange={(e) => setLevel(e.target.value as SkillLevel)}
        className="flex-1 min-w-[6.5rem] h-8 rounded-lg border border-slate-200 bg-white px-2 text-xs font-semibold text-slate-600 outline-none focus:border-blue-500 disabled:opacity-60"
      >
        {LEVELS.map((l) => (
          <option key={l}>{l}</option>
        ))}
      </select>
      <button
        type="button"
        disabled={activating}
        onClick={async () => {
          setActivating(true);
          await actions.onActivate(skill, level);
          setActivating(false);
        }}
        className="flex-1 min-w-[7.5rem] h-8 inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 text-xs font-bold text-white whitespace-nowrap hover:bg-blue-700 disabled:opacity-60 transition-colors"
      >
        {activating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
        {activating ? "Activating..." : "Activate Skill"}
      </button>
    </div>
  );
}

function SkillCard({ item, index, actions }: { item: IndustryGapSkill; index: number; actions: SkillActions }) {
  const pct = Math.max(0, Math.min(100, Math.round(Number(item.demand_percentage) || 0)));
  const isHigh = pct >= HIGH_DEMAND;
  const titles = Array.isArray(item.job_titles) ? item.job_titles.filter(Boolean) : [];
  const visibleTitles = titles.slice(0, 2);
  const hiddenCount = titles.length - visibleTitles.length;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: index * 0.04 }}
      className="min-w-0 flex flex-col gap-3 rounded-xl border border-slate-200/60 bg-white p-4 shadow-sm hover:shadow-md hover:border-slate-300/70 transition-all"
    >
      {/* Wraps the badge below the name on narrow cards instead of squeezing the name. */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h4 className="flex-1 min-w-[6rem] text-sm font-bold text-slate-800 break-words">{item.skill}</h4>
        {isHigh && (
          <span className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-orange-50 text-orange-600 text-[10px] font-bold uppercase tracking-wider border border-orange-100">
            <TrendingUp className="w-3 h-3" />
            High demand
          </span>
        )}
      </div>

      <div>
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pct}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
            className={`h-full rounded-full ${isHigh ? "bg-orange-500" : "bg-blue-500"}`}
          />
        </div>
        <p className={`mt-1.5 text-xs font-semibold ${isHigh ? "text-orange-600" : "text-slate-600"}`}>
          {pct}% of matching jobs
        </p>
      </div>

      <p className="text-[11px] font-medium text-slate-500">
        {plural(Number(item.required_count) || 0, "job", "jobs")} · {plural(Number(item.company_count) || 0, "company", "companies")}
      </p>

      {visibleTitles.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {visibleTitles.map((title) => (
            <span
              key={title}
              className="max-w-full break-words px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 text-[11px] font-medium"
            >
              {title}
            </span>
          ))}
          {hiddenCount > 0 && (
            <span
              title={titles.join(", ")}
              className="px-2 py-0.5 rounded-md bg-slate-50 border border-slate-200 text-slate-500 text-[11px] font-semibold cursor-help"
            >
              +{hiddenCount} more
            </span>
          )}
        </div>
      )}

      <div className="mt-auto pt-1">
        <SkillCardAction skill={item.skill} actions={actions} />
      </div>
    </motion.div>
  );
}

function SkeletonCard() {
  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200/60 bg-white p-4 animate-pulse">
      <div className="h-4 w-2/5 rounded bg-slate-200" />
      <div className="h-1.5 w-full rounded-full bg-slate-100" />
      <div className="h-3 w-1/3 rounded bg-slate-100" />
      <div className="h-3 w-1/2 rounded bg-slate-100" />
      <div className="flex gap-1.5">
        <div className="h-5 w-20 rounded-md bg-slate-100" />
        <div className="h-5 w-16 rounded-md bg-slate-100" />
      </div>
    </div>
  );
}

interface IndustrySkillGapSectionProps extends SkillActions {
  careerPath?: string | null;
  /** Change this to re-fetch without hiding the current cards. */
  refreshKey?: number;
  className?: string;
}

/** "Skills in Demand by Employers" for the student's active career path. */
export default function IndustrySkillGapSection({
  careerPath,
  refreshKey = 0,
  className = "",
  ...actions
}: IndustrySkillGapSectionProps) {
  const path = typeof careerPath === "string" ? careerPath.trim() : "";
  // Stored with the path it was fetched for, so a stale result never shows for another path.
  const [result, setResult] = useState<{ path: string; data: IndustrySkillGapResult | null } | null>(null);

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    getRelatedSkillRecommendations(path, LIMIT, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResult({ path, data });
      })
      .catch((err) => {
        if (controller.signal.aborted || isAbortError(err)) return;
        console.error("Failed to fetch industry skill gap recommendations:", err);
        // A failed refresh keeps the cards already shown for this path.
        setResult((prev) => (prev?.path === path ? prev : { path, data: null }));
      });
    return () => controller.abort();
  }, [path, refreshKey]);

  if (!path) return null;

  const loading = result?.path !== path;
  const data = loading ? null : result?.data;

  // Error or no matching open jobs: hide the section entirely.
  if (!loading && (!data || data.total_matching_jobs <= 0)) return null;

  const skills = data?.recommended_skills ?? [];
  const totalJobs = data?.total_matching_jobs ?? 0;

  if (!loading && skills.length === 0) {
    return (
      <div className={`flex items-start gap-3 rounded-xl border border-emerald-100 bg-emerald-50/70 p-4 ${className}`}>
        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
        <p className="text-xs font-medium text-emerald-800 leading-relaxed">
          <span className="font-bold">Great job!</span> Your current path and skills already cover all skills requested by{" "}
          {plural(totalJobs, "matching open job", "matching open jobs")}.
        </p>
      </div>
    );
  }

  const totalGap = data?.total_gap_skills ?? 0;

  return (
    <section className={`rounded-xl border border-slate-200/60 bg-slate-50/60 p-4 sm:p-5 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 mb-4">
        <div className="flex items-start gap-2 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-orange-50 border border-orange-100 flex items-center justify-center shrink-0">
            <Briefcase className="w-4 h-4 text-orange-600" />
          </div>
          <div className="min-w-0">
            <h3 className="text-sm font-bold text-slate-800">Skills in Demand by Employers</h3>
            {loading ? (
              <div className="mt-1.5 h-3 w-48 max-w-full rounded bg-slate-200 animate-pulse" />
            ) : (
              <p className="text-xs font-medium text-slate-500 mt-0.5 break-words">
                Based on {plural(totalJobs, "open role", "open roles")} matching {data?.career_path || path}
              </p>
            )}
          </div>
        </div>
        {!loading && totalGap > skills.length && (
          <span className="self-start shrink-0 px-2.5 py-1 rounded-md bg-white border border-slate-200 text-[11px] font-semibold text-slate-600">
            Top {skills.length} of {totalGap}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {loading
          ? [0, 1, 2].map((i) => <SkeletonCard key={i} />)
          : skills.map((item, idx) => <SkillCard key={item.skill} item={item} index={idx} actions={actions} />)}
      </div>
    </section>
  );
}
