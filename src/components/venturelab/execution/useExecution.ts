"use client";

import { useEffect, useRef, useState } from "react";
import {
  executionService,
  type BusinessGate,
  type ChecklistUpdateResult,
  type Deliverable,
  type LeverSummary,
  type SubmissionType,
  type TaskBlocker,
  type MilestoneStatus,
  type NewTaskPayload,
  type TaskPatch,
  type TaskStatus,
  type VentureTaskChecklist,
  type VentureMilestone,
  type VentureTask,
} from "@/services/execution.services";
import { teamService, type AssignableMember } from "@/services/team.services";
import { summarizeRoadmap } from "@/lib/venturelab/utils";
import { useVentureLab } from "../VentureLabProvider";
import { useToast } from "@/context/ToastContext";

export const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

interface State {
  loading: boolean;
  error: string | null;
  milestones: VentureMilestone[];
  tasks: VentureTask[];
  /** Business Gates G1–G8 + FR (empty on roadmaps from before Blueprint v2.1). */
  gates: BusinessGate[];
  /** The backend's lever counters for the loaded scope (the strip recomputes them live). */
  leverSummary: LeverSummary | null;
}

/**
 * Which roadmap the hub shows:
 *  - a Venture Offering id → that offering's roadmap;
 *  - null → the venture's general roadmap (rows without an offering), when it has offerings;
 *  - undefined → the venture has no offerings: everything.
 */
export type ExecScope = string | null | undefined;

const inScope = (scope: ExecScope) => (row: { offering?: string | null }) => scope !== null || !row.offering;

async function fetchScoped(ventureId: string, scope: ExecScope) {
  const offering = scope ?? undefined;
  const keep = inScope(scope);
  const [milestones, tasksRes, gates] = await Promise.all([
    executionService.getMilestones(ventureId, { offering }),
    executionService.getTasks({ venture: ventureId, offering }),
    // Older roadmaps (and older backends) have no gates; the hub works without them.
    executionService.getGates(ventureId, offering).catch(() => [] as BusinessGate[]),
  ]);
  return {
    milestones: milestones.filter(keep),
    tasks: tasksRes.tasks.filter(keep),
    gates: gates.filter(keep),
    // Unscoped reads mix offerings, so the server's counters only fit an offering / a venture without any.
    leverSummary: scope === null ? null : tasksRes.lever_summary,
  };
}

async function fetchAll(ventureId: string, scope: ExecScope): Promise<State> {
  return { loading: false, error: null, ...(await fetchScoped(ventureId, scope)) };
}

/**
 * Completion percentage implied by a status change — only for milestones without tasks.
 * When a milestone has tasks the backend derives its percentage from them.
 */
function percentFor(status: MilestoneStatus, current: number): number | undefined {
  if (status === "Completed") return 100;
  if (status === "Pending") return 0;
  return current >= 100 ? 50 : undefined; // reopening a finished milestone
}

/**
 * Mirror of the backend's milestone rule, applied optimistically: completion is the share
 * of the milestone's tasks that are Done; a Pending milestone becomes In Progress once a
 * task is Done, a Completed one reopens to In Progress when it no longer is 100%.
 * A milestone without tasks keeps its values.
 */
export function recomputeMilestone(milestoneName: string | null, tasksList: VentureTask[], milestonesList: VentureMilestone[]): VentureMilestone[] {
  if (!milestoneName) return milestonesList;
  return milestonesList.map((m) => {
    if (m.name !== milestoneName) return m;
    const msTasks = tasksList.filter((t) => t.milestone === milestoneName);
    if (!msTasks.length) return m;
    const doneCount = msTasks.filter((t) => t.status === "Done").length;
    const pct = Math.round((doneCount / msTasks.length) * 100);
    const status: MilestoneStatus =
      pct === 100
        ? "Completed"
        : doneCount > 0 && m.status === "Pending"
          ? "In Progress"
          : m.status === "Completed"
            ? "In Progress"
            : m.status;
    return pct === m.completion_percent && status === m.status ? m : { ...m, completion_percent: pct, status };
  });
}

/** What stands between a task and Done. */
export interface TaskGate {
  /** Prerequisites that aren't Done yet. */
  blockers: TaskBlocker[];
  /** Subtasks still open. */
  openSubtasks: number;
}

/**
 * Worked out from the tasks we hold, so badges follow prerequisites the moment they move;
 * the backend's own `blocked_by` / `incomplete_checklist_count` fill in what we can't see.
 */
export function taskGate(t: VentureTask, byName: Map<string, VentureTask>, milestones: VentureMilestone[]): TaskGate {
  const msTitle = (name?: string | null) => milestones.find((m) => m.name === name)?.title;
  const fromDeps: TaskBlocker[] = t.dependencies.map((d) => {
    const live = byName.get(d.depends_on_task);
    return {
      name: d.depends_on_task,
      title: live?.title ?? d.depends_on_title ?? d.depends_on_task,
      status: live?.status ?? d.depends_on_status ?? "",
      milestone: live?.milestone ?? d.depends_on_milestone ?? "",
      milestone_title: msTitle(live?.milestone ?? d.depends_on_milestone) ?? d.depends_on_milestone_title,
    };
  });
  const source = t.dependencies.length ? fromDeps : (t.blocked_by ?? []).map((b) => ({ ...b, status: byName.get(b.name)?.status ?? b.status }));
  const blockers = source.filter((b) => b.status !== "Done");
  const openSubtasks = t.checklist.length ? t.checklist.filter((c) => !c.is_completed).length : (t.incomplete_checklist_count ?? 0);
  return { blockers, openSubtasks };
}

/** Execution Hub data for one venture / offering. Mount it keyed by venture id + scope. */
export function useExecution(ventureId: string, scope?: ExecScope) {
  const [state, setState] = useState<State>({ loading: true, error: null, milestones: [], tasks: [], gates: [], leverSummary: null });
  const { setRoadmap, syncVenture } = useVentureLab();
  const { showToast } = useToast();
  const offering = scope ?? undefined;
  const keep = inScope(scope);

  /*
   * Keep Overview, venture cards and the journey in step with every change made here.
   * They summarise the whole venture, so when only one offering is loaded the summary is
   * re-read (debounced) after changes instead of being built from this offering alone.
   */
  const scoped = scope !== undefined;
  const settled = useRef(false);
  useEffect(() => {
    if (state.loading || state.error) return;
    if (!scoped) {
      setRoadmap(ventureId, summarizeRoadmap(state.milestones, state.tasks));
      return;
    }
    if (!settled.current) {
      settled.current = true; // first load: the provider already holds the venture summary
      return;
    }
    const timer = window.setTimeout(() => {
      Promise.all([executionService.getMilestones(ventureId), executionService.getTasks({ venture: ventureId })])
        .then(([milestones, { tasks }]) => setRoadmap(ventureId, summarizeRoadmap(milestones, tasks)))
        .catch(() => undefined);
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [ventureId, scoped, state.loading, state.error, state.milestones, state.tasks, setRoadmap]);

  /**
   * Re-read milestones and gates so the server's own completion / status values win
   * (a gate turns "Eligible for Review" once its work is done).
   */
  const syncMilestones = () =>
    Promise.all([executionService.getMilestones(ventureId, { offering }), executionService.getGates(ventureId, offering).catch(() => null)])
      .then(([milestones, gates]) => setState((p) => ({ ...p, milestones: milestones.filter(keep), gates: gates ? gates.filter(keep) : p.gates })))
      .catch(() => undefined);

  /**
   * Local task edits since load. A background re-read that started before an edit (or
   * while one was still saving) carries old task values, so it must not replace them.
   */
  const edits = useRef(0);

  /** Re-read everything quietly (keeps what's on screen if it fails). */
  const refreshAll = () => {
    const seen = edits.current;
    const clean = queues.current.size === 0;
    return fetchScoped(ventureId, scope)
      .then((next) =>
        setState((p) =>
          clean && edits.current === seen
            ? { ...p, ...next }
            : // Tasks / milestone progress changed meanwhile: take only the gates; the edit's own sync re-reads the rest.
              { ...p, gates: next.gates, leverSummary: next.leverSummary },
        ),
      )
      .catch(() => undefined);
  };

  /** The backend may have moved the venture's stage forward (Execution / Launched). */
  const syncStage = () => void syncVenture(ventureId);

  const reload = () => fetchAll(ventureId, scope).then(setState);

  useEffect(() => {
    let live = true;
    fetchAll(ventureId, scope)
      .then((s) => live && setState(s))
      .catch((e) => live && setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
    return () => {
      live = false;
    };
    // The scope is part of the hook's key: a new scope mounts a new hook.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventureId]);

  const retry = () => {
    setState((p) => ({ ...p, loading: true, error: null }));
    reload().catch((e) => setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
  };

  /**
   * Start Execution Process: the backend applies Blueprint v2.1 (gates, milestones linked
   * to BMC blocks, lever-tagged tasks) to this offering / venture; then reload everything.
   */
  const applyTemplate = async () => {
    const res = await executionService.applyRoadmapTemplate(ventureId, offering);
    const next = await fetchAll(ventureId, scope);
    setState(next);
    syncStage();
    return {
      ...res,
      total_milestones: res.total_milestones || next.milestones.length,
      total_tasks: res.total_tasks || next.tasks.filter((t) => !t.is_custom).length,
      total_gates: res.total_gates || next.gates.length,
    };
  };

  /* ---------------- Gates, reuse, deliverables ---------------- */

  /** Self-approval unlocks the next gate. Mentor reviews go through a booked slot (BookMentorSlotModal). */
  const submitGate = async (gate: BusinessGate, mode: "Mentor" | "Self", note?: string) => {
    const res = await executionService.submitGateForReview(gate.name, mode, note);
    setState((p) => ({ ...p, gates: p.gates.map((g) => (g.name === gate.name ? { ...g, status: res.status ?? g.status, approval_mode: mode } : g)) }));
    await syncMilestones();
    syncStage();
    return res;
  };

  /** Send a reworked gate back to the mentor who holds its paid booking (no second payment). */
  const resubmitGate = async (gate: BusinessGate) => {
    await executionService.resubmitGate(gate.name);
    await syncMilestones();
  };

  /** Reuse another offering's completed milestone: this one and its tasks become done. */
  const markAlreadyDone = async (m: VentureMilestone, from: string, note?: string) => {
    const res = await executionService.markMilestoneAlreadyDone(m.name, from, note);
    setState((p) => ({
      ...p,
      milestones: p.milestones.map((x) => (x.name === m.name ? { ...x, status: "Completed", completion_percent: 100, is_reused: 1, reused_from_milestone: from, reuse_note: note?.trim() || null } : x)),
      tasks: p.tasks.map((t) => (t.milestone === m.name ? { ...t, status: "Done" } : t)),
    }));
    await refreshAll();
    syncStage();
    return res;
  };

  /**
   * Submit evidence (a File is uploaded first). The saved deliverable replaces its copy on
   * the gate / milestone / task that holds it; then progress and gate status are re-read.
   */
  const submitDeliverable = async (d: Deliverable, input: { type: SubmissionType; text?: string; link?: string; file?: File }) => {
    const file_url = input.file ? await executionService.uploadFile(input.file) : undefined;
    const saved = await executionService.submitDeliverable({
      deliverable_id: d.name,
      submission_type: input.type,
      ...(input.type === "Text" ? { text_content: input.text?.trim() } : input.type === "Link" ? { link_url: input.link?.trim() } : { file_url }),
    });
    const swap = (list?: Deliverable[]) => list?.map((x) => (x.name === d.name ? { ...x, ...saved, name: d.name } : x));
    setState((p) => ({
      ...p,
      gates: p.gates.map((g) => ({ ...g, deliverables: swap(g.deliverables) ?? [] })),
      milestones: p.milestones.map((m) => (m.deliverables ? { ...m, deliverables: swap(m.deliverables) } : m)),
      tasks: p.tasks.map((t) => (t.deliverables ? { ...t, deliverables: swap(t.deliverables) } : t)),
    }));
    void refreshAll();
    return saved;
  };

  /** `gate`: the Business Gate the milestone belongs to (Blueprint roadmaps). It joins the loaded offering. */
  const createMilestone = async (title: string, targetDate: string, linkedBlocks?: string[], gate?: string) => {
    // Workaround: the backend's own max(sequence) lookup fails, so send the next number.
    const sequence = state.milestones.reduce((max, m) => Math.max(max, m.sequence || 0), 0) + 1;
    const m = await executionService.createMilestone({
      venture: ventureId,
      title: title.trim(),
      target_date: targetDate,
      sequence,
      ...(linkedBlocks ? { linked_bmc_blocks: linkedBlocks } : {}),
      ...(offering ? { offering } : {}),
      ...(gate ? { gate } : {}),
    });
    // Older responses may not echo the links / scope.
    if (m.name && linkedBlocks && !m.linked_bmc_blocks) m.linked_bmc_blocks = linkedBlocks;
    if (m.name) {
      m.offering ??= offering ?? null;
      m.gate ??= gate ?? null;
    }
    if (m.name) setState((p) => ({ ...p, milestones: [...p.milestones, m].sort((a, b) => a.sequence - b.sequence) }));
    else await reload();
    // The gate now counts one more milestone.
    if (gate) void syncMilestones();
    syncStage();
  };

  /**
   * Optimistic update; rolls back and rethrows if the server refuses (e.g. marking it
   * Completed while some of its tasks aren't Done).
   */
  const updateMilestone = async (
    m: VentureMilestone,
    patch: { title?: string; target_date?: string; status?: MilestoneStatus; completion_percent?: number; linked_bmc_blocks?: string[] },
  ) => {
    const body = { ...patch };
    const hasTasks = state.tasks.some((t) => t.milestone === m.name) || (m.total_tasks ?? 0) > 0;
    if (hasTasks) {
      // The backend's task-based percentage (e.g. 33.33) must not be overwritten.
      delete body.completion_percent;
    } else if (patch.status && patch.completion_percent === undefined) {
      const pct = percentFor(patch.status, m.completion_percent);
      if (pct !== undefined) body.completion_percent = pct;
    }
    const put = (next: Partial<VentureMilestone>) =>
      setState((p) => ({ ...p, milestones: p.milestones.map((x) => (x.name === m.name ? { ...x, ...next } : x)) }));
    put(body);
    try {
      const saved = await executionService.updateMilestone({ name: m.name, ...body });
      if (saved) put({ ...saved, linked_bmc_blocks: saved.linked_bmc_blocks ?? body.linked_bmc_blocks ?? m.linked_bmc_blocks });
      if (body.status === "Completed") syncStage();
    } catch (e) {
      put(m);
      throw e;
    }
  };

  const deleteMilestone = async (m: VentureMilestone) => {
    await executionService.deleteMilestone(m.name);
    setState((p) => ({ ...p, milestones: p.milestones.filter((x) => x.name !== m.name) }));
    // Its tasks may have been removed or unlinked on the server.
    executionService
      .getTasks({ venture: ventureId, offering })
      .then(({ tasks }) => setState((p) => ({ ...p, tasks: tasks.filter(keep) })))
      .catch(() => {});
    syncStage();
  };

  /* ---------------- Tasks ---------------- */

  /*
   * Writes to one task go to the server one at a time. Every task / checklist endpoint
   * saves the whole Venture Task document, so two overlapping requests (e.g. ticking two
   * subtasks quickly) make the second fail with HTTP 417 "has been modified after you
   * have opened it". The UI still updates optimistically; only the requests are queued.
   */
  const queues = useRef(new Map<string, Promise<unknown>>());
  const inOrder = <T,>(task: string, run: () => Promise<T>): Promise<T> => {
    const prev = queues.current.get(task) ?? Promise.resolve();
    const next = prev.catch(() => undefined).then(run);
    queues.current.set(task, next);
    void next.finally(() => {
      if (queues.current.get(task) === next) queues.current.delete(task);
    }).catch(() => undefined);
    return next;
  };

  const setTask = (name: string, fn: (t: VentureTask) => VentureTask) => {
    edits.current += 1;
    setState((p) => ({ ...p, tasks: p.tasks.map((t) => (t.name === name ? fn(t) : t)) }));
  };
  const current = (name: string) => state.tasks.find((t) => t.name === name);

  const createTask = async (payload: Omit<NewTaskPayload, "venture">) => {
    const status = payload.status ?? "Backlog";
    // New tasks go to the bottom of their column.
    const order = state.tasks.filter((t) => t.status === status).reduce((max, t) => Math.max(max, t.order_in_column + 1), 0);
    const t = await executionService.createTask({ ...payload, venture: ventureId, status, order_in_column: order });
    // Older responses may leave out the assignee's display name.
    if (t.assigned_to && !t.assigned_to_name) t.assigned_to_name = assignable.find((m) => m.student === t.assigned_to)?.student_name ?? null;
    if (!t.dependencies.length && payload.dependencies?.length) t.dependencies = payload.dependencies.map((d) => ({ ...d }));
    if (t.name) {
      setState((p) => {
        const tasks = [...p.tasks, t];
        return { ...p, tasks, milestones: recomputeMilestone(t.milestone, tasks, p.milestones) };
      });
    } else await reload();
    void syncMilestones();
    syncStage();
    return t;
  };

  /*
   * People a task can be assigned to: the Owner + accepted Editors (the backend leaves
   * Viewers out). Loaded beside the roadmap; if it fails the hub still works, only the
   * assignee pickers are empty.
   */
  const [assignable, setAssignable] = useState<AssignableMember[]>([]);
  useEffect(() => {
    let live = true;
    teamService
      .getTeamMembers(ventureId)
      .then((t) => {
        if (!live) return;
        const list = [...t.assignable_members];
        // Make sure the owner is offered even if the backend lists them only under `owner`.
        if (t.owner && !list.some((m) => m.student === t.owner!.student)) list.unshift(t.owner);
        setAssignable(list);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [ventureId]);

  const byName = new Map(state.tasks.map((t) => [t.name, t]));
  const gateOf = (t: VentureTask) => taskGate(t, byName, state.milestones);

  /** After the backend moved other tasks (auto-revert), re-read everything and say why. */
  const afterRevert = (why: string) => {
    void reload().catch(() => undefined);
    syncStage();
    showToast(why, "info");
  };

  /**
   * Field update / column move / prerequisite change. Optimistic, except a move to Done
   * that our own data says the backend will refuse (open subtasks or prerequisites) —
   * that waits for the server so the card doesn't jump there and back. Rolls back and
   * rethrows the server's message on failure.
   */
  const updateTask = async (task: VentureTask, patch: TaskPatch) => {
    const before = current(task.name) ?? task;
    const statusChanged = patch.status !== undefined && patch.status !== before.status;
    const gate = gateOf(before);
    const likelyRefused = patch.status === "Done" && statusChanged && (gate.blockers.length > 0 || gate.openSubtasks > 0);
    const milestonesBefore = state.milestones;
    const local: Partial<VentureTask> = { ...patch, dependencies: undefined };
    if (patch.dependencies) {
      local.dependencies = patch.dependencies.map((d) => {
        const dep = byName.get(d.depends_on_task);
        return { ...d, depends_on_title: dep?.title, depends_on_status: dep?.status, depends_on_milestone: dep?.milestone ?? undefined };
      });
    } else delete local.dependencies;
    const apply = () => {
      edits.current += 1;
      setState((p) => {
        const tasks = p.tasks.map((t) => (t.name === task.name ? { ...t, ...local } : t));
        return { ...p, tasks, milestones: statusChanged ? recomputeMilestone(before.milestone, tasks, p.milestones) : p.milestones };
      });
    };
    // Task and its milestone's progress move in the same render.
    if (!likelyRefused) apply();
    try {
      const { reverted_dependents, ...saved } = await inOrder(task.name, () => executionService.updateTask(task.name, patch));
      if (likelyRefused) apply(); // our data was stale; the server accepted it
      // Keep the checklist we hold (it may have changed while the request was in flight).
      setTask(task.name, (t) => ({ ...t, ...saved, checklist: t.checklist }));
      if (reverted_dependents.length) {
        const n = reverted_dependents.length;
        afterRevert(`${n} dependent task${n === 1 ? "" : "s"} moved back to In Progress because “${before.title}” was reopened`);
      } else if (statusChanged) {
        // Server values win; finishing the last milestone can also move the venture to Launched.
        void syncMilestones();
        syncStage();
      }
      // Server-side blocked state for this task and anything that depends on it.
      if (patch.dependencies)
        void executionService
          .getTasks({ venture: ventureId, offering })
          .then(({ tasks }) => setState((p) => ({ ...p, tasks: tasks.filter(keep) })))
          .catch(() => undefined);
    } catch (e) {
      if (!likelyRefused) {
        setState((p) => {
          const tasks = p.tasks.map((t) =>
            t.name === task.name ? { ...t, ...Object.fromEntries(Object.keys(local).map((k) => [k, before[k as keyof VentureTask]])) } : t,
          );
          // Put back the milestone values we replaced (only that milestone, so other changes survive).
          const old = milestonesBefore.find((m) => m.name === before.milestone);
          const milestones = statusChanged && old ? p.milestones.map((m) => (m.name === old.name ? old : m)) : p.milestones;
          return { ...p, tasks, milestones };
        });
      }
      throw e;
    }
  };

  /** Assign (student id) or unassign (null) a task; optimistic, rolls back on failure. */
  const assignTask = async (task: VentureTask, student: string | null) => {
    const before = current(task.name) ?? task;
    const name = student ? (assignable.find((m) => m.student === student)?.student_name ?? student) : null;
    setTask(task.name, (t) => ({ ...t, assigned_to: student, assigned_to_name: name }));
    try {
      const saved: Partial<VentureTask> & { reverted_dependents?: string[] } = await inOrder(task.name, () => executionService.updateTask(task.name, { assigned_to: student }));
      delete saved.reverted_dependents;
      setTask(task.name, (t) => ({ ...t, ...saved, assigned_to_name: saved.assigned_to_name ?? name, checklist: t.checklist }));
    } catch (e) {
      setTask(task.name, (t) => ({ ...t, assigned_to: before.assigned_to, assigned_to_name: before.assigned_to_name }));
      throw e;
    }
  };

  /** Move a card to another column (to the bottom of it). */
  const moveTask = (task: VentureTask, status: TaskStatus) => {
    if (task.status === status) return Promise.resolve();
    const order = state.tasks.filter((t) => t.status === status && t.name !== task.name).reduce((max, t) => Math.max(max, t.order_in_column + 1), 0);
    return updateTask(task, { status, order_in_column: order });
  };

  /** Optimistic; the task and its milestone's progress come back if the server refuses. */
  const deleteTask = async (task: VentureTask) => {
    const index = state.tasks.findIndex((t) => t.name === task.name);
    const removed = current(task.name) ?? task;
    const oldMilestone = state.milestones.find((m) => m.name === removed.milestone);
    setState((p) => {
      const tasks = p.tasks.filter((t) => t.name !== task.name);
      return { ...p, tasks, milestones: recomputeMilestone(removed.milestone, tasks, p.milestones) };
    });
    try {
      await inOrder(task.name, () => executionService.deleteTask(task.name));
    } catch (e) {
      setState((p) => {
        const tasks = [...p.tasks];
        tasks.splice(index < 0 ? tasks.length : index, 0, removed);
        const milestones = oldMilestone ? p.milestones.map((m) => (m.name === oldMilestone.name ? oldMilestone : m)) : p.milestones;
        return { ...p, tasks, milestones };
      });
      throw e;
    }
    void syncMilestones();
    syncStage();
  };

  /* ---------------- Checklist ---------------- */

  const setChecklist = (task: string, fn: (rows: VentureTaskChecklist[]) => VentureTaskChecklist[]) => setTask(task, (t) => ({ ...t, checklist: fn(t.checklist) }));

  const addChecklistItem = async (task: VentureTask, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const wasDone = (current(task.name) ?? task).status === "Done";
    const rows = await inOrder(task.name, () => executionService.addChecklistItem(task.name, clean));
    if (rows.length) setChecklist(task.name, () => rows);
    else await reload();
    // A new open subtask reopens a Done task (and may revert its dependents).
    if (wasDone) afterRevert(`“${task.title}” moved back to In Progress — it has a new open subtask`);
  };

  /** Toggle or rename a row optimistically; rolls back on failure. */
  const updateChecklistItem = async (task: VentureTask, row: VentureTaskChecklist, patch: { checklist_item?: string; is_completed?: 0 | 1 }) => {
    const put = (next: Partial<VentureTaskChecklist>) => setChecklist(task.name, (rows) => rows.map((r) => (r.name === row.name ? { ...r, ...next } : r)));
    const reopens = patch.is_completed === 0 && !!row.is_completed && (current(task.name) ?? task).status === "Done";
    put(patch);
    let res: ChecklistUpdateResult;
    try {
      res = await inOrder(task.name, () => executionService.updateChecklistItem({ task: task.name, checklist_id: row.name, ...patch }));
    } catch (e) {
      put({ checklist_item: row.checklist_item, is_completed: row.is_completed });
      throw e;
    }
    // Unticking a subtask reopens a Done task (and may revert its dependents).
    const n = res.reverted_dependents.length;
    if (n) afterRevert(`“${task.title}” moved back to In Progress — ${n} dependent task${n === 1 ? "" : "s"} also reopened`);
    else if (reopens || res.task_reopened) afterRevert(`“${task.title}” moved back to In Progress — a subtask was unticked`);
  };

  const deleteChecklistItem = async (task: VentureTask, row: VentureTaskChecklist) => {
    const index = (current(task.name)?.checklist ?? []).findIndex((r) => r.name === row.name);
    setChecklist(task.name, (rows) => rows.filter((r) => r.name !== row.name));
    try {
      await inOrder(task.name, () => executionService.deleteChecklistItem(task.name, row.name));
    } catch (e) {
      setChecklist(task.name, (rows) => {
        const next = [...rows];
        next.splice(index < 0 ? next.length : index, 0, row);
        return next;
      });
      throw e;
    }
  };

  const { milestones, tasks } = state;
  const stats = {
    milestonesDone: milestones.filter((m) => m.status === "Completed").length,
    milestonesTotal: milestones.length,
    tasksDone: tasks.filter((t) => t.status === "Done").length,
    tasksTotal: tasks.length,
    activeMilestone: milestones.find((m) => m.status === "In Progress") ?? null,
    /** A template has been applied once any non-custom milestone exists. */
    templateApplied: milestones.some((m) => !m.is_custom),
    /** Blueprint v2.1 roadmaps come with Business Gates. */
    hasGates: state.gates.length > 0,
  };

  return {
    ...state,
    assignable,
    stats,
    gateOf,
    retry,
    applyTemplate,
    submitGate,
    resubmitGate,
    markAlreadyDone,
    submitDeliverable,
    refreshAll,
    createMilestone,
    updateMilestone,
    deleteMilestone,
    createTask,
    updateTask,
    assignTask,
    moveTask,
    deleteTask,
    addChecklistItem,
    updateChecklistItem,
    deleteChecklistItem,
  };
}
