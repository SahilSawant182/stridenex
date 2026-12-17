"use client";

import { MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import type { VentureOffering } from "@/services/offering.services";
import { cn } from "@/lib/utils";
import { Dropdown, DropdownContent, DropdownItem, DropdownTrigger, VLButton } from "../shared/primitives";
import { OfferingDot } from "../shared/offerings";

export interface OfferingManageActions {
  onAdd: () => void;
  onEdit: (o: VentureOffering) => void;
  onDelete: (o: VentureOffering) => void;
}

const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#0f0fbd]/50";

/** Layer filter above the canvas: everything, or one offering's notes. */
export default function OfferingFilterBar({
  offerings,
  counts,
  total,
  filter,
  onFilter,
  manage,
}: {
  offerings: VentureOffering[];
  /** Notes per offering id. */
  counts: Record<string, number>;
  total: number;
  filter: string | null;
  onFilter: (id: string | null) => void;
  /** Omitted for Viewers and old versions. */
  manage?: OfferingManageActions;
}) {
  const shell = (on: boolean) =>
    cn(
      "flex min-h-10 shrink-0 items-center rounded-full border text-sm font-semibold transition",
      on ? "border-[#0f0fbd] bg-[#0f0fbd]/5 text-[#0f0fbd] ring-1 ring-[#0f0fbd]" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300",
    );
  const count = (n: number, on: boolean) => (
    <span className={cn("rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums", on ? "bg-[#0f0fbd] text-white" : "bg-slate-100 text-slate-600")}>{n}</span>
  );

  return (
    <div className="vl-no-print flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between" data-offering-filter={filter ?? "all"}>
      <div role="group" aria-label="Show notes for" className="-mx-1 flex min-w-0 flex-1 gap-2 overflow-x-auto px-1 py-1 sm:flex-wrap sm:overflow-visible">
        <div className={shell(!filter)}>
          <button type="button" aria-pressed={!filter} data-offering-pill="all" onClick={() => onFilter(null)} className={cn("flex min-h-10 items-center gap-2 whitespace-nowrap rounded-full px-3.5", focusRing)}>
            All Offerings (Cumulative) {count(total, !filter)}
          </button>
        </div>
        {offerings.map((o) => {
          const on = filter === o.name;
          return (
            <div key={o.name} className={shell(on)}>
              <button
                type="button"
                aria-pressed={on}
                data-offering-pill={o.name}
                title={o.tagline || undefined}
                onClick={() => onFilter(o.name)}
                className={cn("flex min-h-10 items-center gap-2 rounded-full pl-3.5", manage ? "pr-1" : "pr-3.5", focusRing)}
              >
                <OfferingDot color={o.color_hex} />
                <span className="max-w-[180px] truncate">{o.offering_name}</span>
                {count(counts[o.name] ?? 0, on)}
              </button>
              {manage && (
                <Dropdown>
                  <DropdownTrigger asChild>
                    <button type="button" aria-label={`Manage ${o.offering_name}`} className={cn("flex h-10 w-9 items-center justify-center rounded-full text-slate-400 hover:text-slate-800", focusRing)}>
                      <MoreHorizontal className="h-4 w-4" aria-hidden />
                    </button>
                  </DropdownTrigger>
                  <DropdownContent>
                    <DropdownItem onSelect={() => manage.onEdit(o)}>
                      <Pencil className="h-4 w-4" aria-hidden /> Edit
                    </DropdownItem>
                    <DropdownItem tone="danger" onSelect={() => manage.onDelete(o)}>
                      <Trash2 className="h-4 w-4" aria-hidden /> Delete
                    </DropdownItem>
                  </DropdownContent>
                </Dropdown>
              )}
            </div>
          );
        })}
      </div>
      {manage && (
        <VLButton variant="outline" onClick={manage.onAdd} data-add-offering className="shrink-0 rounded-full">
          <Plus className="h-4 w-4" aria-hidden /> Add Another VP / Service
        </VLButton>
      )}
    </div>
  );
}
