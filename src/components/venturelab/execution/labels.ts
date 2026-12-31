import type { VentureMilestone } from "@/services/execution.services";

/** "BM-01 — Initial Customer Segments Identified" → "Initial Customer Segments Identified" when the code is shown beside it. */
export const milestoneTitle = (m: VentureMilestone) => (m.milestone_code ? m.title.replace(new RegExp(`^\\s*${m.milestone_code}\\s*[—–:-]\\s*`), "") || m.title : m.title);
/** Short label used on task cards and rows: "BM-01 · Title" for blueprint milestones, "M3 · Title" otherwise. */
export const milestoneLabel = (m: VentureMilestone) => (m.milestone_code ? `${m.milestone_code} · ${milestoneTitle(m)}` : `M${m.sequence} · ${m.title}`);
