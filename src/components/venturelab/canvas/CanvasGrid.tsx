"use client";

import { BMC_STORY_ORDER } from "@/lib/venturelab/constants";
import type { VentureOffering } from "@/services/offering.services";
import CanvasBlockCell, { type BlockActions } from "./CanvasBlockCell";
import type { NotesByBlock, ProgressByBlock } from "./useCanvas";

/**
 * Osterwalder 9-block grid. Layout lives in venturelab.css (.vl-bmc-grid):
 *   ≥1280px  10-column canonical layout (Partners | Activities/Resources | Value |
 *            Relationships/Channels | Segments, then Cost | Revenue)
 *   768–1279 2-column stacked layout
 *   <768     single column in storytelling order
 */
export default function CanvasGrid({
  notes,
  readOnly,
  actions,
  revealCount,
  progress,
  offerings,
  activeOffering,
}: {
  notes: NotesByBlock;
  /** Linked-milestone progress per block (live canvas only; not for old versions). */
  progress?: ProgressByBlock;
  readOnly?: boolean;
  /** Offerings a note can be tagged with. */
  offerings: VentureOffering[];
  /** The offering being filtered to; new notes get its tag. */
  activeOffering: string | null;
  actions?: BlockActions;
  /** During "Replay Reveal", how many blocks (in story order) are visible. null = all. */
  revealCount: number | null;
}) {
  return (
    <div className="vl-bmc-grid">
      {BMC_STORY_ORDER.map((id, i) => (
        <CanvasBlockCell
          // Remounts per filter so an open "add" form starts with the right tags.
          key={`${id}:${activeOffering ?? ""}`}
          id={id}
          notes={notes[id]}
          readOnly={readOnly}
          actions={actions}
          offerings={offerings}
          activeOffering={activeOffering}
          progress={progress?.[id]}
          revealClass={revealCount === null ? undefined : i < revealCount ? "vl-reveal-shown" : "vl-reveal-hidden"}
        />
      ))}
    </div>
  );
}
