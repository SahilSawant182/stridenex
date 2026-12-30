"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowRight,
  ChartGantt,
  CheckCircle2,
  Link2,
  Eye,
  Columns3,
  Flag,
  List,
  ListChecks,
  ListPlus,
  Loader2,
  ShieldCheck,
  Map as MapIcon,
  Plus,
  Rocket,
  Sparkles,
  Target,
  X,
} from "lucide-react";
import {
  executionService,
  type BusinessGate,
  type Deliverable,
  type MilestoneStatus,
  type TaskStatus,
  type VentureMilestone,
  type VentureTask,
} from "@/services/execution.services";
import { offeringService, type VentureOffering } from "@/services/offering.services";
import { BUSINESS_LEVERS, stageBadge } from "@/lib/venturelab/constants";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { useAuth } from "@/context/AuthContext";
import { useVentureLab } from "../VentureLabProvider";
import { Badge, Card, EmptyState, Modal, VLButton } from "../shared/primitives";
import { errMsg, useExecution, type ExecScope } from "./useExecution";
import MilestoneStrip from "./MilestoneStrip";
import TaskKanbanBoard, { FilterSelect } from "./TaskKanbanBoard";
import { assigneeOptions } from "./assignee";
import TaskFormModal, { type TaskFormValues } from "./TaskFormModal";
import TaskDetailModal from "./TaskDetailModal";
import { useLocalChoice } from "../shared/useLocalFlag";
import TaskGanttChart from "./TaskGanttChart";
import OfferingSwitcher, { GENERAL } from "./OfferingSwitcher";
import { GatePanel, GateStepper, defaultGate } from "./gates";
import { LeverStrip } from "./levers";
import { DeliverableModal } from "./deliverables";
import BookMentorSlotModal from "./BookMentorSlotModal";
import { ReviewCommentsProvider } from "../review/ReviewCommentsProvider";
import { useReviewHistory } from "../review/useReviewHistory";
import type { ReviewBooking } from "@/services/ventureReview.services";
import ReuseMilestoneModal from "./ReuseMilestoneModal";

const TASK_VIEWS = ["board", "list", "gantt"] as const;
type TaskView = (typeof TASK_VIEWS)[number];
/** Earlier builds stored only a list/board flag under this key. */
const legacyView = (): TaskView | null => {
  try {
    const old = window.localStorage.getItem(
      "stridenex:venturelab:tasks-list-view",
    );
    return old === "1" ? "list" : old === "0" ? "board" : null;
  } catch {
    return null;
  }
};
import MilestoneFormModal, {
  type MilestoneFormValues,
} from "./MilestoneFormModal";
import { milestoneLabel } from "./labels";

export default function ExecutionView() {
  const { activeVenture } = useVentureLab();
  if (!activeVenture) return null;
  // Keyed so switching ventures loads that venture's own roadmap.
  return <ExecutionScope key={activeVenture.id} ventureId={activeVenture.id} />;
}

const scopeKey = (ventureId: string) => `stridenex:venturelab:exec-offering:${ventureId}`;

/**
 * Picks the roadmap to show: one per Venture Offering (Blueprint v2.1 is applied per
 * offering), the venture's general roadmap (rows without an offering), or — for ventures
 * without offerings — the venture's only roadmap, as before.
 */
function ExecutionScope({ ventureId }: { ventureId: string }) {
  const { canEdit } = useVentureLab();
  const [offerings, setOfferings] = useState<VentureOffering[] | null>(null);
  /** Offering ids (and GENERAL) that already have milestones. */
  const [started, setStarted] = useState<Set<string>>(new Set());
  const [choice, setChoice] = useState<string | null>(null);

  const probe = () =>
    executionService
      .getMilestones(ventureId)
      .then((ms) => {
        const next = new Set(ms.map((m) => m.offering ?? GENERAL));
        setStarted(next);
        return next;
      })
      .catch(() => new Set<string>());

  useEffect(() => {
    let live = true;
    Promise.all([offeringService.list(ventureId).catch(() => [] as VentureOffering[]), probe()]).then(([list, have]) => {
      if (!live) return;
      setOfferings(list);
      let saved: string | null = null;
      try {
        saved = window.localStorage.getItem(scopeKey(ventureId));
      } catch {
        /* private mode */
      }
      const valid = (k: string | null) => !!k && (list.some((o) => o.name === k) || (k === GENERAL && have.has(GENERAL)));
      setChoice(valid(saved) ? saved : (list.find((o) => have.has(o.name))?.name ?? (have.has(GENERAL) ? GENERAL : (list[0]?.name ?? null))));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ventureId]);

  if (!offerings) {
    return (
      <div className="flex h-[50vh] items-center justify-center text-slate-500" role="status">
        <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Loading your roadmap…
      </div>
    );
  }

  const pick = (k: string) => {
    setChoice(k);
    try {
      window.localStorage.setItem(scopeKey(ventureId), k);
    } catch {
      /* private mode */
    }
  };
  const scope: ExecScope = !offerings.length ? undefined : choice === GENERAL ? null : (choice ?? undefined);
  const offering = typeof scope === "string" ? offerings.find((o) => o.name === scope) : undefined;

  return (
    <div className="space-y-4">
      {offerings.length > 0 && (
        <div className="min-w-0">
          <p className="mb-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-slate-500">Product / service roadmap</p>
          <OfferingSwitcher offerings={offerings} selected={choice ?? ""} started={started} showGeneral={started.has(GENERAL)} onSelect={pick} />
        </div>
      )}
      <ReviewCommentsProvider ventureId={ventureId} canWrite={canEdit} offering={offering?.name}>
        <ExecutionBody key={`${ventureId}:${choice ?? ""}`} scope={scope} offering={offering} offerings={offerings} onRoadmapChanged={() => void probe()} />
      </ReviewCommentsProvider>
    </div>
  );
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

function ExecutionBody({
  scope,
  offering,
  offerings,
  onRoadmapChanged,
}: {
  scope: ExecScope;
  offering?: VentureOffering;
  offerings: VentureOffering[];
  /** A roadmap was started here: refresh the switcher's "Not started" marks. */
  onRoadmapChanged: () => void;
}) {
  const { activeVenture, syncVenture, canEdit } = useVentureLab();
  const { currentUser } = useAuth();
  const venture = activeVenture!;
  const { showToast } = useToast();
  const x = useExecution(venture.id, scope);
  const history = useReviewHistory(venture.id);
  /** The gate being booked, with the unpaid booking to continue, if any. */
  const [booking, setBooking] = useState<{ gate: BusinessGate; resume?: ReviewBooking } | null>(null);
  /** A gate id, "all" (every unlocked gate), or null = the default gate. */
  const [gateSel, setGateSel] = useState<string | null>(null);
  const [lever, setLever] = useState<string | null>(null);
  const [evidence, setEvidence] = useState<Deliverable | null>(null);
  const [reusing, setReusing] = useState<VentureMilestone | null>(null);

  // Tell the student when finishing work makes a gate ready for review.
  const gateStatuses = useRef<Map<string, string> | null>(null);
  useEffect(() => {
    if (x.loading) return;
    const prev = gateStatuses.current;
    gateStatuses.current = new Map(x.gates.map((g) => [g.name, g.status]));
    if (!prev) return;
    for (const g of x.gates) {
      if (g.status === "Eligible for Review" && prev.has(g.name) && prev.get(g.name) !== g.status) showToast(`${g.gate_code} is ready for review 🎉`, "success");
    }
  }, [x.loading, x.gates, showToast]);
  /** "" all · "__me" · "__none" unassigned · a student id. */
  const [assignee, setAssignee] = useState("");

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
  const [view, setView] = useLocalChoice<TaskView>(
    "stridenex:venturelab:tasks-view",
    TASK_VIEWS,
    "list",
    legacyView,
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
  const hasGates = x.gates.length > 0;
  const gateById = new Map(x.gates.map((g) => [g.name, g]));
  const gateCodes = Object.fromEntries(x.gates.map((g) => [g.name, g.gate_code]));
  const activeGate = gateSel ?? defaultGate(x.gates) ?? "all";
  const currentGate = activeGate === "all" ? null : (gateById.get(activeGate) ?? null);
  const unlocked = new Set(x.gates.filter((g) => g.status !== "Locked").map((g) => g.name));
  /** Rows of the selected gate, or of every unlocked gate (plus custom rows without a gate). */
  const inGate = (row: { gate?: string | null }) => !hasGates || (activeGate === "all" ? !row.gate || unlocked.has(row.gate) : row.gate === activeGate);
  const gateOrder = (row: { gate?: string | null }) => (row.gate ? (gateById.get(row.gate)?.sequence ?? 99) : 100);
  const viewMilestones = x.milestones.filter(inGate).sort((a, b) => gateOrder(a) - gateOrder(b) || a.sequence - b.sequence);
  const gateTasks = x.tasks.filter(inGate);
  const selectedRaw = filter ? (x.milestones.find((m) => m.name === filter) ?? null) : null;
  // A milestone filter from another gate doesn't apply here.
  const selected = selectedRaw && viewMilestones.some((m) => m.name === selectedRaw.name) ? selectedRaw : null;
  const scopedToOffering = typeof scope === "string";
  const canAddMilestone = canEdit;
  /** New custom milestones join the gate on screen (or the gate being worked on, in All view). */
  const milestoneGate = hasGates ? (currentGate?.name ?? defaultGate(x.gates) ?? undefined) : undefined;
  const canReuse = canEdit && scopedToOffering && offerings.length >= 2;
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
  const shownTasks = gateTasks.filter(
    (t) =>
      (!selected || t.milestone === selected.name) &&
      assigneeOf(t) &&
      (!lever || t.business_lever === lever),
  );
  const taskCounts = x.tasks.reduce<Record<string, number>>(
    (acc, t) =>
      t.milestone
        ? ((acc[t.milestone] = (acc[t.milestone] ?? 0) + 1), acc)
        : acc,
    {},
  );
  const doneCounts = x.tasks.reduce<Record<string, number>>(
    (acc, t) =>
      t.milestone && t.status === "Done"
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
      assignee?.student_email.toLowerCase() === currentUser?.toLowerCase();
    showToast(
      `“${task.title}” assigned to ${assignedToSelf ? "you" : (assignee?.student_name ?? student)}`,
      "success",
    );
  };

  const submitTask = async (v: TaskFormValues) => {
    const t = await x.createTask(v);
    setTaskForm(null);
    if (t.assigned_to) showAssignmentToast(t, t.assigned_to);
    else showToast(`Task “${t.title}” created`, "success");
  };

  // Guard rejections ("Blocked by incomplete prerequisite task(s): …", "Complete all 2
  // remaining subtask(s)…") are shown exactly as the backend words them.
  const moveTask = (t: VentureTask, s: TaskStatus) =>
    x
      .moveTask(t, s)
      .then(() => s === "Done" && showToast(`“${t.title}” done ✓`, "success"))
      .catch((e) => showToast(errMsg(e), "error"));

  const detailTask = openTask
    ? x.tasks.find((t) => t.name === openTask)
    : undefined;

  const assignTask = async (student: string | null) => {
    if (!detailTask) return;
    await x.assignTask(detailTask, student);
    if (student) showAssignmentToast(detailTask, student);
  };

  const submitForm = async (v: MilestoneFormValues) => {
    if (form?.milestone) {
      await x.updateMilestone(form.milestone, v);
      showToast("Milestone updated", "success");
    } else {
      await x.createMilestone(
        v.title,
        v.target_date,
        v.linked_bmc_blocks,
        milestoneGate,
      );
      const g = milestoneGate ? gateById.get(milestoneGate) : undefined;
      showToast(
        g ? `Milestone added to ${g.gate_code}` : "Milestone added",
        "success",
      );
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
      // e.g. "Complete all 3 remaining task(s) in this milestone before marking it Completed"
      .catch((e) => showToast(errMsg(e), "error"));

  const startExecution = async () => {
    if (applyBusy) return;
    setApplyBusy(true);
    try {
      const res = await x.applyTemplate();
      showToast(
        res.total_gates
          ? `Blueprint ready${offering ? ` for ${offering.offering_name}` : ""}: ${res.total_gates} gates, ${res.total_milestones} milestones, ${res.total_tasks} tasks`
          : `Roadmap ready: ${res.total_milestones} milestones, ${res.total_tasks} tasks`,
        "success",
      );
      setPickerOpen(false);
      setFilter(null);
      setGateSel(null);
      onRoadmapChanged();
      // Stage → Execution.
      void syncVenture(venture.id);
    } catch (e) {
      showToast(`Couldn’t start the execution process: ${errMsg(e)}`, "error");
    } finally {
      setApplyBusy(false);
    }
  };

  const leverChips = (
    <ol aria-label="The 6 business levers" className="flex flex-wrap gap-2">
      {BUSINESS_LEVERS.map((lever, i) => (
        <li
          key={lever}
          data-lever
          className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-xs font-bold text-slate-700 shadow-sm ring-1 ring-inset ring-indigo-100"
        >
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0f0fbd] text-[10px] font-extrabold text-white tabular-nums">
            {i + 1}
          </span>
          <span className="min-w-0 break-words">{lever}</span>
        </li>
      ))}
    </ol>
  );

  const startButton = (
    <VLButton
      data-start-execution
      className="w-full rounded-xl bg-gradient-to-r from-[#0f0fbd] to-[#4f46e5] px-5 shadow-md shadow-[#0f0fbd]/20 hover:opacity-95 sm:w-auto"
      onClick={() => void startExecution()}
      disabled={applyBusy}
    >
      {applyBusy ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Initializing
          roadmap…
        </>
      ) : (
        <>
          Start Execution Process <ArrowRight className="h-4 w-4" aria-hidden />
        </>
      )}
    </VLButton>
  );

  const selfApproveGate = async (g: BusinessGate) => {
    try {
      const res = await x.submitGate(g, "Self");
      const next = res.unlocked_next_gate ? gateById.get(res.unlocked_next_gate) : undefined;
      showToast(`${g.gate_code} approved${next ? ` — ${next.gate_code} unlocked` : ""} ✓`, "success");
      if (next) setGateSel(next.name);
    } catch (e) {
      showToast(errMsg(e), "error");
      throw e;
    }
  };

  const resubmitGate = async (g: BusinessGate) => {
    try {
      await x.resubmitGate(g);
      await history.reload();
      showToast(`${g.gate_code} sent back to your mentor`, "success");
    } catch (e) {
      showToast(errMsg(e), "error");
      throw e;
    }
  };

  /** Also after closing half-way: the slot may be reserved and waiting for payment. */
  const closeBooking = () => {
    setBooking(null);
    void history.reload();
  };

  const confirmReuse = async (m: VentureMilestone, from: { name: string; offering_name: string | null }, note: string) => {
    await x.markAlreadyDone(m, from.name, note);
    showToast(`“${m.milestone_code ?? m.title}” marked done — reused from ${from.offering_name ?? "another offering"}`, "success");
    setReusing(null);
  };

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
                  onClick={() => setPickerOpen(true)}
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
                  {stats.templateApplied
                    ? "Roadmap generated"
                    : "Generate Roadmap"}
                </VLButton>
              )}
              {canAddMilestone && (
                <VLButton
                  variant="outline"
                  className="rounded-xl"
                  onClick={() => openForm()}
                >
                  <Plus className="h-4 w-4" aria-hidden /> Custom Milestone
                </VLButton>
              )}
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
              ? `Milestone ${stats.activeMilestone.sequence} · ${Math.round(stats.activeMilestone.completion_percent)}% done`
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
          data-onboarding
          className="relative overflow-hidden rounded-2xl border border-indigo-100 bg-gradient-to-br from-indigo-50 via-white to-orange-50 p-5 shadow-sm sm:p-7"
        >
          <div
            aria-hidden
            className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-gradient-to-br from-[#0f0fbd]/10 to-fuchsia-300/10 blur-2xl"
          />
          <div className="relative flex items-start gap-3 sm:gap-4">
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white text-[#0f0fbd] shadow-sm ring-1 ring-indigo-100 sm:h-12 sm:w-12">
              <Sparkles className="h-5 w-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#0f0fbd]">
                {offering
                  ? `Start execution for ${offering.offering_name}`
                  : "Start Your Execution Roadmap"}
              </p>
              <h2
                id="vl-onboard"
                className="mt-0.5 text-lg font-extrabold tracking-tight text-slate-900 sm:text-xl"
              >
                Launch 24-Week Execution Blueprint (G1–G8 + Final Review)
              </h2>
              <p className="mt-1 max-w-2xl text-sm text-slate-600">
                9 Business Gates, 28 Canvas Milestones linked to your Business
                Model Canvas, and guided tasks across the 6 business levers.
                Finish a gate’s work, then submit it for review to unlock the
                next one.
              </p>
            </div>
          </div>
          <ol
            aria-label="Business gates"
            className="relative mt-5 flex flex-wrap gap-1.5"
          >
            {["G1", "G2", "G3", "G4", "G5", "G6", "G7", "G8", "FR"].map(
              (code, i) => (
                <li
                  key={code}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-extrabold ring-1 ring-inset",
                    i === 0
                      ? "bg-[#0f0fbd] text-white ring-[#0f0fbd]"
                      : "bg-white text-slate-600 ring-slate-200",
                  )}
                >
                  <ShieldCheck className="h-3 w-3" aria-hidden /> {code}
                </li>
              ),
            )}
          </ol>
          <div className="relative mt-3">{leverChips}</div>
          <p className="relative mt-4 inline-flex items-start gap-1.5 text-xs font-medium text-slate-500">
            <Link2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
            Each lever moves the canvas blocks it’s linked to. Starter tasks
            depend on each other across levers.
          </p>
          <div className="relative mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-between">
            {canAddMilestone ? (
              <VLButton
                variant="ghost"
                size="sm"
                className="rounded-xl"
                onClick={() => openForm()}
                disabled={applyBusy}
              >
                <Plus className="h-4 w-4" aria-hidden /> Start from scratch
                instead
              </VLButton>
            ) : (
              <span />
            )}
            {startButton}
          </div>
        </section>
      ) : (
        /* State B: roadmap */
        <>
          {hasGates && (
            <section aria-labelledby="vl-gates" className="space-y-3">
              <div className="flex items-end justify-between gap-2">
                <h2
                  id="vl-gates"
                  className="text-lg font-extrabold tracking-tight text-slate-900"
                >
                  Business Gates
                </h2>
                <span className="hidden text-xs font-semibold text-slate-500 sm:inline">
                  Approve a gate to unlock the next
                </span>
              </div>
              <GateStepper
                gates={x.gates}
                selected={activeGate}
                onSelect={(g) => {
                  setGateSel(g);
                  setFilter(null);
                }}
                onLocked={() =>
                  showToast(
                    "Complete and approve the previous Business Gate to unlock this gate",
                    "info",
                  )
                }
              />
              {currentGate && (
                <GatePanel
                  key={currentGate.name}
                  gate={currentGate}
                  readOnly={!canEdit}
                  reviews={{ ...history, bookings: history.bookings.filter((b) => gateById.has(b.gate)) }}
                  onEvidence={setEvidence}
                  onSelfApprove={() => selfApproveGate(currentGate)}
                  onBook={(resume) => setBooking({ gate: currentGate, resume })}
                  onResubmit={() => resubmitGate(currentGate)}
                />
              )}
            </section>
          )}

          <section aria-labelledby="vl-roadmap" className="space-y-3">
            <div className="flex items-end justify-between gap-2">
              <h2
                id="vl-roadmap"
                className="text-lg font-extrabold tracking-tight text-slate-900"
              >
                {hasGates
                  ? currentGate
                    ? `${currentGate.gate_code} Canvas Milestones`
                    : "Canvas Milestones"
                  : "Roadmap"}
              </h2>
              <span className="text-xs font-semibold text-slate-500">
                Tap a milestone to filter its tasks
              </span>
            </div>
            <MilestoneStrip
              milestones={viewMilestones}
              taskCounts={taskCounts}
              doneCounts={doneCounts}
              totalTasks={gateTasks.length}
              selected={selected?.name ?? null}
              onSelect={setFilter}
              onStatus={(m, s) => void setStatus(m, s)}
              onEdit={(m) => openForm(m)}
              onDelete={setDeleting}
              onReuse={canReuse ? setReusing : undefined}
              gateCodes={activeGate === "all" ? gateCodes : undefined}
              readOnly={!canEdit}
            />
          </section>

          <section aria-labelledby="vl-board" className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="vl-board"
                className="scroll-mt-20 text-lg font-extrabold tracking-tight text-slate-900"
              >
                Task Board
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                {view === "list" ? null : selected ? (
                  <button
                    type="button"
                    onClick={() => setFilter(null)}
                    className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-[#0f0fbd]/10 pl-3 pr-2 text-xs font-bold text-[#0f0fbd] transition hover:bg-[#0f0fbd]/15"
                    aria-label={`Clear filter: ${selected.title}`}
                  >
                    <span className="max-w-[220px] truncate">
                      {milestoneLabel(selected)}
                    </span>
                    <X className="h-3.5 w-3.5" aria-hidden />
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-slate-500">
                    {currentGate ? currentGate.gate_code : "All milestones"} ·{" "}
                    {gateTasks.length} tasks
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
                      ["board", "Board", Columns3],
                      ["list", "List", List],
                      ["gantt", "Gantt", ChartGantt],
                    ] as const
                  ).map(([v, lbl, Icon]) => (
                    <button
                      key={lbl}
                      type="button"
                      role="radio"
                      aria-checked={view === v}
                      data-task-view={v}
                      onClick={() => setView(v)}
                      className={cn(
                        "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-bold transition",
                        view === v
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
            {(hasGates || x.tasks.some((t) => t.business_lever)) && (
              <LeverStrip
                tasks={gateTasks}
                selected={lever}
                onSelect={setLever}
              />
            )}
            {view === "gantt" ? (
              <TaskGanttChart
                tasks={shownTasks}
                milestones={viewMilestones}
                ventureCreatedAt={venture.createdAt}
                onOpen={(t) => setOpenTask(t.name)}
                gateOf={x.gateOf}
              />
            ) : (
              <TaskKanbanBoard
                tasks={shownTasks}
                milestones={viewMilestones}
                filteredBy={selected}
                view={view}
                onOpen={(t) => setOpenTask(t.name)}
                onMove={(t, s) => void moveTask(t, s)}
                onAdd={(s) => openTaskForm(s)}
                onMilestoneFilter={setFilter}
                gateOf={x.gateOf}
                readOnly={!canEdit}
              />
            )}
          </section>
        </>
      )}

      {taskForm && canEdit && (
        <TaskFormModal
          key={taskForm.key}
          open
          milestones={viewMilestones.length ? viewMilestones : x.milestones}
          defaultMilestone={
            selected?.name ??
            viewMilestones.find((m) => m.status !== "Completed")?.name ??
            null
          }
          defaultStatus={taskForm.status}
          defaultLever={lever}
          assignable={x.assignable}
          allTasks={x.tasks}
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
          allTasks={x.tasks}
          milestones={x.milestones}
          gate={x.gateOf(detailTask)}
          gateCode={detailTask.gate ? gateCodes[detailTask.gate] : undefined}
          onOpenTask={(name) => setOpenTask(name)}
          actions={{
            onUpdate: (patch) => x.updateTask(detailTask, patch),
            onAssign: assignTask,
            onAddItem: (text) => x.addChecklistItem(detailTask, text),
            onUpdateItem: (row, patch) =>
              x.updateChecklistItem(detailTask, row, patch),
            onDeleteItem: (row) => x.deleteChecklistItem(detailTask, row),
            onDelete: () => x.deleteTask(detailTask),
            onSubmitEvidence: canEdit
              ? (d, input) => x.submitDeliverable(d, input)
              : undefined,
          }}
        />
      )}

      {evidence && canEdit && (
        <DeliverableModal
          key={evidence.name}
          deliverable={evidence}
          onClose={() => setEvidence(null)}
          onSubmit={(input) => x.submitDeliverable(evidence, input)}
        />
      )}

      {booking && canEdit && (
        <BookMentorSlotModal
          gate={booking.gate}
          resume={booking.resume}
          onClose={closeBooking}
          onBooked={({ mentorName, slot, meetingLink }) => {
            showToast(`${booking.gate.gate_code} review booked with ${mentorName} · ${slot}${meetingLink ? ". Join the Meet session from the gate panel." : ""}`, "success");
            closeBooking();
            void x.refreshAll();
          }}
        />
      )}

      {reusing && canReuse && (
        <ReuseMilestoneModal
          ventureId={venture.id}
          milestone={reusing}
          offerings={offerings}
          onClose={() => setReusing(null)}
          onConfirm={(from, note) => confirmReuse(reusing, from, note)}
        />
      )}

      {form && canEdit && (
        <MilestoneFormModal
          key={formKey}
          open
          milestone={form.milestone}
          nextSequence={nextSequence}
          taskCount={
            form.milestone ? (taskCounts[form.milestone.name] ?? 0) : 0
          }
          onClose={() => setForm(null)}
          onSubmit={submitForm}
        />
      )}

      <Modal
        open={pickerOpen && canEdit}
        onOpenChange={(o) => !o && !applyBusy && setPickerOpen(false)}
        size="lg"
        title="Launch 24-Week Execution Blueprint"
        description={`Adds the 9 Business Gates (G1–G8 + Final Review), their Canvas Milestones and lever-tagged tasks to ${offering?.offering_name ?? venture.name}, next to your own milestones. This can be done once.`}
      >
        <div className="space-y-5">
          {leverChips}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <VLButton
              variant="outline"
              className="rounded-xl"
              onClick={() => setPickerOpen(false)}
              disabled={applyBusy}
            >
              Cancel
            </VLButton>
            {startButton}
          </div>
        </div>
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
