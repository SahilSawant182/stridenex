"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { MILESTONE_STATUSES, type MilestoneStatus, type VentureMilestone } from "@/services/execution.services";
import { FieldLabel, Modal, VLButton, inputClass } from "../shared/primitives";

export interface MilestoneFormValues {
  title: string;
  target_date: string;
  status?: MilestoneStatus;
  completion_percent?: number;
}

/** Create (milestone = undefined) or edit a milestone. Mount it keyed so the fields reset. */
export default function MilestoneFormModal({
  open,
  milestone,
  nextSequence,
  onClose,
  onSubmit,
}: {
  open: boolean;
  milestone?: VentureMilestone;
  nextSequence: number;
  onClose: () => void;
  onSubmit: (v: MilestoneFormValues) => Promise<void>;
}) {
  const editing = !!milestone;
  const [title, setTitle] = useState(milestone?.title ?? "");
  const [date, setDate] = useState(milestone?.target_date?.slice(0, 10) ?? "");
  const [status, setStatus] = useState<MilestoneStatus>(milestone?.status ?? "Pending");
  const [pct, setPct] = useState(milestone?.completion_percent ?? 0);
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
          ? { title: title.trim(), target_date: date, status, completion_percent: status === "Completed" ? 100 : pct }
          : { title: title.trim(), target_date: date },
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
