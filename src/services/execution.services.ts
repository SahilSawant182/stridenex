import { apiService, BASE_DOMAIN } from "./api.services";
import { request, requestMessage } from "./frappe";

/*
 * Execution Hub — solution types (archetypes), the auto-selected roadmap,
 * venture milestones and tasks.
 *
 * Behaviour checked against the live backend:
 *  - Errors come back as HTTP 200 with message.status = "error"; the useful reason
 *    ("A roadmap template has already been applied…")
 *    is inside `_server_messages`; request() (./frappe) reads it from there.
 *  - update_milestone / delete_milestone only accept POST (PUT returns 403).
 *  - create_milestone used to fail with a max(sequence) SQL error unless `sequence`
 *    was sent; that is fixed, but we still send the next number explicitly.
 *  - Marking a milestone Completed does not change completion_percent on its own.
 *  - update_task / update_checklist_item only accept PUT; delete_task / delete_checklist_item
 *    only DELETE (POST returns 403).
 *  - update_task ignores null: send "" to clear due_date / start_date / end_date / description / assigned_to.
 *  - start_date / end_date are optional; end before start is rejected
 *    ("End date cannot be earlier than start date").
 *  - update_task ignores `milestone` (a task can't be moved to another milestone).
 *  - delete_task refuses template tasks (is_custom = 0).
 *  - apply_roadmap_template takes { venture, offering? } and applies the StrideNEX 24-Week
 *    Execution Blueprint v2.1 (9 Business Gates G1–G8 + FR, 28 Canvas Milestones, 194 tasks)
 *    once per venture / offering. Without `offering` the reads return every offering mixed.
 *  - create_milestone takes optional `offering` and `gate`, so custom milestones can sit
 *    inside an offering's roadmap and a Business Gate.
 *  - A gate can be submitted only once its milestones and gate tasks are done and its
 *    mandatory deliverables are submitted (status "Eligible for Review").
 *  - submit_deliverable doesn't validate links, so the UI checks http(s) URLs itself.
 *  - Completion guards (all rejected with a readable message):
 *      a task can't be Done while a subtask or a prerequisite task isn't;
 *      a milestone can't be Completed while any of its tasks isn't Done.
 *    Reopening a Done task reverts its Done dependents (update_task returns
 *    `reverted_dependents`); adding / unticking a subtask on a Done task reverts it.
 */

const ARCHETYPE = "method/stridenex_app.entrepreneurship.doctype.venture_archetype.venture_archetype";
const TEMPLATE = "method/stridenex_app.entrepreneurship.doctype.venture_roadmap_template.venture_roadmap_template";
const MILESTONE = "method/stridenex_app.entrepreneurship.doctype.venture_milestone.venture_milestone";
const TASK = "method/stridenex_app.entrepreneurship.doctype.venture_task.venture_task";
const GATE = "method/stridenex_app.entrepreneurship.doctype.venture_gate.venture_gate";
const DELIVERABLE = "method/stridenex_app.entrepreneurship.doctype.venture_deliverable.venture_deliverable";
const LMS = "method/stridenex_app.entrepreneurship.doctype.venture_lms_mapping.venture_lms_mapping";

/** The 6 business levers every blueprint task is tagged with. */
export const BUSINESS_LEVER_NAMES = [
  "Leadership & Strategy",
  "Operations & Product Delivery",
  "Sales & Revenue",
  "Marketing & Customer Growth",
  "HR & Talent",
  "Finance & Compliance",
] as const;
export type BusinessLever = (typeof BUSINESS_LEVER_NAMES)[number];
export interface LeverStat {
  total: number;
  done: number;
  left: number;
  percent: number;
}
export type LeverSummary = Record<string, LeverStat>;

export const DELIVERABLE_STATUSES = ["Pending", "Submitted", "Accepted", "Rework Required"] as const;
export type SubmissionType = "File" | "Link" | "Text" | "Any";

/** Evidence a gate, milestone or task asks for. */
export interface Deliverable {
  name: string;
  title: string;
  is_mandatory: number;
  submission_type: SubmissionType;
  file_url: string | null;
  link_url: string | null;
  text_content: string | null;
  /** Pending · Submitted · Accepted · Rework Required (others shown as they come). */
  status: string;
  version_number: number;
  submitted_on: string | null;
  reviewer_comment: string | null;
  /** Set when the evidence was copied from another offering's milestone. */
  reused_from_deliverable?: string | null;
}

export type LmsResourceType = "Full Course" | "Chapter" | "Lesson" | "Video" | "External Link";
/** An LMS course / chapter / lesson / video (or external link) recommended for a gate, milestone or task. */
export interface LmsResource {
  name: string;
  entity_type?: "Template" | "Gate" | "Milestone" | "Task";
  entity_ref?: string;
  resource_type: LmsResourceType;
  title: string;
  lms_course?: string | null;
  course_title?: string | null;
  /** Cover image, already resolved to an absolute URL (null = draw a placeholder). */
  image?: string | null;
  short_introduction?: string | null;
  lessons_count?: number;
  course_chapter?: string | null;
  course_lesson?: string | null;
  external_url?: string | null;
  /** Safe to put in an href: /lms/… paths stay relative (served by the LMS app), spaces are encoded. */
  url: string | null;
  topic_label: string | null;
  priority: "Recommended" | "Mandatory" | "Reference";
  sequence?: number;
}

export const GATE_STATUSES = ["Locked", "In Progress", "Eligible for Review", "Under Review", "Rework Required", "Approved", "Hold", "Not Approved"] as const;
export type GateStatus = (typeof GATE_STATUSES)[number];

/** One of the 9 Business Gates (G1–G8 + FR). Named so it doesn't clash with a task's prerequisite "gate". */
export interface BusinessGate {
  name: string;
  venture: string;
  offering: string | null;
  gate_code: string;
  title: string;
  sequence: number;
  target_week: string | null;
  execution_window: string | null;
  objective: string | null;
  acceptance_criteria: string[];
  expected_deliverables: string[];
  status: GateStatus;
  completion_percent: number;
  approval_mode: "Mentor" | "Self";
  unlocked_on: string | null;
  submitted_on: string | null;
  reviewed_on: string | null;
  decision: string | null;
  reviewer_notes: string | null;
  milestones_total: number;
  milestones_completed: number;
  gate_tasks_total: number;
  gate_tasks_done: number;
  deliverables: Deliverable[];
  recommended_resources: LmsResource[];
}

/** A completed milestone of another offering that can stand in for this one. */
export interface ReusableMilestone {
  name: string;
  title: string;
  milestone_code: string | null;
  offering: string | null;
  offering_name: string | null;
  completion_percent: number;
  modified: string | null;
}

/** A solution type. The backend picks the roadmap template from it plus the venture's industry sector. */
export interface VentureArchetype {
  /** e.g. "Hardware_MedTech" — send this as `archetype`. */
  name: string;
  archetype_code: string;
  /** e.g. "Medical Device & Clinical Hardware". */
  title: string;
  description: string | null;
  sort_order: number;
}

export const MILESTONE_STATUSES = ["Pending", "In Progress", "Completed", "Blocked"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export interface VentureMilestone {
  name: string;
  venture: string;
  sequence: number;
  title: string;
  target_date: string | null;
  status: MilestoneStatus;
  completion_percent: number;
  is_custom: number;
  creation?: string;
  /** BMC block names (backend spelling, e.g. "Key Partnerships") this milestone moves forward. */
  linked_bmc_blocks?: string[];
  total_tasks?: number;
  done_tasks?: number;
  /** Blueprint v2.1 fields (absent on older roadmaps). */
  gate?: string | null;
  offering?: string | null;
  milestone_code?: string | null;
  is_reused?: number;
  reused_from_milestone?: string | null;
  reuse_note?: string | null;
  deliverables?: Deliverable[];
  recommended_resources?: LmsResource[];
}

export const DEPENDENCY_TYPES = ["Finish to Start", "Start to Start"] as const;
export type DependencyType = (typeof DEPENDENCY_TYPES)[number];

/** A prerequisite of a task (may sit in another milestone). */
export interface TaskDependency {
  name?: string;
  depends_on_task: string;
  dependency_type?: DependencyType;
  depends_on_title?: string;
  depends_on_status?: string;
  depends_on_milestone?: string;
  depends_on_milestone_title?: string;
}

export interface TaskBlocker {
  name: string;
  title: string;
  status: string;
  milestone: string;
  milestone_title?: string;
}

export interface VentureTaskChecklist {
  /** Row id — send it as `checklist_id`. */
  name: string;
  checklist_item: string;
  is_completed: number;
}

/** What update_checklist_item answers. Unticking a row of a Done task reopens it and, in turn, its Done dependents. */
export interface ChecklistUpdateResult {
  task: string;
  checklist_item?: VentureTaskChecklist;
  task_reopened: boolean;
  reverted_dependents: string[];
}

/** What "Start Execution Process" (apply_roadmap_template) returns. */
export interface ApplyRoadmapResponse {
  venture: string;
  offering: string | null;
  total_gates: number;
  total_deliverables: number;
  /** The template the backend auto-selected. */
  template: string;
  /** The archetype now saved on the venture. */
  archetype: string | null;
  total_milestones: number;
  total_tasks: number;
  milestones: VentureMilestone[];
}

export const TASK_STATUSES = ["Backlog", "To Do", "In Progress", "In Review", "Done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["Low", "Medium", "High", "Urgent"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];

export interface VentureTask {
  name: string;
  venture: string;
  milestone: string | null;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** Student id of the assignee (Owner or an accepted Editor), or null. */
  assigned_to: string | null;
  /** Display name of the assignee, or null. */
  assigned_to_name: string | null;
  due_date: string | null;
  /** Optional planned window ("YYYY-MM-DD"); end can't be before start. */
  start_date: string | null;
  end_date: string | null;
  description: string | null;
  order_in_column: number;
  /** When the task was created (used to place undated tasks on the Gantt chart). */
  creation?: string;
  /** 1 = created by the student (deletable); 0 = generated from a roadmap template. */
  is_custom: number;
  checklist: VentureTaskChecklist[];
  /** Prerequisite tasks that must be Done before this one can be. */
  dependencies: TaskDependency[];
  /** Prerequisites that aren't Done yet (backend view at load time). */
  blocked_by?: TaskBlocker[];
  is_blocked?: boolean;
  incomplete_checklist_count?: number;
  /** Blueprint v2.1 fields. Gate-scope tasks have no milestone. */
  gate?: string | null;
  offering?: string | null;
  task_scope?: "Milestone" | "Gate" | null;
  activity_code?: string | null;
  expected_output?: string | null;
  business_lever?: string | null;
  review_status?: string | null;
  deliverables?: Deliverable[];
  recommended_resources?: LmsResource[];
}

/** Dependency rows as create_task / update_task take them (the list replaces the old one). */
export type DependencyInput = { depends_on_task: string; dependency_type?: DependencyType };

export interface NewTaskPayload {
  venture: string;
  milestone: string;
  title: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assigned_to?: string | null;
  due_date?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  description?: string | null;
  order_in_column?: number;
  checklist?: { checklist_item: string; is_completed?: number }[];
  dependencies?: DependencyInput[];
  business_lever?: string | null;
  expected_output?: string | null;
}

export type TaskPatch = Partial<
  Pick<VentureTask, "title" | "status" | "priority" | "assigned_to" | "due_date" | "start_date" | "end_date" | "description" | "order_in_column" | "business_lever" | "expected_output">
> & {
  dependencies?: DependencyInput[];
};

/**
 * What update_task answers: the saved task (only the fields the response carried, so a
 * response without e.g. `dependencies` doesn't wipe ours) plus the dependents the backend
 * moved back to In Progress because this task was reopened.
 */
export type TaskUpdateResult = Partial<VentureTask> & { name: string; reverted_dependents: string[] };

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : Number(v) || d);

/** Block links may arrive as names or as child rows ({ bmc_block } / { block_name }). */
function toBlockNames(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return typeof v === "string" && v.trim() ? v.split(",").map((x) => x.trim()).filter(Boolean) : undefined;
  return v
    .map((x) => (typeof x === "string" ? x : ((x as Record<string, unknown>)?.bmc_block ?? (x as Record<string, unknown>)?.block_name ?? (x as Record<string, unknown>)?.block) as string))
    .filter((x): x is string => typeof x === "string" && !!x.trim());
}

const optNum = (v: unknown) => (v === undefined || v === null || v === "" ? undefined : num(v));
const str = (v: unknown) => (typeof v === "string" && v.trim() ? v : null);
const strList = (v: unknown): string[] => {
  if (typeof v === "string") {
    try {
      return strList(JSON.parse(v));
    } catch {
      return v.split("\n").map((x) => x.trim()).filter(Boolean);
    }
  }
  return Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : String((x as Record<string, unknown>)?.criterion ?? (x as Record<string, unknown>)?.title ?? ""))).filter((x) => x.trim()) : [];
};

export const toDeliverable = (d: Partial<Deliverable>): Deliverable => ({
  name: d.name ?? "",
  title: d.title || "Deliverable",
  is_mandatory: d.is_mandatory ? 1 : 0,
  submission_type: (["File", "Link", "Text", "Any"] as const).includes(d.submission_type as SubmissionType) ? (d.submission_type as SubmissionType) : "Any",
  file_url: str(d.file_url),
  link_url: str(d.link_url),
  text_content: str(d.text_content),
  status: d.status || "Pending",
  version_number: num(d.version_number),
  submitted_on: str(d.submitted_on),
  reviewer_comment: str(d.reviewer_comment),
  reused_from_deliverable: str(d.reused_from_deliverable),
});
export const toDeliverables = (v: unknown) => (Array.isArray(v) ? v.filter((d) => d?.name).map(toDeliverable) : []);

/** Frappe file paths ("/files/cover.png") live on the backend domain. */
const FILE_HOST = BASE_DOMAIN.replace(/\/+$/, "") || "https://devstridenex.quantcloud.in";
export const resolveFileUrl = (v: unknown): string | null => {
  const s = str(v)?.trim();
  if (!s) return null;
  if (/^(https?:)?\/\//i.test(s) || s.startsWith("data:")) return s;
  return `${FILE_HOST}${s.startsWith("/") ? "" : "/"}${s}`;
};

/**
 * Lesson names can contain spaces ("/lms/courses/mern-stack/learn/lesson/95842 intro").
 * Encode once (decode first so an already-encoded URL isn't double-encoded). Only web links
 * and site-relative paths are kept, so a stray "javascript:" value can't end up in an href.
 */
export const safeHref = (v: unknown): string | null => {
  const s = str(v)?.trim();
  if (!s) return null;
  let out = s;
  try {
    out = encodeURI(decodeURI(s));
  } catch {
    out = encodeURI(s);
  }
  return /^https?:\/\//i.test(out) || (out.startsWith("/") && !out.startsWith("//")) ? out : null;
};

const toResource = (r: Partial<LmsResource>): LmsResource => ({
  name: r.name ?? "",
  entity_type: r.entity_type,
  entity_ref: r.entity_ref,
  resource_type: (["Full Course", "Chapter", "Lesson", "Video", "External Link"] as const).includes(r.resource_type as LmsResourceType) ? (r.resource_type as LmsResourceType) : "External Link",
  title: r.title || r.course_title || r.topic_label || "Learning resource",
  lms_course: str(r.lms_course),
  course_title: str(r.course_title),
  image: resolveFileUrl(r.image),
  short_introduction: str(r.short_introduction),
  lessons_count: num(r.lessons_count),
  course_chapter: str(r.course_chapter),
  course_lesson: str(r.course_lesson),
  external_url: str(r.external_url),
  url: safeHref(r.url) ?? safeHref(r.external_url),
  topic_label: str(r.topic_label),
  priority: r.priority === "Mandatory" || r.priority === "Reference" ? r.priority : "Recommended",
  sequence: optNum(r.sequence),
});
const toResources = (v: unknown) =>
  (Array.isArray(v) ? v.filter((r) => r?.name || r?.title).map(toResource) : []).sort((a, b) => (a.sequence ?? 999) - (b.sequence ?? 999));

export const toGate = (g: Partial<BusinessGate>): BusinessGate => ({
  name: g.name ?? "",
  venture: g.venture ?? "",
  offering: str(g.offering),
  gate_code: g.gate_code || "",
  title: g.title || g.gate_code || "Business Gate",
  sequence: num(g.sequence),
  target_week: str(g.target_week),
  execution_window: str(g.execution_window),
  objective: str(g.objective),
  acceptance_criteria: strList(g.acceptance_criteria),
  expected_deliverables: strList(g.expected_deliverables),
  status: (GATE_STATUSES as readonly string[]).includes(g.status as string) ? (g.status as GateStatus) : "Locked",
  completion_percent: Math.max(0, Math.min(100, num(g.completion_percent))),
  approval_mode: g.approval_mode === "Self" ? "Self" : "Mentor",
  unlocked_on: str(g.unlocked_on),
  submitted_on: str(g.submitted_on),
  reviewed_on: str(g.reviewed_on),
  decision: str(g.decision),
  reviewer_notes: str(g.reviewer_notes),
  milestones_total: num(g.milestones_total),
  milestones_completed: num(g.milestones_completed),
  gate_tasks_total: num(g.gate_tasks_total),
  gate_tasks_done: num(g.gate_tasks_done),
  deliverables: toDeliverables(g.deliverables),
  recommended_resources: toResources(g.recommended_resources),
});

/** Lever counters as the backend sends them (missing levers read as 0). */
export const toLeverSummary = (v: unknown): LeverSummary | null => {
  if (!v || typeof v !== "object") return null;
  const out: LeverSummary = {};
  for (const [k, raw] of Object.entries(v as Record<string, Partial<LeverStat>>)) {
    const total = num(raw?.total);
    const done = num(raw?.done);
    out[k] = { total, done, left: num(raw?.left, total - done), percent: num(raw?.percent, total ? Math.round((done / total) * 100) : 0) };
  }
  return out;
};

export const toMilestone = (m: Partial<VentureMilestone>): VentureMilestone => ({
  name: m.name ?? "",
  venture: m.venture ?? "",
  sequence: num(m.sequence),
  title: m.title ?? "Untitled milestone",
  target_date: m.target_date ?? null,
  status: (MILESTONE_STATUSES as readonly string[]).includes(m.status as string) ? (m.status as MilestoneStatus) : "Pending",
  completion_percent: Math.max(0, Math.min(100, num(m.completion_percent))),
  is_custom: num(m.is_custom),
  creation: m.creation,
  linked_bmc_blocks: toBlockNames(m.linked_bmc_blocks),
  total_tasks: optNum(m.total_tasks),
  done_tasks: optNum(m.done_tasks),
  gate: str(m.gate),
  offering: str(m.offering),
  milestone_code: str(m.milestone_code),
  is_reused: m.is_reused ? 1 : 0,
  reused_from_milestone: str(m.reused_from_milestone),
  reuse_note: str(m.reuse_note),
  deliverables: Array.isArray(m.deliverables) ? toDeliverables(m.deliverables) : undefined,
  recommended_resources: Array.isArray(m.recommended_resources) ? toResources(m.recommended_resources) : undefined,
});

const toDependencies = (rows: unknown): TaskDependency[] =>
  (Array.isArray(rows) ? rows : [])
    .map((r: Partial<TaskDependency> & { task?: string }) => ({
      name: r.name,
      depends_on_task: r.depends_on_task ?? r.task ?? "",
      dependency_type: (DEPENDENCY_TYPES as readonly string[]).includes(r.dependency_type as string) ? r.dependency_type : undefined,
      depends_on_title: r.depends_on_title,
      depends_on_status: r.depends_on_status,
      depends_on_milestone: r.depends_on_milestone,
      depends_on_milestone_title: r.depends_on_milestone_title,
    }))
    .filter((d) => d.depends_on_task);

const toBlockers = (rows: unknown): TaskBlocker[] | undefined =>
  Array.isArray(rows)
    ? rows
        .map((r: Partial<TaskBlocker>) => ({ name: r.name ?? "", title: r.title ?? r.name ?? "", status: r.status ?? "", milestone: r.milestone ?? "", milestone_title: r.milestone_title }))
        .filter((b) => b.name)
    : undefined;

const toChecklist = (rows: unknown): VentureTaskChecklist[] =>
  (Array.isArray(rows) ? rows : []).map((r: Partial<VentureTaskChecklist>) => ({
    name: r.name ?? "",
    checklist_item: r.checklist_item ?? "",
    is_completed: r.is_completed ? 1 : 0,
  }));

export const toTask = (t: Partial<VentureTask>): VentureTask => ({
  name: t.name ?? "",
  venture: t.venture ?? "",
  milestone: t.milestone ?? null,
  title: t.title ?? "Untitled task",
  status: (TASK_STATUSES as readonly string[]).includes(t.status as string) ? (t.status as TaskStatus) : "Backlog",
  priority: (TASK_PRIORITIES as readonly string[]).includes(t.priority as string) ? (t.priority as TaskPriority) : "Medium",
  assigned_to: t.assigned_to || null,
  assigned_to_name: t.assigned_to_name || null,
  due_date: t.due_date ?? null,
  start_date: t.start_date || null,
  end_date: t.end_date || null,
  creation: t.creation || undefined,
  description: t.description ?? null,
  order_in_column: num(t.order_in_column),
  is_custom: num(t.is_custom),
  checklist: toChecklist(t.checklist),
  dependencies: toDependencies(t.dependencies),
  blocked_by: toBlockers(t.blocked_by),
  is_blocked: t.is_blocked === undefined || t.is_blocked === null ? undefined : !!Number(t.is_blocked),
  incomplete_checklist_count: optNum(t.incomplete_checklist_count),
  gate: str(t.gate),
  offering: str(t.offering),
  task_scope: t.task_scope === "Gate" || t.task_scope === "Milestone" ? t.task_scope : null,
  activity_code: str(t.activity_code),
  expected_output: str(t.expected_output),
  business_lever: str(t.business_lever),
  review_status: str(t.review_status),
  deliverables: Array.isArray(t.deliverables) ? toDeliverables(t.deliverables) : undefined,
  recommended_resources: Array.isArray(t.recommended_resources) ? toResources(t.recommended_resources) : undefined,
});

let archetypesCache: Promise<VentureArchetype[]> | null = null;

export const executionService = {
  /** 1. Active solution types, in display order (cached for the session). */
  getVentureArchetypes(): Promise<VentureArchetype[]> {
    archetypesCache ??= request<VentureArchetype[] | { archetypes?: VentureArchetype[] }>(apiService.get(`${ARCHETYPE}.get_venture_archetypes`))
      .then((data) =>
        (Array.isArray(data) ? data : (data?.archetypes ?? []))
          .filter((a) => a?.name)
          .map((a) => ({
            name: a.name,
            archetype_code: a.archetype_code || a.name,
            title: a.title || a.name.replace(/_/g, " "),
            description: a.description ?? null,
            sort_order: num(a.sort_order),
          }))
          .sort((a, b) => a.sort_order - b.sort_order || a.title.localeCompare(b.title)),
      )
      .catch((e) => {
        archetypesCache = null; // allow a retry
        throw e;
      });
    return archetypesCache;
  },

  /**
   * 2. Start Execution Process: applies Blueprint v2.1 (9 gates, 28 milestones, 194 tasks)
   * to the venture, or to one offering. Only once per venture / offering.
   */
  async applyRoadmapTemplate(ventureId: string, offering?: string): Promise<ApplyRoadmapResponse> {
    const data = await request<Partial<ApplyRoadmapResponse> | null>(
      apiService.post(`${TEMPLATE}.apply_roadmap_template`, { venture: ventureId, ...(offering ? { offering } : {}) }),
    );
    const milestones = (Array.isArray(data?.milestones) ? data.milestones : []).map(toMilestone);
    return {
      venture: data?.venture ?? ventureId,
      offering: data?.offering ?? offering ?? null,
      total_gates: num(data?.total_gates),
      total_deliverables: num(data?.total_deliverables),
      template: data?.template ?? "",
      archetype: data?.archetype ?? null,
      total_milestones: num(data?.total_milestones, milestones.length),
      total_tasks: num(data?.total_tasks),
      milestones,
    };
  },

  /** 3. Milestones of a venture (optionally one offering / gate), in sequence order. */
  async getMilestones(ventureId: string, scope: { offering?: string; gate?: string } = {}): Promise<VentureMilestone[]> {
    const params = { venture: ventureId, ...(scope.offering ? { offering: scope.offering } : {}), ...(scope.gate ? { gate: scope.gate } : {}) };
    const data = await request<VentureMilestone[] | { milestones?: VentureMilestone[] }>(apiService.get(`${MILESTONE}.get_venture_milestones`, { params }));
    const list = Array.isArray(data) ? data : (data?.milestones ?? []);
    return list.map(toMilestone).sort((a, b) => a.sequence - b.sequence);
  },

  /** 4. Create a custom milestone. `sequence` must be sent (backend max(sequence) bug). */
  async createMilestone(payload: {
    venture: string;
    title: string;
    target_date: string;
    sequence: number;
    linked_bmc_blocks?: string[];
    offering?: string;
    gate?: string;
  }): Promise<VentureMilestone> {
    return toMilestone(await request<VentureMilestone>(apiService.post(`${MILESTONE}.create_milestone`, payload)));
  },

  /** 5. Update a milestone (POST). */
  async updateMilestone(payload: {
    name: string;
    title?: string;
    target_date?: string;
    sequence?: number;
    status?: MilestoneStatus;
    completion_percent?: number;
    linked_bmc_blocks?: string[];
  }): Promise<VentureMilestone | null> {
    const data = await request<VentureMilestone | null>(apiService.post(`${MILESTONE}.update_milestone`, payload));
    return data && data.name ? toMilestone(data) : null;
  },

  /** 6. Delete a milestone (POST). */
  async deleteMilestone(name: string) {
    return request<unknown>(apiService.post(`${MILESTONE}.delete_milestone`, { name }));
  },

  /**
   * 7. Tasks of a venture, optionally filtered. page_length 500 so a whole blueprint
   * (194 tasks) arrives in one page. `lever_summary` covers the same scope (minus the lever filter).
   */
  async getTasks(params: {
    venture: string;
    offering?: string;
    gate?: string;
    milestone?: string;
    business_lever?: string;
    status?: string;
    priority?: string;
  }): Promise<{ tasks: VentureTask[]; total: number; lever_summary: LeverSummary | null }> {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    const data = await request<{ tasks?: VentureTask[]; total?: number; lever_summary?: unknown } | VentureTask[]>(
      apiService.get(`${TASK}.get_venture_tasks`, { params: { ...clean, page_length: 500 } }),
    );
    const tasks = (Array.isArray(data) ? data : (data?.tasks ?? [])).map(toTask);
    return {
      tasks,
      total: Array.isArray(data) ? tasks.length : num(data?.total, tasks.length),
      lever_summary: Array.isArray(data) ? null : toLeverSummary(data?.lever_summary),
    };
  },

  /* ---------------- Blueprint v2.1: gates, reuse, deliverables, learning ---------------- */

  /** Business Gates (G1–G8 + FR) of a venture / offering, in order. */
  async getGates(ventureId: string, offering?: string): Promise<BusinessGate[]> {
    const data = await request<BusinessGate[] | { gates?: BusinessGate[] } | null>(
      apiService.get(`${GATE}.get_venture_gates`, { params: { venture: ventureId, ...(offering ? { offering } : {}) } }),
    );
    const list = Array.isArray(data) ? data : (data?.gates ?? []);
    return list.map(toGate).sort((a, b) => a.sequence - b.sequence);
  },

  /** Send a gate for mentor review, or self-approve it (which unlocks the next gate). */
  async submitGateForReview(gate: string, approvalMode: "Mentor" | "Self", note?: string) {
    return request<{ name: string; gate_code: string; status: GateStatus; approval_mode: string; decision: string | null; unlocked_next_gate: string | null }>(
      apiService.post(`${GATE}.submit_gate_for_review`, { gate, approval_mode: approvalMode, ...(note?.trim() ? { note: note.trim() } : {}) }),
    );
  },

  /**
   * Send a reworked gate back to the mentor who already reviewed it. The paid slot booking
   * is still open, so the backend takes only the gate and asks for no second payment.
   */
  async resubmitGate(gate: string) {
    return request<{ name?: string; status?: GateStatus } | null>(apiService.post(`${GATE}.submit_gate_for_review`, { gate }));
  },

  /** Completed milestones of the venture's other offerings that could stand in for `target`. */
  async getReusableMilestones(ventureId: string, target: string): Promise<ReusableMilestone[]> {
    const data = await request<ReusableMilestone[] | null>(
      apiService.get(`${MILESTONE}.get_reusable_milestones`, { params: { venture: ventureId, target_milestone: target } }),
    );
    return (Array.isArray(data) ? data : []).map((m) => ({
      name: m.name,
      title: m.title || m.name,
      milestone_code: str(m.milestone_code),
      offering: str(m.offering),
      offering_name: str(m.offering_name),
      completion_percent: num(m.completion_percent),
      modified: str(m.modified),
    }));
  },

  /** Mark a milestone done by reusing another offering's completed one (its tasks become Done). */
  async markMilestoneAlreadyDone(milestone: string, from: string, note?: string) {
    return request<{ name: string; status: MilestoneStatus; completion_percent: number; is_reused: number; reused_from_milestone: string; reuse_note: string | null }>(
      apiService.post(`${MILESTONE}.mark_milestone_already_done`, { milestone, reused_from_milestone: from, ...(note?.trim() ? { reuse_note: note.trim() } : {}) }),
    );
  },

  /** Deliverables of a venture, narrowed by entity. */
  async getDeliverables(params: { venture: string; offering?: string; entity_type?: "Gate" | "Milestone" | "Task"; gate?: string; milestone?: string; task?: string }): Promise<Deliverable[]> {
    const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v));
    return toDeliverables(await request<unknown>(apiService.get(`${DELIVERABLE}.get_deliverables`, { params: clean })));
  },

  /** Submit (or resubmit) evidence; returns the saved deliverable (status Submitted, next version). */
  async submitDeliverable(payload: { deliverable_id: string; submission_type: SubmissionType; file_url?: string; link_url?: string; text_content?: string }): Promise<Deliverable> {
    const body = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== undefined && v !== ""));
    return toDeliverable((await request<Partial<Deliverable> | null>(apiService.post(`${DELIVERABLE}.submit_deliverable`, body))) ?? { name: payload.deliverable_id });
  },

  /** Upload an evidence file through Frappe's upload_file; returns its file_url. */
  async uploadFile(file: File): Promise<string> {
    const form = new FormData();
    form.append("file", file);
    form.append("is_private", "0");
    const msg = await requestMessage<unknown>(apiService.post("method/upload_file", form, { headers: { "Content-Type": "multipart/form-data" } }));
    const url = (msg as { file_url?: string }).file_url;
    if (!url) throw new Error("The file didn’t upload. Please try again.");
    return url;
  },

  /** Learning resources mapped to a gate / milestone / task (by code or id). */
  async getLmsRecommendations(entityType: "Gate" | "Milestone" | "Task", entityRef: string): Promise<LmsResource[]> {
    return toResources(await request<unknown>(apiService.get(`${LMS}.get_lms_recommendations`, { params: { entity_type: entityType, entity_ref: entityRef } })));
  },

  /* ---------------- Task CRUD & checklists ---------------- */

  /** 8. Create a task (always custom). `milestone` is required by the backend. */
  async createTask(payload: NewTaskPayload): Promise<VentureTask> {
    const body = Object.fromEntries(Object.entries(payload).filter(([, v]) => v !== null && v !== undefined && v !== ""));
    return toTask(await request<VentureTask>(apiService.post(`${TASK}.create_task`, body)));
  },

  /**
   * 9. Update fields / move between columns / replace prerequisites (PUT). Cleared fields
   * are sent as "" (null is ignored). Rejected (with the reason) by the completion guards
   * and by a circular dependency.
   */
  async updateTask(name: string, patch: TaskPatch): Promise<TaskUpdateResult> {
    const body: Record<string, unknown> = { name };
    for (const [k, v] of Object.entries(patch)) if (v !== undefined) body[k] = v === null ? "" : v;
    const msg = await requestMessage<(Partial<VentureTask> & { reverted_dependents?: unknown }) | null>(apiService.put(`${TASK}.update_task`, body));
    const raw = msg.data ?? null;
    const reverted = raw?.reverted_dependents ?? msg.reverted_dependents;
    const reverted_dependents = Array.isArray(reverted) ? reverted.filter((x): x is string => typeof x === "string") : [];
    if (!raw || !raw.name) return { name, reverted_dependents };
    const full = toTask(raw);
    // Keep only what the response actually carried.
    const out: Partial<VentureTask> = {};
    for (const k of Object.keys(full) as (keyof VentureTask)[]) if (k in raw) (out as Record<string, unknown>)[k] = full[k];
    return { ...out, name: full.name, reverted_dependents };
  },

  /** 10. Delete a custom task (DELETE ?name=). Template tasks are refused by the backend. */
  async deleteTask(name: string) {
    return request<unknown>(apiService.delete(`${TASK}.delete_task`, { params: { name } }));
  },

  /** 11. Add a checklist row; returns the task's full checklist (with the new row id). */
  async addChecklistItem(task: string, checklistItem: string): Promise<VentureTaskChecklist[]> {
    const data = await request<{ checklist?: VentureTaskChecklist[] }>(apiService.post(`${TASK}.add_checklist_item`, { task, checklist_item: checklistItem }));
    return toChecklist(data?.checklist);
  },

  /** 12. Toggle or rename a checklist row (PUT). `checklist_id` is the row's `name`. */
  async updateChecklistItem(payload: { task: string; checklist_id: string; checklist_item?: string; is_completed?: 0 | 1 }): Promise<ChecklistUpdateResult> {
    const data = await request<{ task?: string; checklist_item?: VentureTaskChecklist; task_reopened?: boolean | number; reverted_dependents?: unknown } | null>(
      apiService.put(`${TASK}.update_checklist_item`, payload),
    );
    const reverted = data?.reverted_dependents;
    return {
      task: data?.task ?? payload.task,
      checklist_item: data?.checklist_item,
      task_reopened: !!data?.task_reopened,
      reverted_dependents: Array.isArray(reverted) ? reverted.filter((x): x is string => typeof x === "string") : [],
    };
  },

  /** 13. Delete a checklist row (DELETE ?task=&checklist_id=). */
  async deleteChecklistItem(task: string, checklistId: string) {
    return request<unknown>(apiService.delete(`${TASK}.delete_checklist_item`, { params: { task, checklist_id: checklistId } }));
  },
};
