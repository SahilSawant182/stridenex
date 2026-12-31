"use client";

import { Layers, Plus } from "lucide-react";
import { cn } from "@/lib/utils";
import { Card, VLButton } from "../shared/primitives";
import { OfferingDot } from "../shared/offerings";
import { GENERAL, type DiscoveryStory } from "./useDiscoveryStory";

const pill = (on: boolean) =>
  cn(
    "inline-flex min-h-10 max-w-[240px] shrink-0 items-center gap-2 rounded-full border px-3.5 text-sm font-semibold transition",
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/40",
    on ? "border-[#0f0fbd] bg-[#0f0fbd]/5 text-[#0f0fbd]" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
  );

/** Which product / service / VP this discovery story is about, with a way to start another. */
export default function OfferingContextBar({
  story,
  readOnly,
  onSelect,
  onCreate,
}: {
  story: DiscoveryStory;
  readOnly: boolean;
  /** A VOFF id, or GENERAL. */
  onSelect: (id: string) => void;
  onCreate: () => void;
}) {
  const { offerings, offering, hasGeneral } = story;
  if (!offerings.length && readOnly) return null;

  return (
    <Card className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between" data-offering-context={offering?.name ?? GENERAL}>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-500">
          <Layers className="h-3.5 w-3.5" aria-hidden /> {offerings.length ? "You’re discovering" : "What are you building?"}
        </p>
        {offerings.length ? (
          <>
            <div role="radiogroup" aria-label="Offering to discover" className="-mx-1 mt-2 flex gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap">
              {(hasGeneral || !offering) && (
                <button type="button" role="radio" aria-checked={!offering} onClick={() => onSelect(GENERAL)} className={pill(!offering)}>
                  General story
                </button>
              )}
              {offerings.map((o) => (
                <button key={o.name} type="button" role="radio" aria-checked={offering?.name === o.name} data-offering={o.name} onClick={() => onSelect(o.name)} className={pill(offering?.name === o.name)}>
                  <OfferingDot color={o.color_hex} />
                  <span className="truncate">{o.offering_name}</span>
                </button>
              ))}
            </div>
            {offering?.tagline && <p className="mt-1 break-words text-sm text-slate-600">{offering.tagline}</p>}
          </>
        ) : (
          <p className="mt-1 text-sm text-slate-600">Name your first product or service to give it its own canvas layer, or just start without one.</p>
        )}
      </div>
      {!readOnly && (
        <VLButton variant="outline" onClick={onCreate} className="shrink-0 whitespace-normal">
          <Plus className="h-4 w-4 shrink-0" aria-hidden /> New Product / Service / VP
        </VLButton>
      )}
    </Card>
  );
}
