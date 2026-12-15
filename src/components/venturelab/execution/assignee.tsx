"use client";

import { UserRound } from "lucide-react";
import type { AssignableMember } from "@/services/team.services";
import type { VentureTask } from "@/services/execution.services";
import { initials } from "@/lib/venturelab/utils";
import { cn } from "@/lib/utils";

export interface AssigneeOption {
  student: string;
  label: string;
  /** False for someone still assigned to a task who can no longer be picked (e.g. now a Viewer). */
  assignable: boolean;
}

/** Owner + accepted Editors, plus anyone still assigned to a task (so their name still shows). */
export function assigneeOptions(assignable: AssignableMember[], tasks: VentureTask[] = []): AssigneeOption[] {
  const out: AssigneeOption[] = assignable.map((m) => ({
    student: m.student,
    label: m.role_title ? `${m.student_name} (${m.role_title})` : m.student_name,
    assignable: true,
  }));
  for (const t of tasks) {
    if (t.assigned_to && !out.some((o) => o.student === t.assigned_to)) {
      out.push({ student: t.assigned_to, label: t.assigned_to_name || t.assigned_to, assignable: false });
    }
  }
  return out;
}

/** Compact initials + name chip for cards and list rows. */
export function AssigneeChip({ task, className, withName = true }: { task: VentureTask; className?: string; withName?: boolean }) {
  if (!task.assigned_to) return null;
  const name = task.assigned_to_name || task.assigned_to;
  return (
    <span data-assignee={task.assigned_to} title={`Assigned to ${name}`} className={cn("inline-flex min-w-0 max-w-full items-center gap-1.5 text-[11px] font-semibold text-slate-700", className)}>
      <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#0f0fbd]/10 text-[9px] font-extrabold text-[#0f0fbd]">
        {initials(name)}
      </span>
      {withName ? <span className="truncate">{name}</span> : <span className="sr-only">Assigned to {name}</span>}
    </span>
  );
}

/** "—" placeholder for an unassigned task in table cells. */
export function Unassigned() {
  return (
    <span className="inline-flex items-center gap-1 text-[11px] text-slate-300">
      <UserRound className="h-3 w-3" aria-hidden />—
    </span>
  );
}
