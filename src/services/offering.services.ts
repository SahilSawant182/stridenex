import { apiService } from "./api.services";
import { request } from "./frappe";

const BASE = "method/stridenex_app.entrepreneurship.doctype.venture_offering.venture_offering";

/** A product / service / value proposition the venture sells: one layer of its canvas. */
export interface VentureOffering {
  name: string; // "VOFF-#####"
  venture: string;
  offering_name: string;
  tagline: string;
  color_hex: string;
  sequence: number;
}

export interface OfferingInput {
  offering_name: string;
  tagline?: string;
  /** Omit to let the backend pick the next palette colour. */
  color_hex?: string;
}

export interface DeleteOfferingResult {
  removed_items: number;
  untagged_items: number;
}

const DEFAULT_COLOR = "#64748b";

/** Only plain #rrggbb reaches inline styles. */
export const safeColor = (hex: string | null | undefined) => (/^#[0-9a-f]{6}$/i.test(hex ?? "") ? (hex as string) : DEFAULT_COLOR);

const toOffering = (o: Partial<VentureOffering>): VentureOffering => ({
  name: o.name ?? "",
  venture: o.venture ?? "",
  offering_name: o.offering_name || o.name || "Offering",
  tagline: o.tagline ?? "",
  color_hex: safeColor(o.color_hex),
  sequence: Number(o.sequence) || 0,
});

/** Normalise a backend offerings list (missing on older backends), in sequence order. */
export const toOfferings = (rows: unknown): VentureOffering[] =>
  (Array.isArray(rows) ? (rows as Partial<VentureOffering>[]) : [])
    .filter((o) => !!o?.name)
    .map(toOffering)
    .sort((a, b) => a.sequence - b.sequence);

export const offeringService = {
  async list(ventureId: string): Promise<VentureOffering[]> {
    return toOfferings(await request<unknown>(apiService.get(`${BASE}.get_venture_offerings`, { params: { venture: ventureId } })));
  },

  async create(ventureId: string, input: OfferingInput): Promise<VentureOffering> {
    const data = await request<Partial<VentureOffering> | null>(apiService.post(`${BASE}.create_venture_offering`, { venture: ventureId, ...input }));
    if (!data?.name) throw new Error("It was created, but the server did not return its id. Refresh to see it.");
    return toOffering({ ...input, venture: ventureId, ...data });
  },

  async update(name: string, input: OfferingInput): Promise<void> {
    await request(apiService.put(`${BASE}.update_venture_offering`, { name, ...input }));
  },

  async remove(name: string): Promise<DeleteOfferingResult> {
    const data = await request<Partial<DeleteOfferingResult> | null>(apiService.delete(`${BASE}.delete_venture_offering`, { params: { name } }));
    return { removed_items: Number(data?.removed_items) || 0, untagged_items: Number(data?.untagged_items) || 0 };
  },
};
