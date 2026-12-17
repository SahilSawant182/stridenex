"use client";

import { useEffect, useState } from "react";
import { useVentureLab } from "../VentureLabProvider";
import { discoveryStoryService, parseChips, type StoryAnswer, type StoryChapter } from "@/services/discoveryStory.services";
import { offeringService, type OfferingInput, type VentureOffering } from "@/services/offering.services";

export interface ChapterDraft {
  /** The student's answer points, in the order added. */
  points: string[];
  /** Child row id once the answer has been saved. */
  rowName?: string;
}

type Drafts = Record<string, ChapterDraft>; // keyed by chapter.name

const EMPTY: ChapterDraft = { points: [] };

export const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

export const isAnswered = (d: ChapterDraft | undefined) => !!d && d.points.length > 0;

/** "Customer Segments" → "customer_segments" */
const keyOf = (block: string) => block.trim().toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");

/**
 * `selected_chips` holds every item as a JSON list (the source of truth);
 * `student_answer` is the same items joined with "; " for reading. Older saves
 * without the list fall back to splitting the text.
 */
function pointsFrom(row: StoryAnswer): string[] {
  const items = parseChips(row.selected_chips).map((c) => c.trim()).filter(Boolean);
  if (items.length) return items;
  return (row.student_answer ?? "").split(/;|\n/).map((l) => l.trim()).filter(Boolean);
}

/** Fold saved rows into drafts, matching on chapter_ref and falling back to chapter_number. */
function draftsFrom(chapters: StoryChapter[], rows: StoryAnswer[]): Drafts {
  const out: Drafts = {};
  for (const ch of chapters) {
    const row = rows.find((r) => r.chapter_ref === ch.name) ?? rows.find((r) => r.chapter_number === ch.chapter_number);
    out[ch.name] = row ? { points: pointsFrom(row), rowName: row.name } : EMPTY;
  }
  return out;
}

const samePoints = (a: string[], b: string[]) => JSON.stringify(a) === JSON.stringify(b);

/** URL value for the venture's general story (answers not tied to any offering). */
export const GENERAL = "none";

type State = {
  chapters: StoryChapter[];
  offerings: VentureOffering[];
  /** Every saved answer of the venture, all offerings together. */
  rows: StoryAnswer[];
  /** Edits per story ("" = general, else VOFF id) and chapter. Kept apart so offerings never mix. */
  edits: Record<string, Record<string, string[]>>;
  loading: boolean;
  error: string | null;
};

/**
 * Chapters + this venture's saved story answers for one offering, with edit and save.
 * Everything is persisted on the backend (no local storage). Render the consumer with
 * `key={ventureId}` so switching ventures reloads.
 *
 * `requested` is the offering id from the URL: an unknown or missing one opens the first
 * offering, and GENERAL (or a venture without offerings) the general story.
 */
export function useDiscoveryStory(ventureId: string, requested: string | null) {
  const [state, setState] = useState<State>({ chapters: [], offerings: [], rows: [], edits: {}, loading: true, error: null });
  const [saving, setSaving] = useState(false);
  const { syncVenture } = useVentureLab();

  const fetchAll = () =>
    Promise.all([discoveryStoryService.getChapters(), discoveryStoryService.getAnswers(ventureId), offeringService.list(ventureId)]).then(
      ([chapters, rows, offerings]) => ({ chapters, rows, offerings, edits: {}, loading: false, error: null }) satisfies State,
    );

  useEffect(() => {
    let cancelled = false;
    fetchAll().then(
      (s) => !cancelled && setState(s),
      (e) => !cancelled && setState((p) => ({ ...p, loading: false, error: errMsg(e) })),
    );
    return () => {
      cancelled = true;
    };
    // fetchAll only depends on ventureId
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventureId]);

  const retry = () => {
    setState((p) => ({ ...p, loading: true, error: null }));
    fetchAll().then(setState, (e) => setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
  };

  const offering = requested === GENERAL ? null : (state.offerings.find((o) => o.name === requested) ?? state.offerings[0] ?? null);
  const storyKey = offering?.name ?? "";
  const rowsOf = (key: string) => state.rows.filter((r) => (r.offering || "") === key);
  const saved = draftsFrom(state.chapters, rowsOf(storyKey));
  const edits = state.edits[storyKey] ?? {};

  const draftOf = (ch: StoryChapter): ChapterDraft => {
    const base = saved[ch.name] ?? EMPTY;
    return edits[ch.name] ? { ...base, points: edits[ch.name] } : base;
  };

  const setPoints = (ch: StoryChapter, fn: (points: string[]) => string[]) => {
    const base = saved[ch.name]?.points ?? [];
    setState((p) => {
      const own = p.edits[storyKey] ?? {};
      return { ...p, edits: { ...p.edits, [storyKey]: { ...own, [ch.name]: fn(own[ch.name] ?? base) } } };
    });
  };

  /** Add one answer point (ignores blanks and case-insensitive duplicates). */
  const addPoint = (ch: StoryChapter, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setPoints(ch, (pts) => (pts.some((p) => p.toLowerCase() === clean.toLowerCase()) ? pts : [...pts, clean]));
  };

  const removePoint = (ch: StoryChapter, index: number) => setPoints(ch, (pts) => pts.filter((_, i) => i !== index));

  const dirty = state.chapters.some((ch) => edits[ch.name] && !samePoints(edits[ch.name], saved[ch.name]?.points ?? []));

  /**
   * Save every answered chapter (plus any previously saved row, so clearing an
   * answer is persisted too). Resolves true on success; rejects with the server's message.
   */
  const save = async (opts: { force?: boolean } = {}): Promise<boolean> => {
    if (saving) return false;
    if (!dirty && !opts.force) return true;
    const answers: StoryAnswer[] = state.chapters
      .map((ch) => ({ ch, d: draftOf(ch) }))
      .filter(({ d }) => isAnswered(d) || d.rowName)
      .map(({ ch, d }) => ({
        ...(d.rowName ? { name: d.rowName } : {}),
        chapter_number: ch.chapter_number,
        chapter_ref: ch.name,
        question_key: keyOf(ch.mapped_bmc_block),
        mapped_bmc_block: ch.mapped_bmc_block,
        student_answer: d.points.join("; "),
        selected_chips: JSON.stringify(d.points),
        synced_to_canvas: 1,
        ...(offering ? { offering: offering.name } : {}),
      }));
    if (answers.length === 0) return true;
    setSaving(true);
    try {
      let rows = await discoveryStoryService.saveAnswers(ventureId, answers);
      if (offering) {
        // An answer that lost its offering would show up in the general story instead,
        // so never report that as saved. Re-read once in case the response left the field out.
        const linked = () =>
          answers.every((a) => a.selected_chips === "[]" || rows.some((r) => r.chapter_ref === a.chapter_ref && r.offering === offering.name));
        if (!linked()) rows = await discoveryStoryService.getAnswers(ventureId);
        if (!linked()) throw new Error(`the server didn’t link your answers to “${offering.offering_name}”. Please try again in a moment.`);
      }
      // Edits made during the request stay on top of the saved rows.
      setState((p) => ({ ...p, rows }));
      // Saving the story can move the venture to the Story stage.
      void syncVenture(ventureId);
      return true;
    } finally {
      setSaving(false);
    }
  };

  const createOffering = async (input: OfferingInput) => {
    const created = await offeringService.create(ventureId, input);
    setState((p) => ({ ...p, offerings: [...p.offerings, created] }));
    return created;
  };

  const answeredCount = state.chapters.filter((ch) => isAnswered(draftOf(ch))).length;
  const clarity = state.chapters.length ? Math.round((answeredCount / state.chapters.length) * 100) : 0;
  /** True when the venture has answers from before it had offerings. */
  const hasGeneral = rowsOf("").some((r) => pointsFrom(r).length > 0);

  return {
    chapters: state.chapters,
    offerings: state.offerings,
    loading: state.loading,
    error: state.error,
    offering,
    hasGeneral,
    saving,
    dirty,
    clarity,
    answeredCount,
    draftOf,
    addPoint,
    removePoint,
    save,
    retry,
    createOffering,
  };
}

export type DiscoveryStory = ReturnType<typeof useDiscoveryStory>;
