// Stateful stand-in for the Frappe VentureLab endpoints. Behaviour mirrors what the live
// backend was observed to do (methods, error envelopes, quirks) — see probe/ results.
const ok = (data, extra = {}) => ({ message: { status: "success", message: "OK", ...extra, data } });
/** Frappe-style error: real reason in _server_messages. */
const fail = (msg, http = 200) => [http, { message: { status: "error", message: "Failed" }, _server_messages: JSON.stringify([JSON.stringify({ message: msg })]) }];
const TASK_STATUSES = ["Backlog", "To Do", "In Progress", "In Review", "Done"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export const TEMPLATES = [
  { name: "l", template_name: "l", archetype: "Tech_SaaS", total_duration_days: 60, is_active: 1, description: "kk", milestones: [] },
  {
    name: "Tech & SaaS MVP Roadmap", template_name: "Tech & SaaS MVP Roadmap", archetype: "Tech_SaaS", total_duration_days: 60, is_active: 1,
    description: "Standard 60-day execution roadmap for software startups.",
    milestones: [
      { sequence: 1, milestone_key: "M1_VAL", title: "Customer Problem Validation", phase_category: "Validation", duration_days: 14, tasks: [
        { title: "Draft 10 customer discovery questions", priority: "High", description: "" },
        { title: "Interview 15 target users", priority: "Urgent", description: "" },
        { title: "Synthesize feedback", priority: "Medium", description: "" }] },
      { sequence: 2, milestone_key: "M2_PROTO", title: "MVP Scope & Wireframing", phase_category: "Prototyping", duration_days: 15, tasks: [
        { title: "Map onboarding journey", priority: "High", description: "" },
        { title: "Clickable Figma prototype", priority: "Low", description: "" }] },
    ],
  },
];

export function createBackend({ templateCreatesTasks = true } = {}) {
  const s = { ventures: [], canvases: {}, ms: {}, tasks: {}, applied: {}, seq: 1, rowSeq: 1, failNext: new Set(), log: [] };
  const venture = (id) => s.ventures.find((v) => v.name === id);
  const allTasks = () => Object.values(s.tasks).flat();
  const findTask = (name) => allTasks().find((t) => t.name === name);
  const chk = (item, done = 0) => ({ name: `chk${s.rowSeq++}`, checklist_item: item, is_completed: done ? 1 : 0 });

  const handlers = {
    get_ventures: () => ok({ total: s.ventures.length, ventures: s.ventures }),
    create_venture: ({ body }) => {
      const v = { name: `VEN-2026-${String(s.seq++).padStart(5, "0")}`, venture_name: body.venture_name, tagline: body.tagline ?? null, stage: "Discovery", status: "Active", industry_sector: null, created_on: "2026-12-01", overall_progress: 0, creation: "2026-12-01 10:00:00.000000", modified: "2026-12-01 10:00:00.000000" };
      s.ventures.unshift(v);
      return ok(v);
    },
    get_venture_details: ({ query }) => (venture(query.name) ? ok({ ...venture(query.name), story_answers: [] }) : fail("Not found", 404)),

    /* ---- Execution: templates & milestones ---- */
    get_roadmap_templates: () => ok(TEMPLATES),
    apply_roadmap_template: ({ body }) => {
      const t = TEMPLATES.find((x) => x.name === body.template);
      if (!t) return fail("Template not found");
      if (!t.milestones.length) return fail("Template has no milestones");
      if (s.applied[body.venture]) return fail("A roadmap template has already been applied to this venture");
      s.applied[body.venture] = 1;
      const ms = (s.ms[body.venture] ??= []), ts = (s.tasks[body.venture] ??= []);
      t.milestones.forEach((m, i) => {
        const name = `VMIL-${body.venture}-${ms.length + 1}`;
        ms.push({ name, venture: body.venture, sequence: m.sequence, title: m.title, target_date: `2026-12-${String(10 + i * 15).padStart(2, "0")}`, status: "Pending", completion_percent: 0, is_custom: 0 });
        if (templateCreatesTasks)
          m.tasks.forEach((tk, j) => ts.push({ name: `VTASK-${s.rowSeq++}`, venture: body.venture, milestone: name, title: tk.title, status: j === 0 ? "To Do" : "Backlog", priority: tk.priority, assigned_to: null, due_date: "2026-11-25", description: null, order_in_column: j, is_custom: 0, checklist: j === 1 ? [chk("Shortlist users", 1), chk("Book calls"), chk("Record notes")] : [] }));
      });
      return ok({ venture: body.venture, template: t.name, total_milestones: t.milestones.length });
    },
    get_venture_milestones: ({ query }) => ok([...(s.ms[query.venture] ?? [])].reverse()),
    create_milestone: ({ body }) => {
      if (body.sequence === undefined) return fail("SQL functions are not allowed as strings in SELECT: max(sequence).");
      const ms = (s.ms[body.venture] ??= []);
      const m = { name: `VMIL-${body.venture}-${ms.length + 1}c`, venture: body.venture, sequence: body.sequence, title: body.title, target_date: body.target_date, status: "Pending", completion_percent: 0, is_custom: 1 };
      ms.push(m);
      return ok(m);
    },
    update_milestone: ({ body, method }) => {
      if (method !== "POST") return fail("Not permitted", 403);
      const m = Object.values(s.ms).flat().find((x) => x.name === body.name);
      if (!m) return fail("Milestone not found");
      for (const k of ["title", "target_date", "sequence", "status", "completion_percent"]) if (k in body) m[k] = body[k];
      return ok({ ...m });
    },
    delete_milestone: ({ body }) => {
      for (const v of Object.keys(s.ms)) {
        const m = s.ms[v].find((x) => x.name === body.name);
        if (m) { s.ms[v] = s.ms[v].filter((x) => x !== m); return ok({ name: m.name, title: m.title }); }
      }
      return fail("Milestone not found");
    },

    /* ---- Execution: tasks & checklists ---- */
    get_venture_tasks: ({ query }) => {
      let ts = s.tasks[query.venture] ?? [];
      if (query.milestone) ts = ts.filter((t) => t.milestone === query.milestone);
      return ok({ tasks: ts.map((t) => ({ ...t, checklist: t.checklist.map((c) => ({ ...c })) })), total: ts.length, start: 0, page_length: Number(query.page_length ?? 20) });
    },
    create_task: ({ body, method }) => {
      if (method !== "POST") return fail("Not permitted", 403);
      if (!body.milestone) return [500, { exception: "TypeError: create_task() missing 1 required positional argument: 'milestone'" }];
      if (body.status && !TASK_STATUSES.includes(body.status)) return fail("Invalid task status");
      const t = { name: `VTASK-${s.rowSeq++}`, venture: body.venture, milestone: body.milestone, title: body.title, status: body.status ?? "Backlog", priority: body.priority ?? "Medium", assigned_to: body.assigned_to ?? null, due_date: body.due_date ?? null, description: body.description ?? null, order_in_column: body.order_in_column ?? 0, is_custom: 1, checklist: (body.checklist ?? []).map((c) => chk(c.checklist_item, c.is_completed)) };
      (s.tasks[body.venture] ??= []).push(t);
      return ok({ ...t });
    },
    update_task: ({ body, method }) => {
      if (method !== "PUT") return fail("Not permitted", 403);
      const t = findTask(body.name);
      if (!t) return fail("Task not found");
      if (body.status && !TASK_STATUSES.includes(body.status)) return fail("Invalid task status");
      if (body.priority && !PRIORITIES.includes(body.priority)) return fail("Invalid priority");
      // Like the live backend: null is ignored, "" clears, milestone can't change.
      for (const k of ["title", "status", "priority", "assigned_to", "due_date", "description", "order_in_column"]) if (k in body && body[k] !== null) t[k] = body[k] === "" && k !== "title" ? null : body[k];
      return ok({ ...t, checklist: t.checklist.map((c) => ({ ...c })) });
    },
    delete_task: ({ query, method }) => {
      if (method !== "DELETE") return fail("Not permitted", 403);
      const t = findTask(query.name);
      if (!t) return fail("Task not found");
      if (!t.is_custom) return fail("Template-generated tasks cannot be deleted");
      s.tasks[t.venture] = s.tasks[t.venture].filter((x) => x !== t);
      return ok({ name: t.name, title: t.title });
    },
    add_checklist_item: ({ body }) => {
      const t = findTask(body.task);
      if (!t) return fail("Task not found");
      if (!body.checklist_item) return fail("Checklist item is required", 417);
      t.checklist.push(chk(body.checklist_item));
      return ok({ task: t.name, checklist: t.checklist.map((c) => ({ ...c })) });
    },
    update_checklist_item: ({ body, method }) => {
      if (method !== "PUT") return fail("Not permitted", 403);
      const r = findTask(body.task)?.checklist.find((c) => c.name === body.checklist_id);
      if (!r) return fail("Checklist item not found", 417);
      if ("checklist_item" in body) r.checklist_item = body.checklist_item;
      if ("is_completed" in body) r.is_completed = body.is_completed ? 1 : 0;
      return ok({ task: body.task, checklist_item: { ...r } });
    },
    delete_checklist_item: ({ query, method }) => {
      if (method !== "DELETE") return fail("Not permitted", 403);
      const t = findTask(query.task);
      if (!t?.checklist.some((c) => c.name === query.checklist_id)) return fail("Checklist item not found", 417);
      t.checklist = t.checklist.filter((c) => c.name !== query.checklist_id);
      return ok({ task: t.name });
    },
  };

  /** Returns [status, json, fnName]. */
  function handle(method, fullPath, query, body) {
    const fn = fullPath.split(".").pop();
    s.log.push({ method, fn, query, body });
    if (s.failNext.has(fn)) { s.failNext.delete(fn); return [...fail(`Simulated ${fn} failure`), fn]; }
    const h = handlers[fn];
    if (!h) return [200, ok([]), fn]; // unrelated app calls (profile, notifications…)
    const out = h({ query, body, method });
    return Array.isArray(out) ? [...out, fn] : [200, out, fn];
  }
  return { state: s, handle, findTask, tasksOf: (vid) => s.tasks[vid] ?? [] };
}
