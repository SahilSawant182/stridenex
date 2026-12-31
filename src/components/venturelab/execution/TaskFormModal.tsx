"use client";

import { useState } from "react";
import { Loader2, Plus, X } from "lucide-react";
import {
  BUSINESS_LEVER_NAMES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type NewTaskPayload,
  type TaskPriority,
  type TaskStatus,
  type VentureMilestone,
  type VentureTask,
} from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { FieldLabel, Modal, VLButton, inputClass } from "../shared/primitives";
import type { AssignableMember } from "@/services/team.services";
import { PRIORITY_TONE } from "./TaskKanbanBoard";
import Prerequisites from "./prerequisites";
import { RANGE_ERROR, isBadRange } from "./dates";
import { milestoneLabel } from "./labels";

export type TaskFormValues = Omit<NewTaskPayload, "venture">;

/** Create a task. Mount it keyed so the fields reset each time it opens. */
export default function TaskFormModal({
  open,
  milestones,
  defaultMilestone,
  defaultStatus,
  defaultLever,
  assignable = [],
  allTasks = [],
  onClose,
  onSubmit,
}: {
  open: boolean;
  milestones: VentureMilestone[];
  /** Every task in the venture, for the prerequisite picker. */
  allTasks?: VentureTask[];
  /** Owner + accepted Editors — who the task can be assigned to. */
  assignable?: AssignableMember[];
  defaultMilestone?: string | null;
  defaultStatus?: TaskStatus;
  /** Pre-picked when the lever filter is on. */
  defaultLever?: string | null;
  onClose: () => void;
  onSubmit: (v: TaskFormValues) => Promise<void>;
}) {
  const [title, setTitle] = useState("");
  const [milestone, setMilestone] = useState(defaultMilestone ?? milestones.find((m) => m.status === "In Progress")?.name ?? milestones[0]?.name ?? "");
  const [status, setStatus] = useState<TaskStatus>(defaultStatus ?? "To Do");
  const [priority, setPriority] = useState<TaskPriority>("Medium");
  const [lever, setLever] = useState(defaultLever ?? "");
  const [due, setDue] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const badRange = isBadRange(startDate, endDate);
  const [assignee, setAssignee] = useState("");
  const [description, setDescription] = useState("");
  const [items, setItems] = useState<string[]>([]);
  const [deps, setDeps] = useState<string[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addItem = () => {
    const clean = draft.trim();
    if (!clean) return;
    setItems((xs) => [...xs, clean]);
    setDraft("");
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give the task a title.");
    if (!milestone) return setError("Pick the milestone this task belongs to.");
    if (badRange) return setError(RANGE_ERROR);
    setBusy(true);
    setError(null);
    try {
      const pending = draft.trim() ? [...items, draft.trim()] : items; // don't lose a typed-but-not-added subtask
      await onSubmit({
        title: title.trim(),
        milestone,
        status,
        priority,
        business_lever: lever || undefined,
        due_date: due || null,
        start_date: startDate || undefined,
        end_date: endDate || undefined,
        assigned_to: assignee || null,
        description: description.trim() || null,
        checklist: pending.length ? pending.map((checklist_item) => ({ checklist_item, is_completed: 0 })) : undefined,
        dependencies: deps.length ? deps.map((depends_on_task) => ({ depends_on_task, dependency_type: "Finish to Start" as const })) : undefined,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t create the task.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title="New task"
      description="Small, specific tasks are easier to finish. You can add subtasks too."
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-task-form" disabled={busy || badRange}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />} {busy ? "Creating…" : "Create task"}
          </VLButton>
        </>
      }
    >
      <form id="vl-task-form" onSubmit={submit} className="space-y-4">
        <div>
          <FieldLabel htmlFor="vl-task-title">Task title</FieldLabel>
          <input id="vl-task-title" autoFocus maxLength={140} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Interview 5 students about late-night rides" className={inputClass} />
        </div>

        <div>
          <FieldLabel htmlFor="vl-task-milestone">Milestone</FieldLabel>
          <select id="vl-task-milestone" value={milestone} onChange={(e) => setMilestone(e.target.value)} className={inputClass}>
            {milestones.map((m) => (
              <option key={m.name} value={m.name}>
                {milestoneLabel(m)}
              </option>
            ))}
          </select>
        </div>

        <div>
          <FieldLabel htmlFor="vl-task-assignee">Assign to</FieldLabel>
          <select id="vl-task-assignee" value={assignee} onChange={(e) => setAssignee(e.target.value)} className={inputClass}>
            <option value="">Unassigned</option>
            {assignable.map((m) => (
              <option key={m.student} value={m.student}>
                {m.student_name}
                {m.role_title ? ` (${m.role_title})` : ""}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-slate-500">Only the owner and editors can be assigned tasks.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <FieldLabel htmlFor="vl-task-status">Status</FieldLabel>
            <select id="vl-task-status" value={status} onChange={(e) => setStatus(e.target.value as TaskStatus)} className={inputClass}>
              {TASK_STATUSES.map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
          </div>
          <div>
            <FieldLabel htmlFor="vl-task-due">Due date (optional)</FieldLabel>
            <input id="vl-task-due" type="date" value={due} onChange={(e) => setDue(e.target.value)} className={inputClass} />
          </div>
        </div>

        <div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <FieldLabel htmlFor="vl-task-start">Start date (optional)</FieldLabel>
              <input id="vl-task-start" type="date" value={startDate} max={endDate || undefined} onChange={(e) => setStartDate(e.target.value)} className={inputClass} />
            </div>
            <div className="min-w-0">
              <FieldLabel htmlFor="vl-task-end">End date (optional)</FieldLabel>
              <input
                id="vl-task-end"
                type="date"
                value={endDate}
                min={startDate || undefined}
                onChange={(e) => setEndDate(e.target.value)}
                aria-invalid={badRange || undefined}
                aria-describedby={badRange ? "vl-task-range-err" : undefined}
                className={cn(inputClass, badRange && "border-red-300 focus:border-red-500 focus:ring-red-500/10")}
              />
            </div>
          </div>
          {badRange && (
            <p id="vl-task-range-err" data-range-error className="mt-1 text-xs font-medium text-red-700">
              {RANGE_ERROR}
            </p>
          )}
        </div>

        <fieldset>
          <legend className="mb-1.5 block text-sm font-semibold text-slate-800">Priority</legend>
          <div className="grid grid-cols-4 gap-1.5">
            {TASK_PRIORITIES.map((p) => (
              <label
                key={p}
                className={cn(
                  "flex min-h-10 cursor-pointer items-center justify-center rounded-xl text-xs font-bold ring-1 ring-inset transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0f0fbd]",
                  priority === p ? cn(PRIORITY_TONE[p], "ring-2 shadow-sm") : "bg-white text-slate-500 ring-slate-200 hover:bg-slate-50",
                )}
              >
                <input type="radio" name="vl-task-priority" value={p} checked={priority === p} onChange={() => setPriority(p)} className="sr-only" />
                {p}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="vl-task-lever" className="mb-1.5 block text-sm font-semibold text-slate-800">
            Business lever <span className="font-medium text-slate-400">(optional)</span>
          </label>
          <select id="vl-task-lever" value={lever} onChange={(e) => setLever(e.target.value)} className={inputClass}>
            <option value="">No lever</option>
            {BUSINESS_LEVER_NAMES.map((l) => (
              <option key={l}>{l}</option>
            ))}
          </select>
        </div>

        {allTasks.length > 0 && (
          <Prerequisites
            deps={deps.map((depends_on_task) => ({ depends_on_task }))}
            allTasks={allTasks}
            milestones={milestones}
            onAdd={(t) => setDeps((xs) => [...xs, t])}
            onRemove={(t) => setDeps((xs) => xs.filter((x) => x !== t))}
            busy={busy}
          />
        )}

        <div>
          <FieldLabel htmlFor="vl-task-desc">Description (optional)</FieldLabel>
          <textarea id="vl-task-desc" rows={3} maxLength={2000} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What does done look like?" className={cn(inputClass, "min-h-[84px] py-2")} />
        </div>

        <div>
          <FieldLabel htmlFor="vl-task-sub">Subtasks (optional)</FieldLabel>
          {items.length > 0 && (
            <ul className="mb-2 space-y-1.5">
              {items.map((it, i) => (
                <li key={`${it}-${i}`} className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-sm text-slate-800 ring-1 ring-inset ring-slate-100">
                  <span className="h-3.5 w-3.5 shrink-0 rounded border border-slate-300 bg-white" aria-hidden />
                  <span className="min-w-0 flex-1 break-words">{it}</span>
                  <button type="button" onClick={() => setItems((xs) => xs.filter((_, k) => k !== i))} aria-label={`Remove subtask ${it}`} className="flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-white hover:text-red-600">
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          )}
          <div className="flex gap-2">
            <input
              id="vl-task-sub"
              value={draft}
              maxLength={200}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  addItem();
                }
              }}
              placeholder="Add a subtask and press Enter…"
              className={inputClass}
            />
            <VLButton variant="outline" onClick={addItem} disabled={!draft.trim()} className="shrink-0">
              Add
            </VLButton>
          </div>
        </div>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
