"use client";

import { useState } from "react";
import { BookOpen, CheckCircle2, ExternalLink, FileText, FileUp, GraduationCap, Link2, Loader2, PlayCircle, RotateCcw, Send, Type, Upload, type LucideIcon } from "lucide-react";
import type { Deliverable, LmsResource, LmsResourceType, SubmissionType } from "@/services/execution.services";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { Modal, VLButton, inputClass } from "../shared/primitives";
import { errMsg } from "./useExecution";

/* ---------------- Recommended learning ---------------- */

const RESOURCE_ICON: Record<LmsResourceType, LucideIcon> = {
  "Full Course": GraduationCap,
  Chapter: BookOpen,
  Lesson: FileText,
  Video: PlayCircle,
  "External Link": ExternalLink,
};

/** LMS resources as chips; each opens in a new tab. */
export function ResourceChips({ resources, empty, className }: { resources?: LmsResource[]; empty?: string; className?: string }) {
  if (!resources?.length) return empty ? <p className={cn("text-xs text-slate-500", className)}>{empty}</p> : null;
  return (
    <ul data-resources={resources.length} className={cn("flex flex-wrap gap-1.5", className)}>
      {resources.map((r) => {
        const Icon = RESOURCE_ICON[r.resource_type];
        const body = (
          <>
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden />
            <span className="min-w-0 truncate">{r.title}</span>
            {r.priority === "Mandatory" && <span className="shrink-0 rounded bg-rose-100 px-1 text-[9px] font-extrabold uppercase text-rose-700">Must</span>}
          </>
        );
        const cls = "inline-flex max-w-full items-center gap-1.5 rounded-full bg-sky-50 px-2.5 py-1 text-[11px] font-bold text-sky-800 ring-1 ring-inset ring-sky-100";
        return (
          <li key={r.name || r.title} className="max-w-full">
            {r.url ? (
              <a href={r.url} target="_blank" rel="noopener noreferrer" data-resource={r.name} title={`${r.resource_type}: ${r.title}`} className={cn(cls, "relative z-10 hover:bg-sky-100")}>
                {body}
              </a>
            ) : (
              <span className={cls} title={r.resource_type}>
                {body}
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ---------------- Deliverables ---------------- */

const STATUS_TONE: Record<string, string> = {
  Pending: "bg-slate-100 text-slate-600 ring-slate-200",
  Submitted: "bg-blue-50 text-[#0f0fbd] ring-blue-200",
  Accepted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  "Rework Required": "bg-rose-50 text-rose-700 ring-rose-200",
};

export function DeliverableStatus({ d }: { d: Deliverable }) {
  const label = d.status === "Submitted" && d.version_number ? `Submitted v${d.version_number}` : d.status;
  return <span className={cn("inline-flex shrink-0 items-center rounded-full px-2 py-0.5 text-[10px] font-bold ring-1 ring-inset", STATUS_TONE[d.status] ?? STATUS_TONE.Pending)}>{label}</span>;
}

/** Submitted or accepted (reused evidence counts too). */
export const isSubmitted = (d: Deliverable) => d.status === "Submitted" || d.status === "Accepted";

const isUrl = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "http:" || u.protocol === "https:";
  } catch {
    return false;
  }
};

/** Files go through upload_file; keep them small. */
const MAX_FILE_MB = 10;

/** What was handed in, shown under the deliverable. */
function Evidence({ d }: { d: Deliverable }) {
  if (!d.text_content && !d.link_url && !d.file_url) return null;
  return (
    <div className="mt-1.5 space-y-1 text-[11px] text-slate-600">
      {d.text_content && <p className="line-clamp-2 break-words">“{d.text_content}”</p>}
      {d.link_url && (
        <a href={d.link_url} target="_blank" rel="noopener noreferrer" className="inline-flex max-w-full items-center gap-1 font-semibold text-[#0f0fbd] hover:underline">
          <Link2 className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">{d.link_url}</span>
        </a>
      )}
      {d.file_url && (
        <a href={d.file_url} target="_blank" rel="noopener noreferrer" className="flex max-w-full items-center gap-1 font-semibold text-[#0f0fbd] hover:underline">
          <FileText className="h-3 w-3 shrink-0" aria-hidden /> <span className="truncate">{decodeURIComponent(d.file_url.split("/").pop() ?? "File")}</span>
        </a>
      )}
    </div>
  );
}

/** Deliverables with status and, for Editors, a submit / update button each. */
export function DeliverableList({ deliverables, readOnly, onSubmit, compact }: { deliverables: Deliverable[]; readOnly?: boolean; onSubmit: (d: Deliverable) => void; compact?: boolean }) {
  if (!deliverables.length) return <p className="text-xs text-slate-500">No deliverables for this step.</p>;
  return (
    <ul className="space-y-2" data-deliverables={deliverables.length}>
      {deliverables.map((d) => (
        <li key={d.name} data-deliverable={d.name} data-status={d.status} className={cn("rounded-xl border border-slate-200 bg-white", compact ? "p-2.5" : "p-3")}>
          <div className="flex flex-wrap items-start gap-2">
            {isSubmitted(d) ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden /> : <FileUp className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden />}
            <p className="min-w-0 flex-1 basis-40 text-[13px] font-semibold leading-snug text-slate-900">
              {d.title}
              {d.is_mandatory ? <span className="ml-1.5 text-[10px] font-bold uppercase text-rose-600">Required</span> : null}
            </p>
            <DeliverableStatus d={d} />
          </div>
          <Evidence d={d} />
          {d.reviewer_comment && <p className="mt-1.5 rounded-lg bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800">Reviewer: {d.reviewer_comment}</p>}
          {!readOnly && d.status !== "Accepted" && (
            <VLButton size="sm" variant="outline" className="mt-2 rounded-lg" onClick={() => onSubmit(d)} data-submit-evidence={d.name}>
              {isSubmitted(d) ? <RotateCcw className="h-3.5 w-3.5" aria-hidden /> : <Upload className="h-3.5 w-3.5" aria-hidden />}
              {isSubmitted(d) ? "Update Evidence" : "Submit Evidence"}
            </VLButton>
          )}
        </li>
      ))}
    </ul>
  );
}

export type EvidenceInput = { type: SubmissionType; text?: string; link?: string; file?: File };

const TABS: { type: Exclude<SubmissionType, "Any">; label: string; icon: LucideIcon }[] = [
  { type: "Text", label: "Text", icon: Type },
  { type: "Link", label: "Link", icon: Link2 },
  { type: "File", label: "File", icon: FileUp },
];

/** Hand in evidence as text, a link (Google Doc, Figma, Notion…) or an uploaded file. */
export function DeliverableModal({ deliverable, onClose, onSubmit }: { deliverable: Deliverable; onClose: () => void; onSubmit: (input: EvidenceInput) => Promise<unknown> }) {
  const { showToast } = useToast();
  const allowed = deliverable.submission_type === "Any" ? TABS : TABS.filter((t) => t.type === deliverable.submission_type);
  const [tab, setTab] = useState<Exclude<SubmissionType, "Any">>(
    allowed.find((t) => (t.type === "Link" && deliverable.link_url) || (t.type === "File" && deliverable.file_url))?.type ?? allowed[0].type,
  );
  const [text, setText] = useState(deliverable.text_content ?? "");
  const [link, setLink] = useState(deliverable.link_url ?? "");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (tab === "Text" && !text.trim()) return setError("Write a short description of what you did.");
    if (tab === "Link" && !isUrl(link.trim())) return setError("Paste a full link starting with https://");
    if (tab === "File" && !file) return setError("Choose a file to upload.");
    if (tab === "File" && file && file.size > MAX_FILE_MB * 1024 * 1024) return setError(`Files can be up to ${MAX_FILE_MB} MB.`);
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ type: tab, text, link, file: file ?? undefined });
      showToast(`Evidence submitted for “${deliverable.title}”`, "success");
      onClose();
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={isSubmitted(deliverable) ? "Update evidence" : "Submit evidence"}
      description={deliverable.title}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-evidence-form" disabled={busy} data-evidence-submit>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
            {busy ? (tab === "File" ? "Uploading…" : "Submitting…") : "Submit"}
          </VLButton>
        </>
      }
    >
      <form id="vl-evidence-form" noValidate onSubmit={submit} className="space-y-4" data-evidence-form>
        {allowed.length > 1 && (
          <div role="tablist" aria-label="Evidence type" className="grid grid-cols-3 gap-1 rounded-xl bg-slate-100 p-1">
            {allowed.map(({ type, label, icon: Icon }) => (
              <button
                key={type}
                type="button"
                role="tab"
                aria-selected={tab === type}
                data-evidence-tab={type}
                onClick={() => {
                  setTab(type);
                  setError(null);
                }}
                className={cn("inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-bold transition", tab === type ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-800")}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden /> {label}
              </button>
            ))}
          </div>
        )}
        {tab === "Text" && (
          <div>
            <label htmlFor="vl-ev-text" className="text-xs font-bold text-slate-700">
              What did you do or find?
            </label>
            <textarea id="vl-ev-text" rows={5} maxLength={5000} value={text} onChange={(e) => setText(e.target.value)} className={cn(inputClass, "mt-1.5 min-h-[120px] py-2")} placeholder="e.g. Interviewed 12 college students; 9 said…" />
          </div>
        )}
        {tab === "Link" && (
          <div>
            <label htmlFor="vl-ev-link" className="text-xs font-bold text-slate-700">
              Link to your work
            </label>
            <input id="vl-ev-link" type="url" inputMode="url" value={link} onChange={(e) => setLink(e.target.value)} className={cn(inputClass, "mt-1.5")} placeholder="https://docs.google.com/…" />
            <p className="mt-1 text-[11px] text-slate-500">Google Doc, Figma, Notion, Drive… make sure your mentor can open it.</p>
          </div>
        )}
        {tab === "File" && (
          <div>
            <label htmlFor="vl-ev-file" className="text-xs font-bold text-slate-700">
              Upload a file
            </label>
            <input
              id="vl-ev-file"
              type="file"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="mt-1.5 block w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3 text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-[#0f0fbd] file:px-3 file:py-1.5 file:text-xs file:font-bold file:text-white"
            />
            <p className="mt-1 text-[11px] text-slate-500">PDF, image, slides or a spreadsheet · up to {MAX_FILE_MB} MB.</p>
          </div>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
