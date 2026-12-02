"use client";

import { useRef } from "react";
import { AlertTriangle, Check } from "lucide-react";
import type { VentureArchetype } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { VLButton } from "../shared/primitives";

/**
 * "What type of solution are you building?" — the backend's Venture Archetypes
 * as a single-choice grid of cards (an ARIA radiogroup: arrow keys move the choice).
 */
export default function ArchetypePicker({
  status,
  archetypes,
  error,
  value,
  onChange,
  onRetry,
  disabled,
  labelledBy,
}: {
  status: "idle" | "loading" | "ready" | "error";
  archetypes: VentureArchetype[];
  error?: string | null;
  value: string | null;
  onChange: (name: string) => void;
  onRetry: () => void;
  disabled?: boolean;
  /** id of the visible question that labels the group. */
  labelledBy: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  if (status === "idle" || status === "loading") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3" role="status" aria-label="Loading solution types">
        {Array.from({ length: 6 }, (_, i) => (
          <div key={i} className="h-[92px] animate-pulse rounded-2xl border border-slate-200 bg-white p-4">
            <div className="h-4 w-2/3 rounded bg-slate-200" />
            <div className="mt-3 h-3 w-full rounded bg-slate-100" />
            <div className="mt-1.5 h-3 w-4/5 rounded bg-slate-100" />
          </div>
        ))}
      </div>
    );
  }
  if (status === "error") {
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-red-200 bg-red-50 p-6 text-center text-sm text-red-800">
        <AlertTriangle className="h-6 w-6" aria-hidden />
        <p>Couldn’t load solution types{error ? `: ${error}` : "."}</p>
        <VLButton size="sm" variant="outline" onClick={onRetry}>
          Try again
        </VLButton>
      </div>
    );
  }
  if (archetypes.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
        No solution types are available yet. Start from scratch with your own milestones instead.
      </p>
    );
  }

  const selectedIndex = archetypes.findIndex((a) => a.name === value);
  // Roving tab stop: the selected card, or the first one when nothing is chosen.
  const tabStop = selectedIndex >= 0 ? selectedIndex : 0;

  const onKeyDown = (e: React.KeyboardEvent, i: number) => {
    const step = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = (i + step + archetypes.length) % archetypes.length;
    onChange(archetypes[next].name);
    refs.current[next]?.focus();
  };

  return (
    <div role="radiogroup" aria-labelledby={labelledBy} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {archetypes.map((a, i) => {
        const on = a.name === value;
        return (
          <button
            key={a.name}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={i === tabStop ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(a.name)}
            onKeyDown={(e) => onKeyDown(e, i)}
            data-archetype={a.name}
            className={cn(
              "relative flex min-h-[92px] flex-col rounded-2xl border bg-white p-4 pr-10 text-left shadow-sm transition",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd] focus-visible:ring-offset-2",
              "disabled:cursor-not-allowed disabled:opacity-60",
              on ? "border-[#0f0fbd] bg-indigo-50/60 ring-1 ring-[#0f0fbd]" : "border-slate-200 hover:border-[#0f0fbd]/40 hover:shadow-md",
            )}
          >
            <span
              aria-hidden
              className={cn(
                "absolute right-3 top-3 flex h-5 w-5 items-center justify-center rounded-full border transition",
                on ? "border-[#0f0fbd] bg-[#0f0fbd] text-white" : "border-slate-300 bg-white text-transparent",
              )}
            >
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <span className="text-sm font-extrabold leading-snug text-slate-900">{a.title}</span>
            {a.description && <span className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500">{a.description}</span>}
          </button>
        );
      })}
    </div>
  );
}
