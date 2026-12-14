"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Plus, Sparkles } from "lucide-react";
import { getSkillRecommendations, SkillRecommendation } from "@/services/industry.services";

const DEBOUNCE_MS = 400;
const MIN_QUERY_LENGTH = 2;

export const normalizeSkill = (skill: string) => skill.trim().toLowerCase();

/** Trim and drop case-insensitive duplicates, keeping the first spelling seen. */
export const uniqueSkills = (skills: unknown[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  skills.forEach((raw) => {
    if (typeof raw !== "string") return;
    const skill = raw.trim();
    const key = skill.toLowerCase();
    if (!skill || seen.has(key)) return;
    seen.add(key);
    result.push(skill);
  });
  return result;
};

const isAbortError = (err: unknown) => {
  const e = err as { name?: string; code?: string } | null;
  return e?.name === "CanceledError" || e?.name === "AbortError" || e?.code === "ERR_CANCELED";
};

interface SkillRecommendationsPanelProps {
  jobTitle?: string;
  selectedSkills?: string[];
  onAddSkills: (skills: string[]) => void;
}

export default function SkillRecommendationsPanel({
  jobTitle,
  selectedSkills,
  onAddSkills,
}: SkillRecommendationsPanelProps) {
  // Results are stored with the title they were fetched for, so anything
  // belonging to an older title is never shown for the current one.
  const [result, setResult] = useState<{ query: string; items: SkillRecommendation[] } | null>(null);
  const query = typeof jobTitle === "string" ? jobTitle.trim() : "";
  const isQueryValid = query.length >= MIN_QUERY_LENGTH;
  const loading = isQueryValid && result?.query !== query;
  const recommendations = useMemo(
    () => (isQueryValid && result?.query === query ? result.items : []),
    [isQueryValid, result, query]
  );

  useEffect(() => {
    if (query.length < MIN_QUERY_LENGTH) return;

    // Each title gets its own controller; cleanup aborts the timer and any
    // in-flight request, so an older response can never overwrite a newer one.
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await getSkillRecommendations(query, controller.signal);
        if (controller.signal.aborted) return;
        const seen = new Set<string>();
        const items = data.filter((item) => {
          const key = normalizeSkill(item.skill);
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        setResult({ query, items });
      } catch (err) {
        if (controller.signal.aborted || isAbortError(err)) return;
        console.error("Failed to fetch skill recommendations:", err);
        setResult({ query, items: [] });
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const selectedKeys = useMemo(
    () => new Set((Array.isArray(selectedSkills) ? selectedSkills : []).filter((s) => typeof s === "string").map(normalizeSkill)),
    [selectedSkills]
  );

  const unselected = recommendations.filter((item) => !selectedKeys.has(normalizeSkill(item.skill)));
  const unselectedCore = unselected.filter((item) => item.is_mandatory === 1);

  // Custom titles with no matches are normal: render nothing rather than an error.
  if (!isQueryValid) return null;
  if (!loading && recommendations.length === 0) return null;

  const addSkills = (items: SkillRecommendation[]) => {
    if (items.length) onAddSkills(items.map((item) => item.skill.trim()));
  };

  return (
    <div className="rounded-2xl border border-orange-100 bg-orange-50/40 p-3 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[10px] font-bold text-slate-500 uppercase tracking-widest">
          <Sparkles className="w-3.5 h-3.5 text-orange-500" />
          Suggested Skills for this Role
        </div>
        {unselected.length >= 2 && (
          <div className="flex items-center gap-2">
            {unselectedCore.length > 0 && unselectedCore.length < unselected.length && (
              <button
                type="button"
                onClick={() => addSkills(unselectedCore)}
                className="text-[10px] font-bold text-orange-600 hover:text-orange-700 px-2 py-1 rounded-lg hover:bg-orange-100/60 transition-colors"
              >
                Add core skills ({unselectedCore.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => addSkills(unselected)}
              className="text-[10px] font-bold text-white bg-slate-900 hover:bg-slate-800 px-2.5 py-1 rounded-lg transition-colors"
            >
              Add all ({unselected.length})
            </button>
          </div>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {loading
          ? [64, 88, 56, 76].map((width, idx) => (
              <span
                key={idx}
                className="h-7 rounded-lg bg-slate-200/70 animate-pulse"
                style={{ width }}
              />
            ))
          : recommendations.map((item) => {
              const isSelected = selectedKeys.has(normalizeSkill(item.skill));
              const isCore = item.is_mandatory === 1;
              const tooltip = [isCore ? "Core skill" : null, item.level || item.required_skill_level, item.category]
                .filter(Boolean)
                .join(" · ");
              return (
                <button
                  key={normalizeSkill(item.skill)}
                  type="button"
                  disabled={isSelected}
                  title={tooltip || undefined}
                  onClick={() => addSkills([item])}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-[11px] font-bold rounded-lg border transition-colors ${
                    isSelected
                      ? "bg-slate-100 border-slate-200 text-slate-400 cursor-default"
                      : "bg-white border-slate-200 text-slate-700 hover:border-orange-300 hover:text-orange-600"
                  }`}
                >
                  {isSelected ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                  {item.skill}
                  {isCore && !isSelected && (
                    <span className="w-1.5 h-1.5 rounded-full bg-orange-500" aria-label="Core skill" />
                  )}
                </button>
              );
            })}
      </div>
    </div>
  );
}
