import { apiService } from "./api.services";
import { request } from "./frappe";
import { safeColor, toOfferings, type VentureOffering } from "./offering.services";

const BASE = "method/stridenex_app.entrepreneurship.doctype.venture_bmc_canvas.venture_bmc_canvas";

/** The offering a note is tagged with, as shown on the note. */
export type OfferingBadge = Pick<VentureOffering, "name" | "offering_name" | "color_hex">;

/** One sticky note on the canvas (a child row of the canvas doc). */
export interface CanvasNote {
  row_id: string;
  block_name: string; // e.g. "Value Propositions"
  item_text: string;
  is_assumption: number; // 1 = Assumption, 0 = Validated
  source_type?: string;
  order_index?: number;
  story_answer_ref?: string;
  /** VOFF ids this note belongs to; empty for notes made before offerings existed. */
  offering_tags: string[];
  offering_badges: OfferingBadge[];
}

export interface AddOfferingResult {
  added_count: number;
  merged_count: number;
}

/** Notes grouped by backend block name. */
export type CanvasNoteBlocks = Record<string, CanvasNote[]>;

/** A milestone linked to a BMC block. */
export interface BMCBlockMilestoneSummary {
  name: string;
  sequence: number;
  title: string;
  status: string;
  completion_percent: number;
}

export const BLOCK_STATUSES = ["Unlinked", "Pending", "In Progress", "Completed"] as const;
export type BlockStatus = (typeof BLOCK_STATUSES)[number];

/** How far the milestones linked to a block have got. Completed only when all of them are. */
export interface BMCBlockProgress {
  block_status: BlockStatus;
  total_linked: number;
  completed_linked: number;
  progress_percent: number;
  milestones: BMCBlockMilestoneSummary[];
}

export interface ActiveCanvasData {
  name: string;
  venture: string;
  version_number: number;
  version_label?: string;
  is_active: number;
  total_items_count: number;
  assumptions_count: number;
  blocks: CanvasNoteBlocks;
  /** Keyed by backend block name (e.g. "Key Partnerships"). */
  block_progress?: Record<string, BMCBlockProgress>;
  offerings: VentureOffering[];
}

export interface CanvasVersionSummary {
  name: string;
  venture: string;
  version_number: number;
  version_label: string; // e.g. "1.0", "1.1", "2"
  version_note?: string;
  is_active: number;
  total_items_count: number;
  assumptions_count: number;
  creation: string;
  modified: string;
}

/** A historical snapshot, normalised to the same block grouping as the active canvas. */
export interface CanvasVersionData extends Partial<CanvasVersionSummary> {
  name: string;
  blocks: CanvasNoteBlocks;
  offerings: VentureOffering[];
}

/** Every endpoint answers { message: { status, message, data } }. */
function unwrap<T>(res: unknown): T {
  const m = (res as { message?: { status?: string; message?: string; data?: T } } | null)?.message;
  if (!m || (m.status && m.status !== "success")) throw new Error(m?.message || "Something went wrong. Please try again.");
  return m.data as T;
}

type RawNote = Omit<Partial<CanvasNote>, "offering_tags"> & { name?: string; bmc_block?: string; offering_tags?: unknown };

/** Tags arrive as a list, or as a JSON string on some rows. */
function toTags(raw: unknown): string[] {
  let v = raw;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v || "[]");
    } catch {
      return [];
    }
  }
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : [];
}

/** Normalise a note row (versions may name fields `name` / `bmc_block`). */
const toNote = (r: RawNote): CanvasNote => ({
  ...r,
  row_id: r.row_id ?? r.name ?? "",
  block_name: r.block_name ?? r.bmc_block ?? "",
  item_text: r.item_text ?? "",
  is_assumption: r.is_assumption ? 1 : 0,
  offering_tags: toTags(r.offering_tags),
  offering_badges: (Array.isArray(r.offering_badges) ? r.offering_badges : []).map((b) => ({ ...b, color_hex: safeColor(b.color_hex) })),
});

/** Accept either `blocks: {name: notes[]}` or a flat `canvas_items` list. */
export function toBlocks(data: { blocks?: Record<string, RawNote[]>; canvas_items?: RawNote[] } | null | undefined): CanvasNoteBlocks {
  const out: CanvasNoteBlocks = {};
  if (data?.blocks && typeof data.blocks === "object") {
    for (const [block, rows] of Object.entries(data.blocks)) out[block] = (rows ?? []).map((r) => toNote({ block_name: block, ...r }));
  } else {
    for (const r of data?.canvas_items ?? []) {
      const n = toNote(r);
      (out[n.block_name] ??= []).push(n);
    }
  }
  for (const rows of Object.values(out)) rows.sort((a, b) => (a.order_index ?? 0) - (b.order_index ?? 0));
  return out;
}

const n = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function toBlockProgress(raw: unknown): Record<string, BMCBlockProgress> | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: Record<string, BMCBlockProgress> = {};
  for (const [block, v] of Object.entries(raw as Record<string, Partial<BMCBlockProgress>>)) {
    if (!v || typeof v !== "object") continue;
    const milestones = (Array.isArray(v.milestones) ? v.milestones : []).map((m: Partial<BMCBlockMilestoneSummary>) => ({
      name: m.name ?? "",
      sequence: n(m.sequence),
      title: m.title ?? m.name ?? "Milestone",
      status: m.status ?? "Pending",
      completion_percent: Math.max(0, Math.min(100, n(m.completion_percent))),
    }));
    const total = v.total_linked !== undefined ? n(v.total_linked) : milestones.length;
    const done = v.completed_linked !== undefined ? n(v.completed_linked) : milestones.filter((m) => m.status === "Completed").length;
    const status = (BLOCK_STATUSES as readonly string[]).includes(v.block_status as string)
      ? (v.block_status as BlockStatus)
      : total === 0
        ? "Unlinked"
        : done === total
          ? "Completed"
          : done > 0 || milestones.some((m) => m.status === "In Progress")
            ? "In Progress"
            : "Pending";
    out[block] = {
      block_status: status,
      total_linked: total,
      completed_linked: done,
      progress_percent: v.progress_percent !== undefined ? Math.max(0, Math.min(100, n(v.progress_percent))) : total ? Math.round((done / total) * 100) : 0,
      milestones: milestones.sort((a, b) => a.sequence - b.sequence),
    };
  }
  return out;
}

export const canvasService = {
  /** 1. GET get_active_canvas (every offering; the UI filters) — the backend creates version 1 for a brand-new venture. */
  async getActiveCanvas(ventureId: string): Promise<ActiveCanvasData> {
    const data = unwrap<ActiveCanvasData & { canvas_items?: RawNote[] }>(await apiService.get(`${BASE}.get_active_canvas`, { params: { venture: ventureId } }));
    return { ...data, blocks: toBlocks(data), block_progress: toBlockProgress(data?.block_progress), offerings: toOfferings(data?.offerings) };
  },

  /** 2. POST add_canvas_item. Resolves with the new note (row_id may be missing if the backend doesn't echo it). */
  async addCanvasItem(payload: { venture: string; block_name: string; item_text: string; is_assumption?: number; offering_tags?: string[] }): Promise<CanvasNote | null> {
    const data = unwrap<RawNote | null>(await apiService.post(`${BASE}.add_canvas_item`, payload));
    return data && (data.row_id || data.name) ? toNote({ block_name: payload.block_name, ...data }) : null;
  },

  /** 3. PUT update_canvas_item — edit text, the assumption flag and/or the offering tags ([] untags). */
  async updateCanvasItem(payload: { venture: string; row_id: string; item_text?: string; is_assumption?: number; offering_tags?: string[] }): Promise<void> {
    unwrap(await apiService.put(`${BASE}.update_canvas_item`, payload));
  },

  /** 4. DELETE delete_canvas_item. */
  async deleteCanvasItem(ventureId: string, rowId: string): Promise<void> {
    unwrap(await apiService.delete(`${BASE}.delete_canvas_item`, { params: { venture: ventureId, row_id: rowId } }));
  },

  /** 5. POST save_canvas_version — snapshot the current canvas. */
  async saveCanvasVersion(ventureId: string, versionNote?: string): Promise<void> {
    unwrap(await apiService.post(`${BASE}.save_canvas_version`, { venture: ventureId, version_note: versionNote || undefined }));
  },

  /** 6. GET get_canvas_versions — newest first. */
  async getCanvasVersions(ventureId: string): Promise<CanvasVersionSummary[]> {
    const data = unwrap<{ versions?: CanvasVersionSummary[] } | CanvasVersionSummary[] | null>(
      await apiService.get(`${BASE}.get_canvas_versions`, { params: { venture: ventureId } }),
    );
    const rows = Array.isArray(data) ? data : data?.versions ?? [];
    return [...rows].sort((a, b) => b.version_number - a.version_number);
  },

  /** 7. GET get_canvas_version — one historical snapshot (read-only). */
  async getCanvasVersion(canvasName: string): Promise<CanvasVersionData> {
    const data = unwrap<(CanvasVersionData & { canvas_items?: RawNote[] }) | null>(await apiService.get(`${BASE}.get_canvas_version`, { params: { name: canvasName } }));
    return { ...(data ?? {}), name: data?.name ?? canvasName, blocks: toBlocks(data), offerings: toOfferings(data?.offerings) };
  },

  /** 8. POST restore_canvas_version — make an old snapshot the active canvas. */
  async restoreCanvasVersion(canvasName: string, versionNote?: string): Promise<void> {
    unwrap(await apiService.post(`${BASE}.restore_canvas_version`, { name: canvasName, version_note: versionNote || undefined }));
  },

  /**
   * 9. POST add_offering_to_canvas — merge an offering's discovery items into the active
   * canvas. Items already there (same block and text, any case) just gain the offering's tag.
   */
  async addOffering(
    ventureId: string,
    offering: string,
    items: { block_name: string; item_text: string; is_assumption: number; source_type: "Story_Builder" }[],
  ): Promise<AddOfferingResult> {
    const data = await request<Partial<AddOfferingResult> | null>(apiService.post(`${BASE}.add_offering_to_canvas`, { venture: ventureId, offering, canvas_items: items }));
    return { added_count: n(data?.added_count), merged_count: n(data?.merged_count) };
  },
};
