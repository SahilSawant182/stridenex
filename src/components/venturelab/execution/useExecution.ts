"use client";

import { useEffect, useRef, useState } from "react";
import {
  executionService,
  type MilestoneStatus,
  type NewTaskPayload,
  type TaskPatch,
  type TaskStatus,
  type VentureTaskChecklist,
  type VentureMilestone,
  type VentureTask,
} from "@/services/execution.services";
import { teamService, type AssignableMember } from "@/services/team.services";

export const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

interface State {
  loading: boolean;
  error: string | null;
  milestones: VentureMilestone[];
  tasks: VentureTask[];
}

async function fetchAll(ventureId: string): Promise<State> {
  const [milestones, { tasks }] = await Promise.all([executionService.getMilestones(ventureId), executionService.getTasks({ venture: ventureId })]);
  return { loading: false, error: null, milestones, tasks };
}

/** Completion percentage implied by a status change (the backend doesn't derive it). */
function percentFor(status: MilestoneStatus, current: number): number | undefined {
  if (status === "Completed") return 100;
  if (status === "Pending") return 0;
  return current >= 100 ? 50 : undefined; // reopening a finished milestone
}

/** Execution Hub data for one venture. Mount it keyed by venture id. */
export function useExecution(ventureId: string) {
  const [state, setState] = useState<State>({ loading: true, error: null, milestones: [], tasks: [] });

  const reload = () => fetchAll(ventureId).then(setState);

  useEffect(() => {
    let live = true;
    fetchAll(ventureId)
      .then((s) => live && setState(s))
      .catch((e) => live && setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
    return () => {
      live = false;
    };
  }, [ventureId]);

  const retry = () => {
    setState((p) => ({ ...p, loading: true, error: null }));
    reload().catch((e) => setState((p) => ({ ...p, loading: false, error: errMsg(e) })));
  };

  /**
   * Start Execution Process: the backend picks the template from the venture's
   * sector + archetype and creates milestones and starter tasks; then reload both.
   */
  const applyTemplate = async (archetype?: string) => {
    const res = await executionService.applyRoadmapTemplate(ventureId, archetype);
    const next = await fetchAll(ventureId);
    setState(next);
    return {
      ...res,
      total_milestones: res.total_milestones || next.milestones.length,
      total_tasks: res.total_tasks || next.tasks.filter((t) => !t.is_custom).length,
    };
  };

  const createMilestone = async (title: string, targetDate: string) => {
    // Workaround: the backend's own max(sequence) lookup fails, so send the next number.
    const sequence = state.milestones.reduce((max, m) => Math.max(max, m.sequence || 0), 0) + 1;
    const m = await executionService.createMilestone({ venture: ventureId, title: title.trim(), target_date: targetDate, sequence });
    if (m.name) setState((p) => ({ ...p, milestones: [...p.milestones, m].sort((a, b) => a.sequence - b.sequence) }));
    else await reload();
  };

  /** Optimistic update; rolls back and rethrows if the server refuses. */
  const updateMilestone = async (m: VentureMilestone, patch: { title?: string; target_date?: string; status?: MilestoneStatus; completion_percent?: number }) => {
    const body = { ...patch };
    if (patch.status && patch.completion_percent === undefined) {
      const pct = percentFor(patch.status, m.completion_percent);
      if (pct !== undefined) body.completion_percent = pct;
    }
    const put = (next: Partial<VentureMilestone>) =>
      setState((p) => ({ ...p, milestones: p.milestones.map((x) => (x.name === m.name ? { ...x, ...next } : x)) }));
    put(body);
    try {
      const saved = await executionService.updateMilestone({ name: m.name, ...body });
      if (saved) put(saved);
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
      .getTasks({ venture: ventureId })
      .then(({ tasks }) => setState((p) => ({ ...p, tasks })))
      .catch(() => {});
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

  const setTask = (name: string, fn: (t: VentureTask) => VentureTask) =>
    setState((p) => ({ ...p, tasks: p.tasks.map((t) => (t.name === name ? fn(t) : t)) }));
  const current = (name: string) => state.tasks.find((t) => t.name === name);

  const createTask = async (payload: Omit<NewTaskPayload, "venture">) => {
    const status = payload.status ?? "Backlog";
    // New tasks go to the bottom of their column.
    const order = state.tasks.filter((t) => t.status === status).reduce((max, t) => Math.max(max, t.order_in_column + 1), 0);
    const t = await executionService.createTask({ ...payload, venture: ventureId, status, order_in_column: order });
    // Older responses may leave out the assignee's display name.
    if (t.assigned_to && !t.assigned_to_name) t.assigned_to_name = assignable.find((m) => m.student === t.assigned_to)?.student_name ?? null;
    if (t.name) setState((p) => ({ ...p, tasks: [...p.tasks, t] }));
    else await reload();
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

  /** Optimistic field update; rolls back and rethrows if the server refuses. */
  const updateTask = async (task: VentureTask, patch: TaskPatch) => {
    const before = current(task.name) ?? task;
    setTask(task.name, (t) => ({ ...t, ...patch }));
    try {
      const saved = await inOrder(task.name, () => executionService.updateTask(task.name, patch));
      // Keep the checklist we hold (it may have changed while the request was in flight).
      if (saved) setTask(task.name, (t) => ({ ...saved, checklist: t.checklist }));
    } catch (e) {
      setTask(task.name, (t) => ({ ...t, ...Object.fromEntries(Object.keys(patch).map((k) => [k, before[k as keyof VentureTask]])) }));
      throw e;
    }
  };

  /** Assign (student id) or unassign (null) a task; optimistic, rolls back on failure. */
  const assignTask = async (task: VentureTask, student: string | null) => {
    const before = current(task.name) ?? task;
    const name = student ? (assignable.find((m) => m.student === student)?.student_name ?? student) : null;
    setTask(task.name, (t) => ({ ...t, assigned_to: student, assigned_to_name: name }));
    try {
      const saved = await inOrder(task.name, () => executionService.updateTask(task.name, { assigned_to: student }));
      if (saved) setTask(task.name, (t) => ({ ...saved, assigned_to_name: saved.assigned_to_name ?? name, checklist: t.checklist }));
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

  const deleteTask = async (task: VentureTask) => {
    await inOrder(task.name, () => executionService.deleteTask(task.name));
    setState((p) => ({ ...p, tasks: p.tasks.filter((t) => t.name !== task.name) }));
  };

  /* ---------------- Checklist ---------------- */

  const setChecklist = (task: string, fn: (rows: VentureTaskChecklist[]) => VentureTaskChecklist[]) => setTask(task, (t) => ({ ...t, checklist: fn(t.checklist) }));

  const addChecklistItem = async (task: VentureTask, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    const rows = await inOrder(task.name, () => executionService.addChecklistItem(task.name, clean));
    if (rows.length) setChecklist(task.name, () => rows);
    else await reload();
  };

  /** Toggle or rename a row optimistically; rolls back on failure. */
  const updateChecklistItem = async (task: VentureTask, row: VentureTaskChecklist, patch: { checklist_item?: string; is_completed?: 0 | 1 }) => {
    const put = (next: Partial<VentureTaskChecklist>) => setChecklist(task.name, (rows) => rows.map((r) => (r.name === row.name ? { ...r, ...next } : r)));
    put(patch);
    try {
      await inOrder(task.name, () => executionService.updateChecklistItem({ task: task.name, checklist_id: row.name, ...patch }));
    } catch (e) {
      put({ checklist_item: row.checklist_item, is_completed: row.is_completed });
      throw e;
    }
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
  };

  return {
    ...state,
    assignable,
    stats,
    retry,
    applyTemplate,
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
