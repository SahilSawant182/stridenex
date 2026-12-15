"use client";

import { useState } from "react";
import { Check, Loader2, Trash2 } from "lucide-react";
import { safeColor, type OfferingInput, type VentureOffering } from "@/services/offering.services";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { FieldLabel, Modal, VLButton, inputClass } from "./primitives";

const PALETTE = ["#0f0fbd", "#ff6b00", "#059669", "#7c3aed", "#e11d48", "#0284c7", "#ca8a04", "#475569"];

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

export function OfferingDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", className)} style={{ backgroundColor: safeColor(color) }} />;
}

type BadgeLike = Pick<VentureOffering, "name" | "offering_name" | "color_hex">;

/** Which offerings a note belongs to. Renders nothing for untagged notes. */
export function OfferingBadges({ badges }: { badges?: BadgeLike[] }) {
  if (!badges?.length) return null;
  return (
    <ul className="mt-1.5 flex flex-wrap gap-1" aria-label="Offerings" data-offering-badges>
      {badges.map((b) => {
        const c = safeColor(b.color_hex);
        return (
          <li
            key={b.name}
            data-offering-badge={b.name}
            className="inline-flex max-w-full items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-semibold leading-tight text-slate-700"
            style={{ backgroundColor: `${c}14`, borderColor: `${c}55` }}
          >
            <OfferingDot color={c} className="h-1.5 w-1.5" />
            <span className="min-w-0 break-words">{b.offering_name}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Toggleable chips to tag a note with one or more offerings. */
export function OfferingChips({
  offerings,
  selected,
  onChange,
  disabled,
}: {
  offerings: VentureOffering[];
  selected: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  if (!offerings.length) return null;
  return (
    <div role="group" aria-label="Which offerings is this for?" className="flex flex-wrap gap-1" data-offering-chips>
      {offerings.map((o) => {
        const on = selected.includes(o.name);
        return (
          <button
            key={o.name}
            type="button"
            aria-pressed={on}
            disabled={disabled}
            data-offering-chip={o.name}
            onClick={() => onChange(on ? selected.filter((x) => x !== o.name) : [...selected, o.name])}
            className={cn(
              "inline-flex min-h-8 max-w-full items-center gap-1 rounded-full border px-2 text-[11px] font-semibold transition",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/40 disabled:opacity-50",
              on ? "text-slate-800" : "border-slate-200 bg-white text-slate-500 hover:border-slate-300",
            )}
            style={on ? { backgroundColor: `${o.color_hex}1f`, borderColor: o.color_hex } : undefined}
          >
            {on ? <Check className="h-3 w-3 shrink-0" aria-hidden /> : <OfferingDot color={o.color_hex} />}
            <span className="min-w-0 truncate">{o.offering_name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Create (no `offering`) or edit an offering. Mount it only while open so the fields start fresh. */
export function OfferingFormModal({
  offering,
  onClose,
  onSubmit,
}: {
  offering?: VentureOffering;
  onClose: () => void;
  /** Rejects with the server's message, which is shown while the form stays open. */
  onSubmit: (input: OfferingInput) => Promise<void>;
}) {
  const { showToast } = useToast();
  const [name, setName] = useState(offering?.offering_name ?? "");
  const [tagline, setTagline] = useState(offering?.tagline ?? "");
  /** "" = let the backend choose the next palette colour. */
  const [color, setColor] = useState(offering?.color_hex ?? "");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      // When editing, "" clears the tagline.
      await onSubmit({
        offering_name: name.trim(),
        ...(offering || tagline.trim() ? { tagline: tagline.trim() } : {}),
        ...(color ? { color_hex: color } : {}),
      });
    } catch (err) {
      showToast(`Couldn’t save: ${errMsg(err)}`, "error");
      setBusy(false);
    }
  };

  const swatches = color && !PALETTE.includes(color) ? [color, ...PALETTE] : PALETTE;

  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      size="sm"
      title={offering ? "Edit offering" : "Add a product, service or VP"}
      description={offering ? undefined : "Each one becomes its own colour-coded layer on your canvas."}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-offering-form" disabled={busy || !name.trim()}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
            {offering ? "Save changes" : "Create & start discovery"}
          </VLButton>
        </>
      }
    >
      <form id="vl-offering-form" onSubmit={submit} className="space-y-4">
        <div>
          <FieldLabel htmlFor="vl-offering-name">Name</FieldLabel>
          <input id="vl-offering-name" autoFocus required maxLength={140} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Student App" className={inputClass} />
        </div>
        <div>
          <FieldLabel htmlFor="vl-offering-tagline">Tagline (optional)</FieldLabel>
          <input id="vl-offering-tagline" maxLength={140} value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="What it does, in one line" className={inputClass} />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-semibold text-slate-800">Colour</legend>
          <div className="flex flex-wrap items-center gap-2">
            {!offering && (
              <button
                type="button"
                aria-pressed={!color}
                onClick={() => setColor("")}
                className={cn("min-h-9 rounded-full border px-3 text-xs font-bold", color ? "border-slate-200 text-slate-500" : "border-[#0f0fbd] bg-[#0f0fbd]/5 text-[#0f0fbd]")}
              >
                Auto
              </button>
            )}
            {swatches.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={cn("flex h-9 w-9 items-center justify-center rounded-full text-white ring-offset-2", color === c && "ring-2 ring-slate-900")}
                style={{ backgroundColor: c }}
              >
                {color === c && <Check className="h-4 w-4" aria-hidden />}
              </button>
            ))}
          </div>
        </fieldset>
      </form>
    </Modal>
  );
}

export function DeleteOfferingModal({ offering, onClose, onConfirm }: { offering: VentureOffering; onClose: () => void; onConfirm: () => Promise<void> }) {
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  const confirm = async () => {
    setBusy(true);
    try {
      await onConfirm();
    } catch (e) {
      showToast(`Couldn’t delete it: ${errMsg(e)}`, "error");
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      size="sm"
      title={`Delete “${offering.offering_name}”?`}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton variant="danger" onClick={() => void confirm()} disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />} Delete
          </VLButton>
        </>
      }
    >
      <p className="text-sm text-slate-600">
        Shared items used by other offerings will remain on the canvas; items unique to this offering and its discovery answers will be removed.
      </p>
    </Modal>
  );
}
