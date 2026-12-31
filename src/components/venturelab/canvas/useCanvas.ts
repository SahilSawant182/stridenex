"use client";

import { useEffect, useState } from "react";
import type { BmcBlockId, CanvasBlocks } from "@/types/venturelab";
import { BMC_BLOCKS, bmcBlockIdByName } from "@/lib/venturelab/constants";
import { emptyCanvas } from "@/lib/venturelab/utils";
import { useVentureLab } from "../VentureLabProvider";
import {
  canvasService,
  type BMCBlockProgress,
  type ActiveCanvasData,
  type CanvasNote,
  type CanvasNoteBlocks,
  type CanvasVersionSummary,
} from "@/services/canvas.services";
import { offeringService, type OfferingInput, type VentureOffering } from "@/services/offering.services";

export type NotesByBlock = Record<BmcBlockId, CanvasNote[]>;

export const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

const BLOCK_IDS = Object.keys(BMC_BLOCKS) as BmcBlockId[];

/** Block name to send for a new note when the canvas hasn't told us its spelling yet. */
const DEFAULT_BLOCK_NAME: Record<BmcBlockId, string> = {
  ...(Object.fromEntries(BLOCK_IDS.map((id) => [id, BMC_BLOCKS[id].name])) as Record<BmcBlockId, string>),
  kp: "Key Partnerships",
};

const emptyNotes = (): NotesByBlock => Object.fromEntries(BLOCK_IDS.map((id) => [id, []])) as unknown as NotesByBlock;

/** Group backend blocks (keyed by name) by block id; also remember each block's backend spelling. */
function group(blocks: CanvasNoteBlocks) {
  const notes = emptyNotes();
  const names: Partial<Record<BmcBlockId, string>> = {};
  for (const [name, rows] of Object.entries(blocks)) {
    const id = bmcBlockIdByName(name);
    if (!id) continue;
    names[id] = name;
    notes[id].push(...rows);
  }
  return { notes, names };
}

/** Only the notes tagged with one offering. */
export function notesForOffering(notes: NotesByBlock, offering: string | null): NotesByBlock {
  if (!offering) return notes;
  return mapNotes(notes, (list) => list.filter((n) => n.offering_tags.includes(offering)));
}

const mapNotes = (notes: NotesByBlock, fn: (list: CanvasNote[]) => CanvasNote[]) =>
  Object.fromEntries(BLOCK_IDS.map((id) => [id, fn(notes[id])])) as NotesByBlock;

/** How many notes each offering has (a shared note counts for every one of its offerings). */
export function countByOffering(notes: NotesByBlock): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of BLOCK_IDS) for (const n of notes[id]) for (const tag of n.offering_tags) out[tag] = (out[tag] ?? 0) + 1;
  return out;
}

export type NotePatch = { item_text?: string; is_assumption?: number; offering_tags?: string[] };

export type ProgressByBlock = Partial<Record<BmcBlockId, BMCBlockProgress>>;

/** Backend block_progress (keyed by block name) by block id. */
function progressById(raw: ActiveCanvasData["block_progress"]): ProgressByBlock {
  const out: ProgressByBlock = {};
  for (const [name, p] of Object.entries(raw ?? {})) {
    const id = bmcBlockIdByName(name);
    if (id) out[id] = p;
  }
  return out;
}

/** Shape the notes for code that still reads the local canvas (Export, Overview progress, search). */
export function toLocalBlocks(notes: NotesByBlock): CanvasBlocks {
  const out = emptyCanvas();
  for (const id of BLOCK_IDS) out[id] = notes[id].map((n) => ({ id: n.row_id, text: n.item_text, isAssumption: !!n.is_assumption }));
  return out;
}

type State = {
  canvas: ActiveCanvasData | null;
  notes: NotesByBlock;
  names: Partial<Record<BmcBlockId, string>>;
  versions: CanvasVersionSummary[];
  loading: boolean;
  error: string | null;
};

type Viewing = { version: CanvasVersionSummary; notes: NotesByBlock; offerings: VentureOffering[] } | null;

/**
 * The venture's active canvas + version history, with note CRUD. Render the
 * consumer with `key={ventureId}` so switching ventures reloads.
 */
export function useCanvas(ventureId: string) {
  const [state, setState] = useState<State>({ canvas: null, notes: emptyNotes(), names: {}, versions: [], loading: true, error: null });
  const [viewing, setViewing] = useState<Viewing>(null);
  const [viewLoading, setViewLoading] = useState(false);
  const { syncVenture } = useVentureLab();
  /** Canvas events (creating the canvas, adding items) can move the venture to the Canvas stage. */
  const syncStage = () => void syncVenture(ventureId);

  const fetchAll = () =>
    Promise.all([canvasService.getActiveCanvas(ventureId), canvasService.getCanvasVersions(ventureId)]).then(([canvas, versions]) => {
      const { notes, names } = group(canvas.blocks);
      return { canvas, notes, names, versions, loading: false, error: null } satisfies State;
    });

  useEffect(() => {
    let cancelled = false;
    fetchAll().then(
      (s) => {
        if (cancelled) return;
        setState(s);
        // get_active_canvas creates the canvas for a brand-new venture.
        void syncVenture(ventureId);
      },
      (e) => !cancelled && setState((p) => ({ ...p, loading: false, error: errMsg(e) })),
    );
    return () => {
      cancelled = true;
    };
    // fetchAll only depends on ventureId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventureId]);

  /*
   * Block progress follows milestones finished in the Execution Hub. The canvas page
   * re-fetches on every visit; also refresh it when the browser tab becomes visible again.
   */
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      canvasService
        .getActiveCanvas(ventureId)
        .then((c) => setState((p) => (p.canvas ? { ...p, canvas: { ...p.canvas, block_progress: c.block_progress } } : p)))
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [ventureId]);

  /** Re-read the active canvas and versions (after add without an echoed row, snapshot, restore). */
  const reload = () => fetchAll().then(setState);

  const retry = () => {
    setState((p) => ({ ...p, loading: true, error: null }));
    reload().catch((e) => setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
  };

  const setNotes = (fn: (n: NotesByBlock) => NotesByBlock) => setState((p) => ({ ...p, notes: fn(p.notes) }));

  /* ---------------- Notes (active canvas) ---------------- */

  const addNote = async (block: BmcBlockId, text: string, isAssumption: boolean, tags: string[] = []) => {
    const clean = text.trim();
    if (!clean) return;
    const note = await canvasService.addCanvasItem({
      venture: ventureId,
      block_name: state.names[block] ?? DEFAULT_BLOCK_NAME[block],
      item_text: clean,
      is_assumption: isAssumption ? 1 : 0,
      ...(tags.length ? { offering_tags: tags } : {}),
    });
    if (note) setNotes((n) => ({ ...n, [block]: [...n[block], note] }));
    else await reload(); // the backend didn't echo the row, so read it back to get its id
    syncStage();
  };

  /** Optimistic edit; rolls back and rethrows if the server refuses. */
  const updateNote = async (block: BmcBlockId, note: CanvasNote, patch: NotePatch) => {
    const apply = (to: Partial<CanvasNote>) =>
      setNotes((n) => ({ ...n, [block]: n[block].map((x) => (x.row_id === note.row_id ? { ...x, ...to } : x)) }));
    // Undo only what this edit changed, so a failed edit can't revert another one.
    const before: Partial<CanvasNote> = {};
    if (patch.item_text !== undefined) before.item_text = note.item_text;
    if (patch.is_assumption !== undefined) before.is_assumption = note.is_assumption;
    if (patch.offering_tags) {
      before.offering_tags = note.offering_tags;
      before.offering_badges = note.offering_badges;
    }
    apply(patch.offering_tags ? { ...patch, offering_badges: (state.canvas?.offerings ?? []).filter((o) => patch.offering_tags!.includes(o.name)) } : patch);
    try {
      await canvasService.updateCanvasItem({ venture: ventureId, row_id: note.row_id, ...patch });
    } catch (e) {
      apply(before);
      throw e;
    }
  };

  /** Optimistic delete; puts the note back in place if the server refuses. */
  const deleteNote = async (block: BmcBlockId, note: CanvasNote) => {
    const index = state.notes[block].findIndex((x) => x.row_id === note.row_id);
    setNotes((n) => ({ ...n, [block]: n[block].filter((x) => x.row_id !== note.row_id) }));
    try {
      await canvasService.deleteCanvasItem(ventureId, note.row_id);
    } catch (e) {
      setNotes((n) => {
        const list = [...n[block]];
        list.splice(index < 0 ? list.length : index, 0, note);
        return { ...n, [block]: list };
      });
      throw e;
    }
  };

  /**
   * Undo a delete: re-create the note (the backend has no un-delete, so it gets a
   * new row id) and put it back at its old position in the block.
   */
  const restoreNote = async (block: BmcBlockId, note: CanvasNote, index: number) => {
    const back = await canvasService.addCanvasItem({
      venture: ventureId,
      block_name: state.names[block] ?? DEFAULT_BLOCK_NAME[block],
      item_text: note.item_text,
      is_assumption: note.is_assumption ? 1 : 0,
      ...(note.offering_tags.length ? { offering_tags: note.offering_tags } : {}),
    });
    if (!back) return reload();
    setNotes((n) => {
      const list = n[block].filter((x) => x.row_id !== back.row_id);
      list.splice(Math.min(Math.max(index, 0), list.length), 0, back);
      return { ...n, [block]: list };
    });
  };

  /* ---------------- Offerings ---------------- */

  const createOffering = async (input: OfferingInput) => {
    const created = await offeringService.create(ventureId, input);
    setState((p) => (p.canvas ? { ...p, canvas: { ...p.canvas, offerings: [...p.canvas.offerings, created] } } : p));
    return created;
  };

  const updateOffering = async (name: string, input: OfferingInput) => {
    await offeringService.update(name, input);
    const patch = <T extends { name: string }>(o: T) => (o.name === name ? { ...o, ...input } : o);
    setState((p) =>
      p.canvas
        ? {
            ...p,
            canvas: { ...p.canvas, offerings: p.canvas.offerings.map(patch) },
            notes: mapNotes(p.notes, (list) => list.map((n) => ({ ...n, offering_badges: n.offering_badges.map(patch) }))),
          }
        : p,
    );
  };

  /** Notes only this offering had go with it; shared ones just lose its tag (as the backend does). */
  const deleteOffering = async (name: string) => {
    await offeringService.remove(name);
    setState((p) =>
      p.canvas
        ? {
            ...p,
            canvas: { ...p.canvas, offerings: p.canvas.offerings.filter((o) => o.name !== name) },
            notes: mapNotes(p.notes, (list) =>
              list
                .filter((n) => !(n.offering_tags.length === 1 && n.offering_tags[0] === name))
                .map((n) => ({ ...n, offering_tags: n.offering_tags.filter((t) => t !== name), offering_badges: n.offering_badges.filter((b) => b.name !== name) })),
            ),
          }
        : p,
    );
    // Pick up the server's version counts; what's on screen is already right if this fails.
    void reload().catch(() => undefined);
  };

  /* ---------------- Versions ---------------- */

  const saveSnapshot = async (note: string) => {
    await canvasService.saveCanvasVersion(ventureId, note.trim());
    await reload();
  };

  /** Open a historical version read-only. Picking the active version returns to the live canvas. */
  const viewVersion = async (version: CanvasVersionSummary) => {
    if (version.is_active) {
      setViewing(null);
      return;
    }
    setViewLoading(true);
    try {
      const data = await canvasService.getCanvasVersion(version.name);
      setViewing({ version, notes: group(data.blocks).notes, offerings: data.offerings });
    } finally {
      setViewLoading(false);
    }
  };

  const restore = async (version: CanvasVersionSummary, note?: string) => {
    await canvasService.restoreCanvasVersion(version.name, note);
    setViewing(null);
    await reload();
  };

  const counts = (notes: NotesByBlock) => {
    const all = BLOCK_IDS.flatMap((id) => notes[id]);
    const assumptions = all.filter((n) => n.is_assumption).length;
    return { total: all.length, assumptions, validated: all.length - assumptions };
  };

  return {
    ...state,
    /** Live progress of the milestones linked to each block (absent on older backends). */
    progress: progressById(state.canvas?.block_progress),
    viewing,
    viewLoading,
    closeVersion: () => setViewing(null),
    counts,
    retry,
    addNote,
    updateNote,
    deleteNote,
    restoreNote,
    createOffering,
    updateOffering,
    deleteOffering,
    saveSnapshot,
    viewVersion,
    restore,
  };
}

export type CanvasState = ReturnType<typeof useCanvas>;
