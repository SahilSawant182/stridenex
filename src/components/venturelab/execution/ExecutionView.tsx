"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  Building2,
  CheckCircle2,
  Eye,
  Columns3,
  Flag,
  List,
  ListChecks,
  ListPlus,
  Loader2,
  Map as MapIcon,
  Plus,
  Rocket,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import type {
  MilestoneStatus,
  TaskStatus,
  VentureMilestone,
  VentureTask,
} from "@/services/execution.services";
import { stageBadge } from "@/lib/venturelab/constants";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useVentureLab } from "../VentureLabProvider";
import { Badge, Card, EmptyState, Modal, VLButton } from "../shared/primitives";
import { errMsg, useExecution } from "./useExecution";
import ArchetypePicker from "./ArchetypePicker";
import { useVentureArchetypes } from "../shared/useVentureArchetypes";
import MilestoneStrip from "./MilestoneStrip";
import TaskKanbanBoard, { FilterSelect } from "./TaskKanbanBoard";
import { assigneeOptions } from "./assignee";
import TaskFormModal, { type TaskFormValues } from "./TaskFormModal";
import TaskDetailModal from "./TaskDetailModal";
import { useLocalFlag } from "../shared/useLocalFlag";
import MilestoneFormModal, {
  type MilestoneFormValues,
} from "./MilestoneFormModal";

export default function ExecutionView() {
  const { activeVenture } = useVentureLab();
  if (!activeVenture) return null;
  // Keyed so switching ventures loads that venture's own roadmap.
  return <ExecutionBody key={activeVenture.id} />;
}

function Metric({
  icon,
  label,
  value,
  sub,
  pct,
  tone,
  kpi,
  className,
}: {
  className?: string;
  icon: React.ReactNode;
  label: string;
  value: React.ReactNode;
  sub?: string;
  pct?: number;
  tone: string;
  kpi: string;
}) {
  return (
    <div
      data-kpi={kpi}
      className={cn(
        "flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-3.5 shadow-sm sm:p-4",
        className,
      )}
    >
      <div className="flex items-center gap-2">
        <span
          className={cn(
            "flex h-8 w-8 items-center justify-center rounded-xl",
            tone,
          )}
        >
          {icon}
        </span>
        <span className="min-w-0 text-[10px] font-bold uppercase leading-tight tracking-wide text-slate-500 sm:text-[11px]">
          {label}
        </span>
      </div>
      <div className="mt-2 min-w-0 text-xl font-extrabold leading-tight tracking-tight text-slate-900">
        {value}
      </div>
      {sub && (
        <p className="mt-0.5 line-clamp-2 text-xs font-medium text-slate-500">
          {sub}
        </p>
      )}
      {pct !== undefined && (
        <div
          className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100"
          role="progressbar"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#0f0fbd] to-indigo-500 transition-[width] duration-500"
            style={{ width: `${pct}%` }}
          />
        </div>
      )}
    </div>
  );
}

function ExecutionBody() {
  const { activeVenture, syncVenture, canEdit } = useVentureLab();
  const { currentUser } = useAuth();
  const venture = activeVenture!;
  const { showToast } = useToast();
  const x = useExecution(venture.id);
  // Solution types are needed straight away when the venture has no roadmap yet.
  const archetypes = useVentureArchetypes({
    auto: canEdit && !x.loading && !x.error && x.milestones.length === 0,
  });
  /** "" all · "__me" · "__none" unassigned · a student id. */
  const [assignee, setAssignee] = useState("");
  const [choice, setChoice] = useState<string | null>(null);

  const [filter, setFilter] = useState<string | null>(null);
  const [form, setForm] = useState<{ milestone?: VentureMilestone } | null>(
    null,
  );
  const [formKey, setFormKey] = useState(0);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [applyBusy, setApplyBusy] = useState(false);
  const [deleting, setDeleting] = useState<VentureMilestone | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [taskForm, setTaskForm] = useState<{
    key: number;
    status?: TaskStatus;
  } | null>(null);
  const [openTask, setOpenTask] = useState<string | null>(null);
  const [listView, setListView] = useLocalFlag(
    "stridenex:venturelab:tasks-list-view",
  );

  if (x.loading) {
    return (
      <div
        className="flex h-[50vh] items-center justify-center text-slate-500"
        role="status"
      >
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Loading
        your roadmap…
      </div>
    );
  }
  if (x.error) {
    return (
      <EmptyState
        icon={<AlertTriangle className="h-7 w-7" />}
        title="Couldn’t load the Execution Hub"
        body={x.error}
        action={
          <VLButton variant="accent" onClick={x.retry}>
            Try again
          </VLButton>
        }
      />
    );
  }

  const { stats } = x;
  const hasRoadmap = x.milestones.length > 0;
  const selected = filter
    ? (x.milestones.find((m) => m.name === filter) ?? null)
    : null;
  const me = currentUser
    ? x.assignable.find(
        (m) =>
          m.student_email.toLowerCase() === currentUser.toLowerCase() ||
          m.student === currentUser,
      )
    : undefined;
  const people = assigneeOptions(x.assignable, x.tasks);
  const assigneeOf = (t: VentureTask) =>
    assignee === ""
      ? true
      : assignee === "__none"
        ? !t.assigned_to
        : t.assigned_to === (assignee === "__me" ? me?.student : assignee);
  const shownTasks = x.tasks.filter(
    (t) => (!selected || t.milestone === selected.name) && assigneeOf(t),
  );
  const taskCounts = x.tasks.reduce<Record<string, number>>(
    (acc, t) =>
      t.milestone
        ? ((acc[t.milestone] = (acc[t.milestone] ?? 0) + 1), acc)
        : acc,
    {},
  );
  const nextSequence =
    x.milestones.reduce((max, m) => Math.max(max, m.sequence || 0), 0) + 1;
  const milestonePct = stats.milestonesTotal
    ? Math.round((stats.milestonesDone / stats.milestonesTotal) * 100)
    : 0;
  const taskPct = stats.tasksTotal
    ? Math.round((stats.tasksDone / stats.tasksTotal) * 100)
    : 0;

  const openForm = (milestone?: VentureMilestone) => {
    setFormKey((k) => k + 1);
    setForm({ milestone });
  };

  const openTaskForm = (status?: TaskStatus) =>
    setTaskForm({ key: Date.now(), status });

  const showAssignmentToast = (task: VentureTask, student: string) => {
    const assignee = x.assignable.find((member) => member.student === student);
    const assignedToSelf =
      me?.student === student ||
      (assignee?.student_email.toLowerCase() === currentUser?.toLowerCase());
    showToast(
      `“${task.title}” assigned to ${assignedToSelf ? "you" : assignee?.student_name ?? student}`,
      "success",
    );
  };

  const submitTask = async (v: TaskFormValues) => {
    const t = await x.createTask(v);
    setTaskForm(null);
    if (t.assigned_to) showAssignmentToast(t, t.assigned_to);
    else showToast(`Task “${t.title}” created`, "success");
  };

  const moveTask = (t: VentureTask, s: TaskStatus) =>
    x
      .moveTask(t, s)
      .then(() => s === "Done" && showToast(`“${t.title}” done ✓`, "success"))
      .catch((e) => showToast(`Couldn’t move the task: ${errMsg(e)}`, "error"));

  const detailTask = openTask
    ? x.tasks.find((t) => t.name === openTask)
    : undefined;

  const assignTask = async (student: string | null) => {
    if (!detailTask) return;
    await x.assignTask(detailTask, student);
    if (student) showAssignmentToast(detailTask, student);
  };

  // The student's pick, else the archetype already saved on the venture.
  const savedArchetype = archetypes.list.some(
    (a) => a.name === venture.archetype,
  )
    ? (venture.archetype ?? null)
    : null;
  const selectedArchetype = choice ?? savedArchetype;

  const openPicker = () => {
    archetypes.ensureLoaded();
    setPickerOpen(true);
  };

  const submitForm = async (v: MilestoneFormValues) => {
    if (form?.milestone) {
      await x.updateMilestone(form.milestone, v);
      showToast("Milestone updated", "success");
    } else {
      await x.createMilestone(v.title, v.target_date);
      showToast("Milestone added", "success");
    }
    setForm(null);
  };

  const setStatus = (m: VentureMilestone, s: MilestoneStatus) =>
    x
      .updateMilestone(m, { status: s })
      .then(() =>
        showToast(
          s === "Completed"
            ? `“${m.title}” completed 🎉`
            : `“${m.title}” is now ${s}`,
          "success",
        ),
      )
      .catch((e) =>
        showToast(`Couldn’t update the milestone: ${errMsg(e)}`, "error"),
      );

  const startExecution = async () => {
    if (!selectedArchetype || applyBusy) return;
    setApplyBusy(true);
    try {
      const res = await x.applyTemplate(selectedArchetype);
      showToast(
        `Roadmap ready: ${res.template || "your roadmap"} (${res.total_milestones} milestones, ${res.total_tasks} tasks)`,
        "success",
      );
      setPickerOpen(false);
      setFilter(null);
      // Pick up the venture's saved archetype and active template.
      void syncVenture(venture.id);
    } catch (e) {
      // Keep the selection so the student can retry.
      showToast(`Couldn’t start the execution process: ${errMsg(e)}`, "error");
    } finally {
      setApplyBusy(false);
    }
  };

  const archetypeChooser = (labelId: string) => (
    <div className="space-y-4">
      <h3 id={labelId} className="text-sm font-extrabold text-slate-900">
        What type of solution are you building?
      </h3>
      <ArchetypePicker
        labelledBy={labelId}
        status={archetypes.status === "idle" && archetypes.loading ? "loading" : archetypes.status}
        archetypes={archetypes.list}
        error={archetypes.error}
        value={selectedArchetype}
        onChange={setChoice}
        onRetry={archetypes.retry}
        disabled={applyBusy}
      />
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {!selectedArchetype && archetypes.status === "ready" && archetypes.list.length > 0 && (
          <p className="text-xs font-medium text-slate-500 sm:mr-auto">
            Pick the option closest to your idea. You can add your own milestones later.
          </p>
        )}
        <VLButton
          className="rounded-xl bg-gradient-to-r from-[#0f0fbd] to-[#4f46e5] px-5 shadow-md shadow-[#0f0fbd]/20 hover:opacity-95"
          onClick={() => void startExecution()}
          disabled={!selectedArchetype || applyBusy}
        >
          {applyBusy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Generating roadmap…
            </>
          ) : (
            <>
              Start Execution Process <ArrowRight className="h-4 w-4" aria-hidden />
            </>
          )}
        </VLButton>
      </div>
    </div>
  );

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await x.deleteMilestone(deleting);
      if (filter === deleting.name) setFilter(null);
      showToast("Milestone deleted", "success");
      setDeleting(null);
    } catch (e) {
      showToast(`Couldn’t delete the milestone: ${errMsg(e)}`, "error");
    } finally {
      setDeleteBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Top bar */}
      <Card className="relative overflow-hidden p-4 sm:p-5">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-16 -top-24 h-56 w-56 rounded-full bg-gradient-to-br from-[#0f0fbd]/10 via-fuchsia-400/10 to-orange-300/20 blur-2xl"
        />
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-[#0f0fbd]">
              <Rocket className="h-3.5 w-3.5" aria-hidden /> Execution Hub
            </p>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
              <h1 className="min-w-0 break-words text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[28px]">
                {venture.name}
              </h1>
              <Badge className={stageBadge(venture.stage)}>
                {venture.stage}
              </Badge>
            </div>
            {venture.description && (
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                {venture.description}
              </p>
            )}
          </div>
          {canEdit && (
            <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
              {hasRoadmap && (
                <VLButton
                  variant="outline"
                  className="rounded-xl"
                  onClick={openPicker}
                  disabled={stats.templateApplied}
                  title={
                    stats.templateApplied
                      ? "This venture's roadmap has already been generated"
                      : undefined
                  }
                >
                  {stats.templateApplied ? (
                    <CheckCircle2
                      className="h-4 w-4 text-emerald-600"
                      aria-hidden
                    />
                  ) : (
                    <MapIcon className="h-4 w-4" aria-hidden />
                  )}
                  {stats.templateApplied ? "Roadmap generated" : "Generate Roadmap"}
                </VLButton>
              )}
              <VLButton
                variant="outline"
                className="rounded-xl"
                onClick={() => openForm()}
              >
                <Plus className="h-4 w-4" aria-hidden /> Custom Milestone
              </VLButton>
              {hasRoadmap && (
                <VLButton
                  className="col-span-2 rounded-xl bg-gradient-to-r from-[#0f0fbd] to-[#4f46e5] shadow-md shadow-[#0f0fbd]/20 hover:opacity-95"
                  onClick={() => openTaskForm()}
                >
                  <ListPlus className="h-4 w-4" aria-hidden /> New Task
                </VLButton>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Metric
          kpi="milestones"
          icon={<Flag className="h-4 w-4" aria-hidden />}
          tone="bg-indigo-50 text-indigo-700"
          label="Milestone Progress"
          value={
            <span className="tabular-nums">
              {stats.milestonesDone}
              <span className="text-slate-400">/{stats.milestonesTotal}</span>
            </span>
          }
          sub={
            stats.milestonesTotal
              ? `${milestonePct}% of milestones completed`
              : "No milestones yet"
          }
          pct={milestonePct}
        />
        <Metric
          kpi="tasks"
          icon={<ListChecks className="h-4 w-4" aria-hidden />}
          tone="bg-emerald-50 text-emerald-700"
          label="Tasks Completed"
          value={
            <span className="tabular-nums">
              {stats.tasksDone}
              <span className="text-slate-400">/{stats.tasksTotal}</span>
            </span>
          }
          sub={stats.tasksTotal ? `${taskPct}% of tasks done` : "No tasks yet"}
          pct={taskPct}
        />
        <Metric
          kpi="active"
          className="col-span-2 sm:col-span-1"
          icon={<Target className="h-4 w-4" aria-hidden />}
          tone="bg-orange-50 text-orange-700"
          label="Active Milestone"
          value={
            <span className="line-clamp-2 text-base">
              {stats.activeMilestone
                ? stats.activeMilestone.title
                : "Nothing in progress"}
            </span>
          }
          sub={
            stats.activeMilestone
              ? `Milestone ${stats.activeMilestone.sequence} · ${stats.activeMilestone.completion_percent}% done`
              : hasRoadmap
                ? "Start a milestone to focus the team"
                : undefined
          }
        />
      </div>

      {!hasRoadmap && !canEdit ? (
        /* Viewer, no roadmap yet */
        <EmptyState
          icon={<Eye className="h-7 w-7" />}
          title="No roadmap yet"
          body={`The owner or an editor hasn’t started the execution roadmap for ${venture.name}. You’ll see milestones and tasks here once they do.`}
        />
      ) : !hasRoadmap ? (
        /* State A: no roadmap yet */
        <section
          aria-labelledby="vl-onboard"
          className="overflow-hidden rounded-2xl border border-indigo-100 bg-white shadow-sm"
        >
          <div className="flex flex-col gap-3 bg-gradient-to-r from-indigo-50 via-white to-orange-50 p-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex min-w-0 items-start gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0f0fbd] shadow-sm ring-1 ring-indigo-100">
                <Sparkles className="h-5 w-5" aria-hidden />
              </span>
              <div className="min-w-0">
                <h2
                  id="vl-onboard"
                  className="text-base font-extrabold text-slate-900 sm:text-lg"
                >
                  Initialize Your Execution Roadmap
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  We’ll automatically generate tailored milestones and starter
                  tasks for <strong className="text-slate-900">{venture.name}</strong>.
                </p>
                {venture.sector && (
                  <span
                    data-sector
                    className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-indigo-700 ring-1 ring-inset ring-indigo-200"
                  >
                    <Building2 className="h-3.5 w-3.5 shrink-0" aria-hidden />
                    <span className="truncate">{venture.sector}</span>
                  </span>
                )}
              </div>
            </div>
            <VLButton
              variant="ghost"
              size="sm"
              className="shrink-0 self-start rounded-xl"
              onClick={() => openForm()}
            >
              <Plus className="h-4 w-4" aria-hidden /> Start from scratch
            </VLButton>
          </div>
          <div className="border-t border-indigo-100 p-5">
            {archetypeChooser("vl-archetype-q")}
          </div>
        </section>
      ) : (
        /* State B: roadmap */
        <>
          <section aria-labelledby="vl-roadmap" className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <h2
                id="vl-roadmap"
                className="text-lg font-extrabold tracking-tight text-slate-900"
              >
                Roadmap
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Tap a milestone to filter its tasks
              </span>
            </div>
            <MilestoneStrip
              milestones={x.milestones}
              taskCounts={taskCounts}
              totalTasks={x.tasks.length}
              selected={filter}
              onSelect={setFilter}
              onStatus={(m, s) => void setStatus(m, s)}
              onEdit={(m) => openForm(m)}
              onDelete={setDeleting}
              readOnly={!canEdit}
            />
          </section>

          <section aria-labelledby="vl-board" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="vl-board"
                className="text-lg font-extrabold tracking-tight text-slate-900"
              >
                Task Board
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {listView ? null : selected ? (
                  <button
                    type="button"
                    onClick={() => setFilter(null)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#0f0fbd]/10 pl-3 pr-2 text-xs font-bold text-[#0f0fbd] transition hover:bg-[#0f0fbd]/15"
                    aria-label={`Clear filter: ${selected.title}`}
                  >
                    <span className="max-w-[220px] truncate">
                      M{selected.sequence} · {selected.title}
                    </span>
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-500">
                    All milestones · {x.tasks.length} tasks
                  </span>
                )}
                <div className="w-44" data-assignee-filter>
                  <FilterSelect
                    label="Assignee"
                    value={assignee}
                    onChange={setAssignee}
                  >
                    <option value="">All assignees</option>
                    {me && <option value="__me">Assigned to me</option>}
                    <option value="__none">Unassigned</option>
                    {people.map((p) => (
                      <option key={p.student} value={p.student}>
                        {p.label}
                      </option>
                    ))}
                  </FilterSelect>
                </div>
                <div
                  role="radiogroup"
                  aria-label="Task view"
                  className="inline-flex rounded-xl bg-slate-100 p-1"
                >
                  {(
                    [
                      [false, "Board", Columns3],
                      [true, "List", List],
                    ] as const
                  ).map(([isList, lbl, Icon]) => (
                    <button
                      key={lbl}
                      type="button"
                      role="radio"
                      aria-checked={listView === isList}
                      onClick={() => setListView(isList)}
                      className={cn(
                        "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition",
                        listView === isList
                          ? "bg-white text-slate-900 shadow-sm"
                          : "text-slate-500 hover:text-slate-800",
                      )}
                    >
                      <Icon className="h-3.5 w-3.5" aria-hidden /> {lbl}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <TaskKanbanBoard
              tasks={shownTasks}
              milestones={x.milestones}
              filteredBy={selected}
              view={listView ? "list" : "board"}
              onOpen={(t) => setOpenTask(t.name)}
              onMove={(t, s) => void moveTask(t, s)}
              onAdd={(s) => openTaskForm(s)}
              onMilestoneFilter={setFilter}
              readOnly={!canEdit}
            />
          </section>
        </>
      )}

      {taskForm && canEdit && (
        <TaskFormModal
          key={taskForm.key}
          open
          milestones={x.milestones}
          defaultMilestone={filter}
          defaultStatus={taskForm.status}
          assignable={x.assignable}
          onClose={() => setTaskForm(null)}
          onSubmit={submitTask}
        />
      )}

      {detailTask && (
        <TaskDetailModal
          key={detailTask.name}
          task={detailTask}
          milestone={x.milestones.find((m) => m.name === detailTask.milestone)}
          onClose={() => setOpenTask(null)}
          readOnly={!canEdit}
          assignees={people}
          actions={{
            onUpdate: (patch) => x.updateTask(detailTask, patch),
            onAssign: assignTask,
            onAddItem: (text) => x.addChecklistItem(detailTask, text),
            onUpdateItem: (row, patch) =>
              x.updateChecklistItem(detailTask, row, patch),
            onDeleteItem: (row) => x.deleteChecklistItem(detailTask, row),
            onDelete: () => x.deleteTask(detailTask),
          }}
        />
      )}

      {form && canEdit && (
        <MilestoneFormModal
          key={formKey}
          open
          milestone={form.milestone}
          nextSequence={nextSequence}
          onClose={() => setForm(null)}
          onSubmit={submitForm}
        />
      )}

      <Modal
        open={pickerOpen && canEdit}
        onOpenChange={(o) => !o && !applyBusy && setPickerOpen(false)}
        size="lg"
        title="Generate your roadmap"
        description={`We’ll add tailored milestones and starter tasks for ${venture.name}${venture.sector ? ` (${venture.sector})` : ""}. A venture's roadmap can be generated once.`}
      >
        {archetypeChooser("vl-archetype-q-modal")}
      </Modal>

      <Modal
        open={!!deleting}
        onOpenChange={(o) => !o && !deleteBusy && setDeleting(null)}
        size="sm"
        title="Delete this milestone?"
        description={
          deleting
            ? `“${deleting.title}” will be removed from your roadmap.`
            : undefined
        }
        footer={
          <>
            <VLButton
              variant="outline"
              onClick={() => setDeleting(null)}
              disabled={deleteBusy}
            >
              Cancel
            </VLButton>
            <VLButton
              variant="danger"
              onClick={() => void confirmDelete()}
              disabled={deleteBusy}
            >
              {deleteBusy && (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
              )}{" "}
              {deleteBusy ? "Deleting…" : "Delete"}
            </VLButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">
          {deleting && (taskCounts[deleting.name] ?? 0) > 0
            ? `Its ${taskCounts[deleting.name]} task(s) may be removed too. This can’t be undone.`
            : "This can’t be undone."}
        </p>
      </Modal>
    </div>
  );
}
