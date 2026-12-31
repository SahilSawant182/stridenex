import { apiService } from "./api.services";
import { request, requestMessage } from "./frappe";
import { toBlockProgress, toBlocks, type BMCBlockProgress, type CanvasNoteBlocks } from "./canvas.services";
import { toOfferings, type VentureOffering } from "./offering.services";
import {
  toDeliverable,
  toGate,
  toLeverSummary,
  toMilestone,
  toTask,
  type BusinessGate,
  type Deliverable,
  type LeverSummary,
  type VentureMilestone,
  type VentureTask,
} from "./execution.services";

/*
 * Venture Gate reviews by mentors: opt-in and pricing, slot booking and payment, the
 * mentor's review dashboard, and comment threads on gates, milestones, deliverables,
 * tasks and canvas notes.
 *
 * Students (Editor+) book a mentor's 1-on-1 slot for a gate; the booked mentor then reads
 * the whole venture through one endpoint and can only decide and comment.
 */

const REVIEW = "method/stridenex_app.entrepreneurship.venture_mentor_review";
const COMMENT = "method/stridenex_app.entrepreneurship.doctype.venture_review_comment.venture_review_comment";
const GATE = "method/stridenex_app.entrepreneurship.doctype.venture_gate.venture_gate";
const DELIVERABLE = "method/stridenex_app.entrepreneurship.doctype.venture_deliverable.venture_deliverable";

type Row = Record<string, unknown>;

const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const text = (v: unknown) => str(v) ?? "";
const rows = (v: unknown): Row[] => (Array.isArray(v) ? v.filter((x): x is Row => !!x && typeof x === "object") : []);
/** Drop empty query params so the backend sees only the filters in use. */
const clean = (params: Record<string, unknown>) => Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));

/** Frappe times arrive as "9:00:00"; the booking endpoint wants "HH:MM:SS". */
const toTime = (v: unknown) => {
  const m = /^(\d{1,2}):(\d{2})(?::(\d{2}))?/.exec(text(v));
  return m ? `${m[1].padStart(2, "0")}:${m[2]}:${m[3] ?? "00"}` : "";
};

/**
 * The video room as a path on our own origin ("/meet/<room>"), which next.config.js proxies.
 * Any host in front of it is dropped so the backend's address never reaches a link; anything
 * that isn't exactly a room is refused.
 */
export function toSafeMeetPath(raw: unknown): string | null {
  const s = str(raw)?.trim();
  if (!s || (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:/i.test(s))) return null;
  const at = s.indexOf("/meet/");
  if (at < 0) return null;
  const path = `/meet/${s.slice(at + "/meet/".length).replace(/^\/+/, "")}`;
  return /^\/meet\/[a-z0-9-]+$/i.test(path) ? path : null;
}

/* ---------------- Mentors & slots ---------------- */

export interface MentorReviewSettings {
  mentor: string;
  available_for_venture_review: 0 | 1;
  venture_review_fee: number;
}

export interface ReviewMentor {
  name: string;
  full_name: string;
  type: string | null;
  domain: string | null;
  profile_description: string | null;
  venture_review_fee: number;
  /** "Pune, Maharashtra" */
  location: string;
}

export interface ReviewMentorPage {
  mentors: ReviewMentor[];
  total: number;
  page: number;
  page_size: number;
  categories: string[];
  domains: string[];
}

export interface ReviewSlot {
  from_time: string;
  to_time: string;
  available: boolean;
}
/** Slots per "YYYY-MM-DD". */
export type SlotCalendar = Record<string, ReviewSlot[]>;

const toSettings = (d: Partial<MentorReviewSettings> | null): MentorReviewSettings => ({
  mentor: d?.mentor ?? "",
  available_for_venture_review: num(d?.available_for_venture_review) ? 1 : 0,
  venture_review_fee: Math.max(0, num(d?.venture_review_fee)),
});

const toMentor = (m: Row): ReviewMentor => ({
  name: text(m.name),
  full_name: str(m.full_name) ?? ([str(m.first_name), str(m.last_name)].filter(Boolean).join(" ") || text(m.name)),
  type: str(m.type),
  domain: str(m.domain),
  profile_description: str(m.profile_description)?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() || null,
  venture_review_fee: Math.max(0, num(m.venture_review_fee)),
  location: [str(m.district), str(m.state)].filter(Boolean).join(", ") || text(m.country),
});

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** Find the { "YYYY-MM-DD": [...] } map, whether it is the payload itself or sits under a key of it. */
function findCalendar(v: unknown, depth = 0): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v) || depth > 2) return null;
  const obj = v as Record<string, unknown>;
  if (Object.keys(obj).some((k) => DATE_KEY.test(k))) return obj;
  for (const child of Object.values(obj)) {
    const found = findCalendar(child, depth + 1);
    if (found) return found;
  }
  return null;
}

/** Normalise the slot calendar; days without any slot are dropped. */
export function toSlotCalendar(raw: unknown): SlotCalendar {
  const out: SlotCalendar = {};
  for (const [date, list] of Object.entries(findCalendar(raw) ?? {})) {
    if (!DATE_KEY.test(date)) continue;
    const slots = rows(list)
      .map((s) => ({ from_time: toTime(s.from_time), to_time: toTime(s.to_time), available: text(s.status).toLowerCase() === "available" }))
      .filter((s) => s.from_time && s.to_time)
      .sort((a, b) => a.from_time.localeCompare(b.from_time));
    if (slots.length) out[date] = slots;
  }
  return out;
}

/* ---------------- Bookings ---------------- */

export const REVIEW_DECISIONS = ["In Review", "Rework Requested", "Approved", "Hold", "Not Approved"] as const;
export type ReviewDecision = (typeof REVIEW_DECISIONS)[number];

/** A Venture Gate Review booking as history, past reviews, lists and the dashboard describe it. */
export interface ReviewBooking {
  name: string;
  venture: string;
  offering: string | null;
  gate: string;
  /** The only gate this booking may decide on (the mentor dashboard also returns the others). */
  booked_gate?: string | null;
  gate_title: string;
  gate_code: string | null;
  mentor: string;
  mentor_name: string;
  session_date: string | null;
  from_time: string;
  to_time: string;
  /** Slot status (Pending, Scheduled, Completed, Cancelled…). */
  status: string | null;
  fee_amount: number;
  payment_status: string | null;
  review_decision: string | null;
  mentor_notes: string | null;
  reviewed_on: string | null;
  student_note: string | null;
  /** "/meet/<room>" once the booking is paid; see activeMeetLink for whether it can be joined. */
  meeting_link: string | null;
  /** Checkout details of an unpaid booking (history only), so it can be paid later. */
  razorpay_key: string | null;
  razorpay_order_id: string | null;
}

const toCheckout = (d: Row | null) => ({
  razorpay_key: str(d?.api_key ?? d?.razorpay_key ?? d?.razorpay_key_id),
  razorpay_order_id: str(d?.order_id ?? d?.razorpay_order_id),
});

/** The same booking is spelled with or without a `venture_` prefix, depending on the endpoint. */
export const toBooking = (b: Row): ReviewBooking => ({
  name: text(b.name ?? b.booking),
  venture: text(b.venture),
  offering: str(b.offering ?? b.venture_offering),
  gate: str(b.gate) ?? str(b.venture_gate) ?? text(b.booked_gate),
  booked_gate: str(b.booked_gate) ?? str(b.gate) ?? str(b.venture_gate),
  gate_title: str(b.gate_title) ?? str(b.gate_code) ?? "Business Gate",
  gate_code: str(b.gate_code),
  mentor: text(b.mentor),
  mentor_name: str(b.mentor_name) ?? str(b.mentor) ?? "Mentor",
  session_date: str(b.session_date),
  from_time: toTime(b.from_time),
  to_time: toTime(b.to_time),
  status: str(b.status),
  fee_amount: num(b.fee_amount),
  payment_status: str(b.payment_status),
  review_decision: str(b.review_decision ?? b.venture_review_decision),
  mentor_notes: str(b.mentor_notes ?? b.venture_review_notes),
  reviewed_on: str(b.reviewed_on ?? b.venture_reviewed_on),
  student_note: str(b.student_note),
  meeting_link: toSafeMeetPath(b.meeting_link),
  ...toCheckout(b),
});

export interface BookedSlot {
  booking: string;
  fee_amount: number;
  requires_payment: boolean;
  /** Set once the booking is paid. */
  meeting_link: string | null;
  /** Checkout details; both null where the backend has no Razorpay keys. */
  razorpay_key: string | null;
  razorpay_order_id: string | null;
}

/** A row of the mentor's "Venture Reviews" list. */
export interface MentorVentureReview extends ReviewBooking {
  venture_name: string;
  venture_tagline: string | null;
  venture_stage: string | null;
  industry_sector: string | null;
  overall_progress: number;
  student_name: string;
  student_email: string | null;
  offering_name: string | null;
  gate_status: string | null;
}

const toMentorReview = (r: Row): MentorVentureReview => ({
  ...toBooking(r),
  venture_name: str(r.venture_name) ?? text(r.venture),
  venture_tagline: str(r.venture_tagline),
  venture_stage: str(r.venture_stage),
  industry_sector: str(r.industry_sector),
  overall_progress: num(r.overall_progress),
  student_name: str(r.student_name) ?? str(r.student_email) ?? "Student",
  student_email: str(r.student_email),
  offering_name: str(r.offering_name),
  gate_status: str(r.gate_status),
});

/* ---------------- Live meetings ---------------- */

/** A paid call of the signed-in student or mentor that is on now or about to start. */
export interface LiveMeetingItem {
  booking: string;
  role: "student" | "mentor";
  is_venture_review: number;
  /** "1:1 Mentorship", "Group Session", "Workshop"…; null when the backend leaves it out. */
  offering_type: string | null;
  title: string;
  venture: string | null;
  venture_name: string | null;
  venture_gate: string | null;
  gate_title: string | null;
  counterpart_name: string;
  session_date: string;
  from_time: string;
  to_time: string;
  live_status: "live" | "starting_soon";
  /** 0 once live. */
  starts_in_minutes: number;
  /** Always "/meet/<room>". */
  meeting_link: string;
  /** A page of this app, or null. */
  dashboard_url: string | null;
}

/** The backend links to "/mentor?tab=<tab>&booking=<id>"; that page is /mentor/dashboard/<tab>?booking=<id> here. */
function toDashboardPath(raw: unknown): string | null {
  const m = /^\/(mentor|student)\/?\?(.+)$/.exec(text(raw));
  const params = new URLSearchParams(m?.[2]);
  const tab = params.get("tab");
  if (!m || !tab || !/^[a-z0-9-]+$/i.test(tab)) return null;
  const booking = params.get("booking");
  return `/${m[1]}/dashboard/${tab}${booking ? `?booking=${encodeURIComponent(booking)}` : ""}`;
}

/** Null when there is no booking or no safe room to join. */
export function toLiveMeeting(m: Row): LiveMeetingItem | null {
  const booking = str(m.booking);
  const meeting_link = toSafeMeetPath(m.meeting_link);
  if (!booking || !meeting_link) return null;
  return {
    booking,
    role: m.role === "mentor" ? "mentor" : "student",
    is_venture_review: num(m.is_venture_review) ? 1 : 0,
    offering_type: str(m.offering_type),
    title: str(m.title) ?? str(m.gate_title) ?? "Mentor session",
    venture: str(m.venture),
    venture_name: str(m.venture_name),
    venture_gate: str(m.venture_gate),
    gate_title: str(m.gate_title),
    counterpart_name: text(m.counterpart_name),
    session_date: text(m.session_date),
    from_time: toTime(m.from_time),
    to_time: toTime(m.to_time),
    live_status: m.live_status === "live" ? "live" : "starting_soon",
    starts_in_minutes: Math.max(0, Math.round(num(m.starts_in_minutes))),
    meeting_link,
    dashboard_url: toDashboardPath(m.dashboard_url),
  };
}

/* ---------------- Comments ---------------- */

export type CommentEntity = "Gate" | "Milestone" | "Deliverable" | "Task" | "BMC Item";

export interface ReviewComment {
  name: string;
  entity_type: string;
  entity_id: string;
  parent_comment: string | null;
  booking: string | null;
  comment_text: string;
  author_name: string;
  author_role: "Mentor" | "Student";
  is_resolved: boolean;
  creation: string | null;
}

export interface CommentThread extends ReviewComment {
  replies: CommentThread[];
}

const toComment = (c: Row, parent: string | null): ReviewComment => ({
  name: text(c.name),
  entity_type: text(c.entity_type),
  entity_id: text(c.entity_id),
  parent_comment: str(c.parent_comment) ?? parent,
  booking: str(c.booking),
  comment_text: text(c.comment_text),
  author_name: str(c.author_name) ?? str(c.author_full_name) ?? str(c.author) ?? str(c.owner) ?? "Someone",
  author_role: /mentor/i.test(text(c.author_role ?? c.role)) ? "Mentor" : "Student",
  is_resolved: !!num(c.is_resolved),
  creation: str(c.creation ?? c.created_on ?? c.timestamp),
});

/** Comments come as a flat list and as nested threads; merge both into one flat list without repeats. */
export function toComments(data: unknown): ReviewComment[] {
  const seen = new Map<string, ReviewComment>();
  const visit = (list: unknown, parent: string | null) => {
    for (const row of rows(list)) {
      const c = toComment(row, parent);
      if (c.name && (!seen.has(c.name) || (c.parent_comment && !seen.get(c.name)!.parent_comment))) seen.set(c.name, c);
      visit(row.replies, c.name || parent);
    }
  };
  if (Array.isArray(data)) visit(data, null);
  else if (data && typeof data === "object") {
    visit((data as Row).comments, null);
    visit((data as Row).threads, null);
  }
  return [...seen.values()].sort((a, b) => (a.creation ?? "").localeCompare(b.creation ?? ""));
}

/** Nest replies under their parents. A reply whose parent isn't in the list becomes a thread of its own. */
export function buildThreads(list: ReviewComment[]): CommentThread[] {
  const nodes = new Map(list.map((c) => [c.name, { ...c, replies: [] as CommentThread[] }]));
  const roots: CommentThread[] = [];
  for (const node of nodes.values()) {
    const parent = node.parent_comment && node.parent_comment !== node.name ? nodes.get(node.parent_comment) : undefined;
    (parent ? parent.replies : roots).push(node);
  }
  return roots;
}

/* ---------------- Mentor review dashboard ---------------- */

/** A deliverable with the step it was handed in for. */
export interface ReviewDeliverable extends Deliverable {
  gate: string | null;
  milestone: string | null;
  task: string | null;
  source: string;
}

export interface MentorReviewDashboard {
  booking: ReviewBooking;
  venture: {
    name: string;
    venture_name: string;
    tagline: string | null;
    stage: string | null;
    industry_sector: string | null;
    overall_progress: number;
    student_name: string;
    student_email: string | null;
  };
  offerings: VentureOffering[];
  bmc: {
    blocks: CanvasNoteBlocks;
    total_items_count: number;
    assumptions_count: number;
    block_progress: Record<string, BMCBlockProgress>;
  };
  gates: BusinessGate[];
  current_gate: BusinessGate | null;
  /** Milestones, tasks and deliverables of every gate; `gate` says which one. */
  milestones: VentureMilestone[];
  tasks: VentureTask[];
  lever_summary: LeverSummary;
  deliverables: ReviewDeliverable[];
  past_gate_reviews: ReviewBooking[];
  comments: ReviewComment[];
}

type Owner = Pick<ReviewDeliverable, "gate" | "milestone" | "task">;

/**
 * Every deliverable of every gate once, with the gate / milestone / task it belongs to. The
 * flat list is the main source; ones that only appear on a gate, milestone or task are added.
 * IDs the backend leaves out are filled in from where the deliverable was found.
 */
function collectDeliverables(flat: Row[], gates: BusinessGate[], milestones: VentureMilestone[], tasks: VentureTask[]): ReviewDeliverable[] {
  const milestoneById = new Map(milestones.map((m) => [m.name, m]));
  const taskById = new Map(tasks.map((t) => [t.name, t]));
  const owners = new Map<string, Owner>();
  const nested = new Map<string, Deliverable>();
  const add = (list: Deliverable[] | undefined, owner: Owner) => {
    for (const d of list ?? []) {
      if (nested.has(d.name)) continue;
      nested.set(d.name, d);
      owners.set(d.name, owner);
    }
  };
  // Most specific first: a gate may repeat the deliverables of its milestones and tasks.
  for (const t of tasks) add(t.deliverables, { gate: t.gate ?? null, milestone: t.milestone, task: t.name });
  for (const m of milestones) add(m.deliverables, { gate: m.gate ?? null, milestone: m.name, task: null });
  for (const g of gates) add(g.deliverables, { gate: g.name, milestone: null, task: null });

  const place = (d: Deliverable, r: Row = {}): ReviewDeliverable => {
    const owner = owners.get(d.name);
    const task = str(r.task) ?? owner?.task ?? null;
    const t = task ? taskById.get(task) : undefined;
    const milestone = str(r.milestone) ?? owner?.milestone ?? t?.milestone ?? null;
    const m = milestone ? milestoneById.get(milestone) : undefined;
    return {
      ...d,
      task,
      milestone,
      gate: str(r.gate) ?? owner?.gate ?? t?.gate ?? m?.gate ?? null,
      source: t ? `Task · ${t.title}` : m ? `Milestone · ${m.milestone_code ? `${m.milestone_code} ` : ""}${m.title}` : (str(r.entity_type) ?? "Gate"),
    };
  };
  const out = new Map<string, ReviewDeliverable>();
  for (const r of flat) if (str(r.name)) out.set(text(r.name), place(toDeliverable(r as Partial<Deliverable>), r));
  for (const d of nested.values()) if (!out.has(d.name)) out.set(d.name, place(d));
  return [...out.values()];
}

export function toDashboard(raw: unknown): MentorReviewDashboard {
  const d = (raw ?? {}) as Row;
  const v = (d.venture ?? {}) as Row;
  const bmc = (d.bmc ?? {}) as Row;
  const gates = rows(d.gates).map((g) => toGate(g as Partial<BusinessGate>)).sort((a, b) => a.sequence - b.sequence);
  const gate = d.current_gate && typeof d.current_gate === "object" ? toGate(d.current_gate as Partial<BusinessGate>) : null;
  const milestones = rows(d.milestones).map((m) => toMilestone(m as Partial<VentureMilestone>)).sort((a, b) => a.sequence - b.sequence);
  const milestoneGate = new Map(milestones.map((m) => [m.name, m.gate ?? null]));
  const tasks = rows(d.tasks)
    .map((t) => toTask(t as Partial<VentureTask>))
    .map((t) => ({ ...t, gate: t.gate ?? milestoneGate.get(t.milestone ?? "") ?? null }));
  return {
    booking: toBooking((d.booking ?? {}) as Row),
    venture: {
      name: text(v.name),
      venture_name: str(v.venture_name) ?? text(v.name),
      tagline: str(v.tagline),
      stage: str(v.stage),
      industry_sector: str(v.industry_sector),
      overall_progress: Math.max(0, Math.min(100, num(v.overall_progress))),
      student_name: str(v.student_name) ?? str(v.student_email) ?? "Student",
      student_email: str(v.student_email),
    },
    offerings: toOfferings(d.offerings),
    bmc: {
      blocks: toBlocks(bmc),
      total_items_count: num(bmc.total_items_count),
      assumptions_count: num(bmc.assumptions_count),
      block_progress: toBlockProgress(bmc.block_progress) ?? {},
    },
    gates,
    current_gate: gate,
    milestones,
    tasks,
    lever_summary: toLeverSummary(d.lever_summary) ?? {},
    deliverables: collectDeliverables(rows(d.deliverables), gate ? [gate, ...gates] : gates, milestones, tasks),
    past_gate_reviews: rows(d.past_gate_reviews).map(toBooking),
    comments: toComments(d.comments),
  };
}

export type GateDecision = "Pass" | "Rework Required" | "Hold" | "Not Approved";

export const ventureReviewService = {
  /* ---- Mentor opt-in ---- */

  async getSettings(): Promise<MentorReviewSettings> {
    return toSettings(await request<Partial<MentorReviewSettings> | null>(apiService.get(`${REVIEW}.get_mentor_review_settings`)));
  },

  async updateSettings(payload: Pick<MentorReviewSettings, "available_for_venture_review" | "venture_review_fee">): Promise<void> {
    await request(apiService.post(`${REVIEW}.update_mentor_review_settings`, payload));
  },

  /* ---- Student: find a mentor, book a slot, pay ---- */

  async getMentors(filters: { search?: string; category?: string; domain?: string; page?: number; page_size?: number }): Promise<ReviewMentorPage> {
    const data = await request<Row | null>(apiService.get(`${REVIEW}.get_available_review_mentors`, { params: clean({ page: 1, page_size: 20, ...filters }) }));
    const mentors = rows(data?.mentors).map(toMentor).filter((m) => m.name);
    const names = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => !!str(x)) : []);
    return {
      mentors,
      total: num(data?.total ?? mentors.length),
      page: num(data?.page) || 1,
      page_size: num(data?.page_size) || 20,
      categories: names(data?.categories),
      domains: names(data?.domains),
    };
  },

  async getSlots(mentor: string, range: { from_date?: string; to_date?: string } = {}): Promise<SlotCalendar> {
    const msg = await requestMessage<unknown>(apiService.get(`${REVIEW}.get_mentor_review_slots`, { params: clean({ mentor, ...range }) }));
    return toSlotCalendar(msg.data ?? msg);
  },

  async bookSlot(payload: { gate: string; mentor: string; session_date: string; from_time: string; to_time: string; student_note?: string }): Promise<BookedSlot> {
    const data = await request<Row | null>(apiService.post(`${REVIEW}.book_venture_gate_review_slot`, clean(payload)));
    const booking = str(data?.booking);
    if (!booking) throw new Error("The slot was not reserved. Please try again.");
    const fee = num(data?.fee_amount);
    return {
      booking,
      fee_amount: fee,
      requires_payment: fee > 0 && data?.requires_payment !== false && data?.requires_payment !== 0,
      meeting_link: toSafeMeetPath(data?.meeting_link),
      ...toCheckout(data),
    };
  },

  async confirmPayment(payload: { booking: string; razorpay_payment_id?: string; razorpay_order_id?: string; razorpay_signature?: string; payment_reference?: string }): Promise<Pick<BookedSlot, "meeting_link">> {
    const data = await request<Row | null>(apiService.post(`${REVIEW}.confirm_venture_review_payment`, clean(payload)));
    return { meeting_link: toSafeMeetPath(data?.meeting_link) };
  },

  /** Calls on now or starting within 15 minutes, live ones first. Never throws: the banner is an extra. */
  async getLiveMeetings(): Promise<LiveMeetingItem[]> {
    try {
      const data = await request<unknown>(apiService.get(`${REVIEW}.get_live_meetings`, { timeout: 20000 }));
      return rows(data).map(toLiveMeeting).filter((m): m is LiveMeetingItem => !!m);
    } catch {
      return [];
    }
  },

  /**
   * Sign this browser in to the Meet app, so /meet knows the student or mentor. It must go
   * through our own origin (not BASE_URL): that is where the session cookie has to end up.
   */
  async createMeetSession(): Promise<{ user: string }> {
    const data = await request<Row | null>(
      apiService.post("/api/method/stridenex_app.entrepreneurship.venture_mentor_review.create_meet_browser_session", {}, { baseURL: window.location.origin, timeout: 20000 }),
    );
    const user = str(data?.user);
    if (!user || user === "Guest") throw new Error("Couldn’t sign you in to the meeting. Please log in again.");
    return { user };
  },

  /** Every gate review booking and decision of a venture, across mentors; newest slot first. */
  async getHistory(venture: string, gate?: string): Promise<ReviewBooking[]> {
    const data = await request<unknown>(apiService.get(`${REVIEW}.get_venture_review_history`, { params: clean({ venture, gate }) }));
    const d = data as Row | null;
    return rows(Array.isArray(data) ? data : (d?.history ?? d?.reviews ?? d?.bookings))
      .map(toBooking)
      .sort((a, b) => `${b.session_date ?? ""}${b.from_time}`.localeCompare(`${a.session_date ?? ""}${a.from_time}`));
  },

  /* ---- Mentor: list, dashboard, decisions ---- */

  async getMentorReviews(filters: { search?: string; status?: string } = {}): Promise<MentorVentureReview[]> {
    const data = await request<unknown>(apiService.get(`${REVIEW}.get_mentor_venture_reviews`, { params: clean(filters) }));
    return rows(Array.isArray(data) ? data : (data as Row | null)?.reviews).map(toMentorReview).filter((r) => r.name);
  },

  async getDashboard(booking: string): Promise<MentorReviewDashboard> {
    const data = await request<unknown>(apiService.get(`${REVIEW}.get_mentor_venture_review_dashboard`, { params: { booking } }));
    if (!data) throw new Error("This review could not be found.");
    return toDashboard(data);
  },

  async reviewGate(gate: string, decision: GateDecision, notes?: string): Promise<void> {
    await request(apiService.post(`${GATE}.review_gate`, clean({ gate, decision, reviewer_notes: notes?.trim() })));
  },

  async reviewDeliverable(deliverable: string, status: "Accepted" | "Rework Required" | "Under Review", comment?: string): Promise<void> {
    await request(apiService.post(`${DELIVERABLE}.review_deliverable`, clean({ deliverable_id: deliverable, status, reviewer_comment: comment?.trim() })));
  },

  /* ---- Comments ---- */

  async getComments(venture: string, filters: { entity_type?: CommentEntity; entity_id?: string; offering?: string } = {}): Promise<ReviewComment[]> {
    return toComments(await request<unknown>(apiService.get(`${COMMENT}.get_review_comments`, { params: clean({ venture, ...filters }) })));
  },

  async addComment(payload: {
    venture: string;
    entity_type: CommentEntity;
    entity_id: string;
    comment_text: string;
    parent_comment?: string;
    booking?: string;
    offering?: string;
  }): Promise<void> {
    await request(apiService.post(`${COMMENT}.add_review_comment`, clean(payload)));
  },

  async resolveComment(comment: string, resolved: boolean): Promise<void> {
    await request(apiService.post(`${COMMENT}.resolve_review_comment`, { comment_id: comment, is_resolved: resolved ? 1 : 0 }));
  },
};
