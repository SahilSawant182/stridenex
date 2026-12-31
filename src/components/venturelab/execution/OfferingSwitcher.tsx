"use client";

import { Building2 } from "lucide-react";
import type { VentureOffering } from "@/services/offering.services";
import { cn } from "@/lib/utils";
import { OfferingDot } from "../shared/offerings";

/** Scope key for the venture's general roadmap (rows without an offering). */
export const GENERAL = "__general";

/** Which product / service / VP roadmap the Execution Hub shows. */
export default function OfferingSwitcher({
  offerings,
  selected,
  started,
  showGeneral,
  onSelect,
}: {
  offerings: VentureOffering[];
  /** An offering id, or GENERAL. */
  selected: string;
  /** Scopes (offering ids / GENERAL) that already have a roadmap. */
  started: Set<string>;
  showGeneral: boolean;
  onSelect: (scope: string) => void;
}) {
  const pill = (on: boolean) =>
    cn(
      "inline-flex min-h-10 max-w-[240px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/50",
      on ? "border-transparent bg-slate-900 text-white shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-slate-300",
    );
  const sub = (on: boolean, scope: string) =>
    !started.has(scope) && <span className={cn("shrink-0 text-[10px] font-semibold", on ? "text-white/70" : "text-slate-400")}>Not started</span>;
  return (
    <div role="radiogroup" aria-label="Product / service roadmap" data-offering-switcher className="vl-hscroll -mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {offerings.map((o) => {
        const on = selected === o.name;
        return (
          <button key={o.name} type="button" role="radio" aria-checked={on} data-offering-pill={o.name} onClick={() => onSelect(o.name)} title={o.tagline || o.offering_name} className={pill(on)}>
            <OfferingDot color={o.color_hex} className={cn("h-2.5 w-2.5", on && "ring-2 ring-white/60")} />
            <span className="min-w-0 truncate">{o.offering_name}</span>
            {sub(on, o.name)}
          </button>
        );
      })}
      {showGeneral && (
        <button type="button" role="radio" aria-checked={selected === GENERAL} data-offering-pill={GENERAL} onClick={() => onSelect(GENERAL)} className={pill(selected === GENERAL)}>
          <Building2 className="h-4 w-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">General roadmap</span>
        </button>
      )}
    </div>
  );
}
