"use client";

import { useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { Check, Eye, Flag, Hourglass, Loader2, Lock, Pencil, Plus, ShieldCheck, Target, Trash2, X } from "lucide-react";
import {
  BUSINESS_LEVER_NAMES,
  TASK_PRIORITIES,
  TASK_STATUSES,
  type TaskPatch,
  type DependencyInput,
  type Deliverable,
  type TaskStatus,
  type VentureMilestone,
  type VentureTask,
  type VentureTaskChecklist,
} from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { Modal, VLButton, inputClass } from "../shared/primitives";
import { PRIORITY_TONE, STATUS_TONE } from "./TaskKanbanBoard";
import { errMsg, type TaskGate } from "./useExecution";
import Prerequisites from "./prerequisites";
import { RANGE_ERROR, dueInfo, fmtDay, isBadRange } from "./dates";
import { AssigneeChip, type AssigneeOption } from "./assignee";
import { LeverTag } from "./levers";
import { DeliverableList, DeliverableModal, type EvidenceInput } from "./deliverables";
import ReviewCommentsThread from "../review/ReviewCommentsThread";
import { LmsResourceCards } from "./LmsResourceCards";
import { milestoneLabel } from "./labels";

export interface TaskDetailActions {
  onUpdate: (patch: TaskPatch) => Promise<void>;
  /** Assign to a student id, or null to unassign. */
  onAssign: (student: string | null) => Promise<void>;
  onAddItem: (text: string) => Promise<void>;
  onUpdateItem: (row: VentureTaskChecklist, patch: { checklist_item?: string; is_completed?: 0 | 1 }) => Promise<void>;
  onDeleteItem: (row: VentureTaskChecklist) => Promise<void>;
  onDelete: () => Promise<void>;
  /** Hand in evidence for one of the task's deliverables. */
  onSubmitEvidence?: (d: Deliverable, input: EvidenceInput) => Promise<unknown>;
}

const label = "text-[11px] font-bold uppercase tracking-wide text-slate-500";

/** Optional date with a clear (×) button; read-only text for Viewers. */
function DateField({
  id,
  title,
  value,
  min,
  max,
  readOnly,
  onChange,
}: {
  id: string;
  title: string;
  value: string | null;
  min?: string;
  max?: string;
  readOnly?: boolean;
  onChange: (v: string | null) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={readOnly ? undefined : id} className={label}>
        {title}
      </label>
      {readOnly ? (
        <p id={id} className="mt-1.5 flex min-h-11 items-center text-sm text-slate-700">
          {value ? fmtDay(value) : <span className="text-slate-400">—</span>}
        </p>
      ) : (
        <div className="mt-1.5 flex gap-1.5">
          <input id={id} type="date" value={value?.slice(0, 10) ?? ""} min={min} max={max} onChange={(e) => onChange(e.target.value || null)} className={cn(inputClass, "min-w-0")} />
          {value && (
            <button type="button" onClick={() => onChange(null)} aria-label={`Clear ${title.toLowerCase()}`} className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700">
              <X className="h-4 w-4" aria-hidden />
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function ChecklistRow({
  row,
  onUpdate,
  onDelete,
  readOnly,
}: {
  row: VentureTaskChecklist;
  onUpdate: TaskDetailActions["onUpdateItem"];
  onDelete: TaskDetailActions["onDeleteItem"];
  readOnly?: boolean;
}) {
  const { showToast } = useToast();
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(row.checklist_item);
  const cancelled = useRef(false); // Escape: the blur that follows must not save
  const done = !!row.is_completed;

  const startEdit = () => {
    cancelled.current = false;
    setEditing(true);
  };

  const save = () => {
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    const clean = text.trim();
    setEditing(false);
    if (!clean || clean === row.checklist_item) return setText(row.checklist_item);
    onUpdate(row, { checklist_item: clean }).catch((e) => {
      setText(row.checklist_item);
      showToast(`Couldn’t rename the subtask: ${errMsg(e)}`, "error");
    });
  };

  return (
    <li data-row={row.name} className="group/row flex min-h-11 items-center gap-2.5 rounded-xl px-2 transition hover:bg-slate-50">
      <input
        type="checkbox"
        checked={done}
        disabled={readOnly}
        onChange={() => onUpdate(row, { is_completed: done ? 0 : 1 }).catch((e) => showToast(`Couldn’t update the subtask: ${errMsg(e)}`, "error"))}
        aria-label={`${done ? "Mark not done" : "Mark done"}: ${row.checklist_item}`}
        className="h-5 w-5 shrink-0 cursor-pointer rounded-md accent-emerald-600 disabled:cursor-default"
      />
      {readOnly ? (
        <span className={cn("min-w-0 flex-1 break-words py-1 text-sm", done ? "text-slate-400 line-through decoration-slate-300" : "text-slate-800")}>{row.checklist_item}</span>
      ) : editing ? (
        <input
          autoFocus
          aria-label="Rename subtask"
          value={text}
          maxLength={200}
          onChange={(e) => setText(e.target.value)}
          onBlur={save}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              save();
            } else if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              cancelled.current = true;
              setText(row.checklist_item);
              setEditing(false);
            }
          }}
          className={cn(inputClass, "min-h-9 flex-1 py-1 text-sm")}
        />
      ) : (
        <button
          type="button"
          onClick={startEdit}
          className={cn("min-w-0 flex-1 break-words py-1 text-left text-sm transition", done ? "text-slate-400 line-through decoration-slate-300" : "text-slate-800 hover:text-[#0f0fbd]")}
        >
          {row.checklist_item}
        </button>
      )}
      {!editing && !readOnly && (
        <span className="flex shrink-0 sm:opacity-0 sm:transition-opacity sm:focus-within:opacity-100 sm:group-hover/row:opacity-100">
          <button type="button" onClick={startEdit} aria-label={`Rename ${row.checklist_item}`} className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-[#0f0fbd]">
            <Pencil className="h-3.5 w-3.5" aria-hidden />
          </button>
          <button
            type="button"
            onClick={() => onDelete(row).catch((e) => showToast(`Couldn’t delete the subtask: ${errMsg(e)}`, "error"))}
            aria-label={`Delete subtask ${row.checklist_item}`}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-white hover:text-red-600"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden />
          </button>
        </span>
      )}
    </li>
  );
}

/** Slide-over (desktop) / full-screen (mobile) task editor. Mount keyed by task name. */
export default function TaskDetailModal({
  task,
  milestone,
  onClose,
  actions,
  assignees = [],
  allTasks = [],
  milestones = [],
  gate,
  gateCode,
  onOpenTask,
  readOnly = false,
}: {
  task: VentureTask;
  milestone?: VentureMilestone;
  onClose: () => void;
  actions: TaskDetailActions;
  /** Every task in the venture / every milestone, for the prerequisite chips and picker. */
  allTasks?: VentureTask[];
  milestones?: VentureMilestone[];
  /** Open prerequisites / subtasks standing between this task and Done. */
  gate?: TaskGate;
  /** Business Gate code (G1…) of a gate-level task, shown in place of a milestone. */
  gateCode?: string;
  /** Open another task (a prerequisite) in this drawer. */
  onOpenTask?: (name: string) => void;
  /** Who the task can be assigned to (Owner + accepted Editors). */
  assignees?: AssigneeOption[];
  /** Viewers see everything but can't change it. */
  readOnly?: boolean;
}) {
  const { showToast } = useToast();
  const [title, setTitle] = useState(task.title);
  const [desc, setDesc] = useState(task.description ?? "");
  const [descSaving, setDescSaving] = useState(false);
  const [newItem, setNewItem] = useState("");
  const [adding, setAdding] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [depsBusy, setDepsBusy] = useState(false);
  const [evidenceFor, setEvidenceFor] = useState<Deliverable | null>(null);
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const done = task.checklist.filter((c) => c.is_completed).length;
  const total = task.checklist.length;
  const pct = total ? Math.round((done / total) * 100) : 0;
  const due = dueInfo(task.due_date, task.status === "Done");
  const descDirty = desc.trim() !== (task.description ?? "").trim();

  const assign = (student: string) =>
    actions.onAssign(student || null).catch((e) => showToast(`Couldn’t change the assignee: ${errMsg(e)}`, "error"));

  const update = (patch: TaskPatch, what: string) => actions.onUpdate(patch).catch((e) => showToast(`Couldn’t update the ${what}: ${errMsg(e)}`, "error"));

  /**
   * Start / end save on change. An end before the start is refused here (the input is
   * bound to the task, so it snaps back); the backend's own refusal rolls back the same way.
   * Cleared dates go out as "" (see executionService.updateTask).
   */
  const setDate = (field: "start_date" | "end_date", value: string | null) => {
    const start = field === "start_date" ? value : task.start_date;
    const end = field === "end_date" ? value : task.end_date;
    if (isBadRange(start, end)) return showToast(RANGE_ERROR, "error");
    return actions.onUpdate({ [field]: value }).catch((e) => showToast(errMsg(e), "error"));
  };

  // Guard rejections are worded by the backend; show them as they are.
  const setStatus = (status: TaskStatus) => actions.onUpdate({ status }).catch((e) => showToast(errMsg(e), "error"));

  /** The full list replaces the old one; a cycle is rejected ("Circular task dependency detected"). */
  const saveDeps = async (next: DependencyInput[]) => {
    setDepsBusy(true);
    try {
      await actions.onUpdate({ dependencies: next });
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      setDepsBusy(false);
    }
  };
  const currentDeps = (): DependencyInput[] =>
    task.dependencies.map((d) => ({ depends_on_task: d.depends_on_task, ...(d.dependency_type ? { dependency_type: d.dependency_type } : {}) }));

  const saveTitle = () => {
    const clean = title.trim();
    if (!clean) return setTitle(task.title);
    if (clean === task.title) return;
    actions.onUpdate({ title: clean }).catch((e) => {
      setTitle(task.title);
      showToast(`Couldn’t rename the task: ${errMsg(e)}`, "error");
    });
  };

  const saveDesc = async () => {
    setDescSaving(true);
    try {
      await actions.onUpdate({ description: desc.trim() || null });
      showToast("Description saved", "success");
    } catch (e) {
      showToast(`Couldn’t save the description: ${errMsg(e)}`, "error");
    } finally {
      setDescSaving(false);
    }
  };

  const addItem = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = newItem.trim();
    if (!clean || adding) return;
    setAdding(true);
    try {
      await actions.onAddItem(clean);
      setNewItem("");
    } catch (err) {
      showToast(`Couldn’t add the subtask: ${errMsg(err)}`, "error");
    } finally {
      setAdding(false);
    }
  };

  const removeTask = async () => {
    setDeleting(true);
    try {
      await actions.onDelete();
      showToast(`Deleted “${task.title}”`, "success");
      setConfirmDelete(false);
      onClose();
    } catch (e) {
      showToast(`Couldn’t delete the task: ${errMsg(e)}`, "error");
      setDeleting(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(o) => !o && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="vl-fade-in fixed inset-0 z-[80] bg-slate-900/40 backdrop-blur-[2px]" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onEscapeKeyDown={(e) => {
            // Radix sees Escape before the field does. While an edit is in progress, Escape
            // should undo that edit (the field's own handler) instead of closing the drawer.
            const el = document.activeElement;
            const editingTitle = el?.id === "vl-td-title" && title !== task.title;
            const renaming = el?.getAttribute("aria-label") === "Rename subtask";
            if (editingTitle || renaming) e.preventDefault();
          }}
          className="vl-slide-in-right fixed inset-0 z-[81] flex flex-col bg-white shadow-2xl focus:outline-none md:inset-y-0 md:left-auto md:right-0 md:w-[min(560px,100vw)] md:rounded-l-3xl"
        >
          {/* Header */}
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-3 sm:px-6">
            <span className={cn("h-2.5 w-2.5 rounded-full", STATUS_TONE[task.status].dot)} aria-hidden />
            <span className="text-xs font-bold text-slate-600">{task.status}</span>
            {task.activity_code && <span data-activity-code className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-bold text-slate-600">{task.activity_code}</span>}
            {task.is_custom ? (
              <span className="rounded-full bg-orange-50 px-2 py-0.5 text-[10px] font-bold text-orange-700 ring-1 ring-inset ring-orange-200">Custom</span>
            ) : (
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200">Template</span>
            )}
            <Dialog.Close asChild>
              <button type="button" aria-label="Close task" className="ml-auto flex h-10 w-10 items-center justify-center rounded-xl text-slate-500 transition hover:bg-slate-100 hover:text-slate-900">
                <X className="h-5 w-5" aria-hidden />
              </button>
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto px-4 py-5 sm:px-6">
            {/* Title */}
            <div>
              <Dialog.Title className="sr-only">Task details</Dialog.Title>
              <label htmlFor="vl-td-title" className="sr-only">
                Task title
              </label>
              <textarea
                id="vl-td-title"
                ref={titleRef}
                rows={2}
                value={title}
                readOnly={readOnly}
                maxLength={140}
                onChange={(e) => setTitle(e.target.value.replace(/\n/g, " "))}
                onBlur={saveTitle}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    titleRef.current?.blur();
                  } else if (e.key === "Escape" && title !== task.title) {
                    e.preventDefault();
                    e.stopPropagation();
                    setTitle(task.title);
                  }
                }}
                className={cn(
                  "-mx-2 block w-[calc(100%+16px)] resize-none rounded-xl border border-transparent px-2 py-1 text-xl font-extrabold leading-snug tracking-tight text-slate-900 transition focus:outline-none sm:text-2xl",
                  !readOnly && "hover:border-slate-200 focus:border-[#0f0fbd] focus:ring-4 focus:ring-[#0f0fbd]/10",
                )}
              />
              {milestone ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Flag className="h-3.5 w-3.5" aria-hidden /> {milestoneLabel(milestone)}
                </p>
              ) : task.task_scope === "Gate" ? (
                <p className="mt-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Gate task{gateCode ? ` · ${gateCode}` : ""}
                </p>
              ) : null}
              {task.expected_output && (
                <div data-expected-output className="mt-3 flex items-start gap-2 rounded-xl bg-indigo-50/60 p-3 ring-1 ring-inset ring-indigo-100">
                  <Target className="mt-0.5 h-4 w-4 shrink-0 text-[#0f0fbd]" aria-hidden />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-wide text-[#0f0fbd]">Expected output</p>
                    <p className="mt-0.5 break-words text-sm text-slate-700">{task.expected_output}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Metadata */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="vl-td-status" className={label}>
                  Status
                </label>
                <select id="vl-td-status" value={task.status} disabled={readOnly} onChange={(e) => void setStatus(e.target.value as TaskStatus)} className={cn(inputClass, "mt-1.5")}>
                  {TASK_STATUSES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
                {task.status !== "Done" && gate && (gate.blockers.length > 0 || gate.openSubtasks > 0) && (
                  <p data-gate-hint className="mt-1.5 flex items-start gap-1.5 text-[11px] font-semibold text-amber-800">
                    {gate.blockers.length ? <Lock className="mt-px h-3 w-3 shrink-0" aria-hidden /> : <Hourglass className="mt-px h-3 w-3 shrink-0" aria-hidden />}
                    <span>
                      Can’t be Done yet:
                      {gate.blockers.length > 0 && ` ${gate.blockers.length} prerequisite${gate.blockers.length === 1 ? "" : "s"} open`}
                      {gate.blockers.length > 0 && gate.openSubtasks > 0 && " ·"}
                      {gate.openSubtasks > 0 && ` ${gate.openSubtasks} subtask${gate.openSubtasks === 1 ? "" : "s"} left`}
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="vl-td-due" className={label}>
                  Due date
                </label>
                <div className="mt-1.5 flex gap-1.5">
                  <input id="vl-td-due" type="date" value={task.due_date?.slice(0, 10) ?? ""} disabled={readOnly} onChange={(e) => void update({ due_date: e.target.value || null }, "due date")} className={inputClass} />
                  {task.due_date && !readOnly && (
                    <button type="button" onClick={() => void update({ due_date: null }, "due date")} aria-label="Clear due date" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-400 hover:text-slate-700">
                      <X className="h-4 w-4" aria-hidden />
                    </button>
                  )}
                </div>
                {task.due_date && <p className={cn("mt-1 text-[11px] font-semibold", due.tone)}>{due.overdue ? "Overdue" : due.label}</p>}
              </div>
              <div className="grid grid-cols-1 gap-4 sm:col-span-2 sm:grid-cols-2" data-date-range>
                <DateField id="vl-td-start" title="Start date" value={task.start_date} max={task.end_date?.slice(0, 10)} readOnly={readOnly} onChange={(v) => void setDate("start_date", v)} />
                <DateField id="vl-td-end" title="End date" value={task.end_date} min={task.start_date?.slice(0, 10)} readOnly={readOnly} onChange={(v) => void setDate("end_date", v)} />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="vl-td-assignee" className={label}>
                  Assigned to
                </label>
                {readOnly ? (
                  <p className="mt-1.5 flex min-h-11 items-center text-sm text-slate-700">
                    {task.assigned_to ? <AssigneeChip task={task} className="text-sm" /> : <span className="text-slate-400">Unassigned</span>}
                  </p>
                ) : (
                  <select id="vl-td-assignee" value={task.assigned_to ?? ""} onChange={(e) => void assign(e.target.value)} className={cn(inputClass, "mt-1.5")}>
                    <option value="">Unassigned</option>
                    {assignees.map((o) => (
                      <option key={o.student} value={o.student} disabled={!o.assignable}>
                        {o.label}
                        {o.assignable ? "" : " — can no longer be assigned"}
                      </option>
                    ))}
                  </select>
                )}
              </div>
              <fieldset className="sm:col-span-2" disabled={readOnly}>
                <legend className={label}>Priority</legend>
                <div className="mt-1.5 grid grid-cols-4 gap-1.5">
                  {TASK_PRIORITIES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      aria-pressed={task.priority === p}
                      onClick={() => task.priority !== p && void update({ priority: p }, "priority")}
                      className={cn(
                        "min-h-10 rounded-xl text-xs font-bold ring-1 ring-inset transition active:scale-95",
                        task.priority === p ? cn(PRIORITY_TONE[p], "ring-2 shadow-sm") : "bg-white text-slate-500 ring-slate-200 enabled:hover:bg-slate-50",
                        "disabled:cursor-default disabled:active:scale-100",
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </fieldset>
              <div className="sm:col-span-2">
                <label htmlFor={readOnly ? undefined : "vl-td-lever"} className={label}>
                  Business lever
                </label>
                {readOnly ? (
                  <p className="mt-1.5 flex min-h-11 items-center text-sm text-slate-700">
                    {task.business_lever ? <LeverTag lever={task.business_lever} className="text-xs" /> : <span className="text-slate-400">—</span>}
                  </p>
                ) : (
                  <select id="vl-td-lever" value={task.business_lever ?? ""} onChange={(e) => void update({ business_lever: e.target.value || null }, "business lever")} className={cn(inputClass, "mt-1.5")}>
                    <option value="">No lever</option>
                    {BUSINESS_LEVER_NAMES.map((l) => (
                      <option key={l}>{l}</option>
                    ))}
                    {task.business_lever && !(BUSINESS_LEVER_NAMES as readonly string[]).includes(task.business_lever) && <option>{task.business_lever}</option>}
                  </select>
                )}
              </div>
            </div>

            {/* Deliverables */}
            {task.deliverables && task.deliverables.length > 0 && (
              <section aria-labelledby="vl-td-deliv" data-task-deliverables>
                <h3 id="vl-td-deliv" className={label}>
                  Deliverables
                </h3>
                <div className="mt-2">
                  <DeliverableList deliverables={task.deliverables} readOnly={readOnly || !actions.onSubmitEvidence} onSubmit={setEvidenceFor} compact />
                </div>
              </section>
            )}

            <ReviewCommentsThread entityType="Task" entityId={task.name} title={task.title} />

            {/* Recommended learning */}
            {task.recommended_resources && task.recommended_resources.length > 0 && (
              <section aria-labelledby="vl-td-learn">
                <h3 id="vl-td-learn" className={label}>
                  Recommended learning
                </h3>
                <LmsResourceCards resources={task.recommended_resources} variant="stack" className="mt-2" />
              </section>
            )}

            {/* Prerequisites */}
            <Prerequisites
              self={task.name}
              deps={task.dependencies}
              allTasks={allTasks}
              milestones={milestones}
              onAdd={(name) => void saveDeps([...currentDeps(), { depends_on_task: name, dependency_type: "Finish to Start" }])}
              onRemove={(name) => void saveDeps(currentDeps().filter((d) => d.depends_on_task !== name))}
              onOpen={onOpenTask}
              readOnly={readOnly}
              busy={depsBusy}
            />

            {/* Description */}
            <div>
              <label htmlFor="vl-td-desc" className={label}>
                Description
              </label>
              <textarea
                id="vl-td-desc"
                rows={4}
                maxLength={2000}
                value={desc}
                readOnly={readOnly}
                onChange={(e) => setDesc(e.target.value)}
                placeholder={readOnly ? "No description" : "Add details, links or what “done” looks like…"}
                className={cn(inputClass, "mt-1.5 min-h-[100px] py-2")}
              />
              {descDirty && (
                <div className="mt-2 flex justify-end gap-2">
                  <VLButton size="sm" variant="ghost" onClick={() => setDesc(task.description ?? "")} disabled={descSaving}>
                    Cancel
                  </VLButton>
                  <VLButton size="sm" onClick={() => void saveDesc()} disabled={descSaving}>
                    {descSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden />} Save description
                  </VLButton>
                </div>
              )}
            </div>

            {/* Checklist */}
            <section aria-labelledby="vl-td-check">
              <div className="flex items-baseline justify-between gap-2">
                <h3 id="vl-td-check" className={label}>
                  Subtasks
                </h3>
                <span data-progress className="text-xs font-semibold text-slate-600 tabular-nums">
                  {total ? `${done} of ${total} completed (${pct}%)` : "No subtasks yet"}
                </span>
              </div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Subtasks completed" aria-valuemin={0} aria-valuemax={100} aria-valuenow={pct}>
                <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-teal-500 transition-[width] duration-500" style={{ width: `${pct}%` }} />
              </div>
              {total > 0 && (
                <ul className="mt-2 space-y-0.5">
                  {task.checklist.map((row) => (
                    <ChecklistRow key={row.name} row={row} onUpdate={actions.onUpdateItem} onDelete={actions.onDeleteItem} readOnly={readOnly} />
                  ))}
                </ul>
              )}
              {!readOnly && (
                <form onSubmit={addItem} className="mt-2 flex gap-2">
                  <label htmlFor="vl-td-new" className="sr-only">
                    New subtask
                  </label>
                  <input id="vl-td-new" value={newItem} maxLength={200} onChange={(e) => setNewItem(e.target.value)} placeholder="Add a subtask and press Enter…" className={inputClass} />
                  <VLButton type="submit" variant="outline" disabled={!newItem.trim() || adding} className="shrink-0">
                    {adding ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Plus className="h-4 w-4" aria-hidden />} Add
                  </VLButton>
                </form>
              )}
            </section>
          </div>

          {/* Footer */}
          <div className="flex items-center justify-between gap-3 border-t border-slate-100 px-4 py-3 sm:px-6">
            {readOnly ? (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Eye className="h-3.5 w-3.5" aria-hidden /> View only
              </p>
            ) : task.is_custom ? (
              <VLButton variant="outline" onClick={() => setConfirmDelete(true)} className="border-red-200 text-red-700 hover:border-red-300 hover:bg-red-50">
                <Trash2 className="h-4 w-4" aria-hidden /> Delete Task
              </VLButton>
            ) : (
              <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
                <Lock className="h-3.5 w-3.5" aria-hidden /> Template tasks cannot be deleted
              </p>
            )}
            <Dialog.Close asChild>
              <VLButton>
                <Check className="h-4 w-4" aria-hidden /> Done
              </VLButton>
            </Dialog.Close>
          </div>
        </Dialog.Content>
      </Dialog.Portal>

      {evidenceFor && actions.onSubmitEvidence && (
        <DeliverableModal key={evidenceFor.name} deliverable={evidenceFor} onClose={() => setEvidenceFor(null)} onSubmit={(input) => actions.onSubmitEvidence!(evidenceFor, input)} />
      )}

      <Modal
        open={confirmDelete}
        onOpenChange={(o) => !o && !deleting && setConfirmDelete(false)}
        size="sm"
        title="Delete this task?"
        description={`“${task.title}”${total ? ` and its ${total} subtask${total === 1 ? "" : "s"}` : ""} will be removed. This can’t be undone.`}
        footer={
          <>
            <VLButton variant="outline" onClick={() => setConfirmDelete(false)} disabled={deleting}>
              Cancel
            </VLButton>
            <VLButton variant="danger" onClick={() => void removeTask()} disabled={deleting}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />} {deleting ? "Deleting…" : "Delete"}
            </VLButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">Custom tasks can be deleted; template tasks stay on the roadmap.</p>
      </Modal>
    </Dialog.Root>
  );
}
