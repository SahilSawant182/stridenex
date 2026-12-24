"use client";

import { useState } from "react";
import { Check, Loader2 } from "lucide-react";
import { MILESTONE_STATUSES, type MilestoneStatus, type VentureMilestone } from "@/services/execution.services";
import { BMC_BACKEND_BLOCKS, bmcBlockIdByName } from "@/lib/venturelab/constants";
import { cn } from "@/lib/utils";
import { FieldLabel, Modal, VLButton, inputClass } from "../shared/primitives";

export interface MilestoneFormValues {
  title: string;
  target_date: string;
  status?: MilestoneStatus;
  completion_percent?: number;
  /** Backend block names. */
  linked_bmc_blocks?: string[];
}

/** Multi-select of the 9 canvas blocks as toggle chips (checkboxes underneath). */
function BlockPicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  // Match on block id so a saved alias ("Key Partners") still shows as selected.
  const on = new Set<string>(value.map((v) => bmcBlockIdByName(v) ?? v));
  const toggle = (name: string, id: string) =>
    onChange(on.has(id) ? value.filter((v) => bmcBlockIdByName(v) !== id) : [...value, name]);
  return (
    <fieldset>
      <legend className="mb-1 block text-sm font-semibold text-slate-800">Linked BMC Blocks</legend>
      <p className="mb-2 text-xs text-slate-500">A block counts as completed only when every milestone linked to it is completed.</p>
      <div className="flex flex-wrap gap-1.5" data-block-picker>
        {BMC_BACKEND_BLOCKS.map(({ id, name }) => {
          const checked = on.has(id);
          return (
            <label
              key={id}
              title={name}
              className={cn(
                "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-full px-3 text-xs font-bold ring-1 ring-inset transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0f0fbd]",
                checked ? "bg-violet-600 text-white ring-violet-600" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-300",
              )}
            >
              <input type="checkbox" checked={checked} onChange={() => toggle(name, id)} className="sr-only" />
              {checked && <Check className="h-3.5 w-3.5" aria-hidden />}
              {name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Create (milestone = undefined) or edit a milestone. Mount it keyed so the fields reset. */
export default function MilestoneFormModal({
  open,
  milestone,
  nextSequence,
  taskCount = 0,
  onClose,
  onSubmit,
}: {
  open: boolean;
  milestone?: VentureMilestone;
  nextSequence: number;
  /** Tasks in this milestone. With tasks, progress comes from them and can't be set by hand. */
  taskCount?: number;
  onClose: () => void;
  onSubmit: (v: MilestoneFormValues) => Promise<void>;
}) {
  const editing = !!milestone;
  const [title, setTitle] = useState(milestone?.title ?? "");
  const [date, setDate] = useState(milestone?.target_date?.slice(0, 10) ?? "");
  const [status, setStatus] = useState<MilestoneStatus>(milestone?.status ?? "Pending");
  const [pct, setPct] = useState(Math.round(milestone?.completion_percent ?? 0));
  const [blocks, setBlocks] = useState<string[]>(milestone?.linked_bmc_blocks ?? []);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return setError("Give the milestone a title.");
    if (!date) return setError("Pick a target date.");
    setBusy(true);
    setError(null);
    try {
      await onSubmit(
        editing
          ? {
              title: title.trim(),
              target_date: date,
              status,
              ...(taskCount > 0 ? {} : { completion_percent: status === "Completed" ? 100 : pct }),
              linked_bmc_blocks: blocks,
            }
          : { title: title.trim(), target_date: date, linked_bmc_blocks: blocks },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn’t save the milestone.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      size="sm"
      title={editing ? "Edit milestone" : "Add a custom milestone"}
      description={editing ? `Milestone ${milestone.sequence}` : `It will be added as milestone ${nextSequence} on your roadmap.`}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-milestone-form" disabled={busy}>
            {busy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {editing ? "Save changes" : "Add milestone"}
          </VLButton>
        </>
      }
    >
      <form id="vl-milestone-form" onSubmit={submit} className="space-y-4">
        <div>
          <FieldLabel htmlFor="vl-ms-title">Title</FieldLabel>
          <input
            id="vl-ms-title"
            autoFocus
            maxLength={140}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Pilot with 10 paying users"
            className={inputClass}
          />
        </div>
        <div>
          <FieldLabel htmlFor="vl-ms-date">Target date</FieldLabel>
          <input id="vl-ms-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </div>
        <BlockPicker value={blocks} onChange={setBlocks} />
        {editing && (
          <>
            <div>
              <FieldLabel htmlFor="vl-ms-status">Status</FieldLabel>
              <select
                id="vl-ms-status"
                value={status}
                onChange={(e) => {
                  const s = e.target.value as MilestoneStatus;
                  setStatus(s);
                  if (s === "Completed") setPct(100);
                  if (s === "Pending") setPct(0);
                }}
                className={inputClass}
              >
                {MILESTONE_STATUSES.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            {taskCount > 0 ? (
              <p data-pct-from-tasks className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                Progress <strong className="tabular-nums text-slate-900">{Math.round(milestone.completion_percent)}%</strong> is worked out from its {taskCount} task{taskCount === 1 ? "" : "s"}.
              </p>
            ) : (
            <div>
              <FieldLabel htmlFor="vl-ms-pct">
                Progress <span className="font-bold tabular-nums text-slate-900">{status === "Completed" ? 100 : pct}%</span>
              </FieldLabel>
              <input
                id="vl-ms-pct"
                type="range"
                min={0}
                max={100}
                step={5}
                value={status === "Completed" ? 100 : pct}
                disabled={status === "Completed"}
                onChange={(e) => setPct(Number(e.target.value))}
                className="w-full accent-[#0f0fbd]"
              />
            </div>
            )}
          </>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
