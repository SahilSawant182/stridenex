"use client";

import { useId, useState } from "react";
import { CheckCircle2, ChevronDown, CornerDownRight, Loader2, MessageSquare, RotateCcw, Send } from "lucide-react";
import type { CommentEntity, CommentThread } from "@/services/ventureReview.services";
import { cn } from "@/lib/utils";
import { useToast } from "@/context/ToastContext";
import { Avatar, Modal, VLButton, inputClass } from "../shared/primitives";
import { useReviewComments } from "./ReviewCommentsProvider";
import { stampLabel } from "./bookings";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");
const countAll = (list: CommentThread[]): number => list.reduce((n, t) => n + 1 + countAll(t.replies), 0);

function RoleBadge({ role }: { role: CommentThread["author_role"] }) {
  return (
    <span data-author-role={role} className={cn("rounded-full px-1.5 py-0.5 text-[10px] font-bold ring-1 ring-inset", role === "Mentor" ? "bg-violet-50 text-violet-800 ring-violet-200" : "bg-blue-50 text-[#0f0fbd] ring-blue-200")}>
      {role}
    </span>
  );
}

/** Text box for a new comment or a reply. Ctrl / ⌘ + Enter sends. */
function Composer({ label, placeholder, submitLabel, onSubmit, onCancel, autoFocus }: { label: string; placeholder: string; submitLabel: string; onSubmit: (text: string) => Promise<void>; onCancel?: () => void; autoFocus?: boolean }) {
  const { showToast } = useToast();
  const id = useId();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  const send = async () => {
    const value = text.trim();
    if (!value || busy) return;
    setBusy(true);
    try {
      await onSubmit(value);
      setText("");
    } catch (e) {
      showToast(errMsg(e), "error"); // the text stays so it can be sent again
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="sr-only">
        {label}
      </label>
      <textarea
        id={id}
        rows={2}
        autoFocus={autoFocus}
        maxLength={2000}
        value={text}
        disabled={busy}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void send();
          }
        }}
        placeholder={placeholder}
        className={cn(inputClass, "py-2")}
      />
      <div className="flex justify-end gap-2">
        {onCancel && (
          <VLButton size="sm" variant="ghost" className="min-h-9" onClick={onCancel} disabled={busy}>
            Cancel
          </VLButton>
        )}
        <VLButton size="sm" className="min-h-9" onClick={() => void send()} disabled={busy || !text.trim()} data-comment-send>
          {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> : <Send className="h-3.5 w-3.5" aria-hidden />} {submitLabel}
        </VLButton>
      </div>
    </div>
  );
}

interface ThreadActions {
  onReply: (parent: string, text: string) => Promise<void>;
  onResolve: (comment: string, resolved: boolean) => Promise<void>;
}

function CommentItem({ thread, actions, depth = 0 }: { thread: CommentThread; actions?: ThreadActions; depth?: number }) {
  const { showToast } = useToast();
  const [replying, setReplying] = useState(false);
  const [busy, setBusy] = useState(false);
  const root = depth === 0;

  const toggleResolved = async () => {
    if (!actions) return;
    setBusy(true);
    try {
      await actions.onResolve(thread.name, !thread.is_resolved);
    } catch (e) {
      showToast(errMsg(e), "error");
    } finally {
      setBusy(false);
    }
  };

  const small = "inline-flex min-h-8 items-center gap-1 rounded-md px-1.5 text-[11px] font-bold transition hover:bg-slate-100 disabled:opacity-50";
  return (
    <li
      data-comment={thread.name}
      data-resolved={root ? thread.is_resolved : undefined}
      className={cn(root && "rounded-xl border p-3", root && (thread.is_resolved ? "border-emerald-200 bg-emerald-50/40" : "border-slate-200 bg-white"))}
    >
      <div className="flex items-start gap-2">
        <Avatar name={thread.author_name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs">
            <span className="min-w-0 break-words font-bold text-slate-900">{thread.author_name}</span>
            <RoleBadge role={thread.author_role} />
            <span className="text-[11px] font-medium text-slate-500">{stampLabel(thread.creation)}</span>
            {root && thread.is_resolved && (
              <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" aria-hidden /> Resolved
              </span>
            )}
          </p>
          <p className="mt-1 whitespace-pre-line break-words text-[13px] leading-snug text-slate-700">{thread.comment_text}</p>
          {actions && (
            <div className="-ml-1.5 mt-1 flex flex-wrap gap-1">
              <button type="button" onClick={() => setReplying((r) => !r)} aria-expanded={replying} data-comment-reply className={cn(small, "text-[#0f0fbd]")}>
                <CornerDownRight className="h-3 w-3" aria-hidden /> Reply
              </button>
              {root && (
                <button type="button" onClick={() => void toggleResolved()} disabled={busy} data-comment-resolve className={cn(small, thread.is_resolved ? "text-slate-600" : "text-emerald-700")}>
                  {busy ? <Loader2 className="h-3 w-3 animate-spin" aria-hidden /> : thread.is_resolved ? <RotateCcw className="h-3 w-3" aria-hidden /> : <CheckCircle2 className="h-3 w-3" aria-hidden />}
                  {thread.is_resolved ? "Reopen" : "Resolve"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>
      {replying && actions && (
        <div className="mt-2 sm:pl-9">
          <Composer
            label={`Reply to ${thread.author_name}`}
            placeholder={`Reply to ${thread.author_name}…`}
            submitLabel="Reply"
            autoFocus
            onCancel={() => setReplying(false)}
            onSubmit={async (text) => {
              await actions.onReply(thread.name, text);
              setReplying(false);
            }}
          />
        </div>
      )}
      {thread.replies.length > 0 && (
        // Indent the first two levels only, so long exchanges still fit a phone.
        <ul className={cn("mt-3 space-y-3", depth < 2 && "border-l-2 border-slate-100 pl-3")}>
          {thread.replies.map((r) => (
            <CommentItem key={r.name} thread={r} actions={actions} depth={depth + 1} />
          ))}
        </ul>
      )}
    </li>
  );
}

/** Threads as given. Without `actions` they are read-only. */
export function CommentThreads({ threads, actions }: { threads: CommentThread[]; actions?: ThreadActions }) {
  return (
    <ul className="space-y-2">
      {threads.map((t) => (
        <CommentItem key={t.name} thread={t} actions={actions} />
      ))}
    </ul>
  );
}

/**
 * Comments on one gate, milestone, deliverable, task or canvas note. A button shows the
 * count and opens the thread in place, or in a dialog where the item itself is too small.
 * Renders nothing outside a ReviewCommentsProvider, or when a Viewer has nothing to read.
 */
export default function ReviewCommentsThread({
  entityType,
  entityId,
  title,
  variant = "inline",
  defaultOpen = false,
  className,
}: {
  entityType: CommentEntity;
  entityId: string;
  /** What is being discussed, for the dialog title and screen readers. */
  title: string;
  variant?: "inline" | "dialog";
  defaultOpen?: boolean;
  className?: string;
}) {
  const ctx = useReviewComments();
  const [open, setOpen] = useState(defaultOpen);
  const bodyId = useId();
  if (!ctx || !entityId) return null;

  const threads = ctx.threadsFor(entityType, entityId);
  const total = countAll(threads);
  const unresolved = threads.filter((t) => !t.is_resolved).length;
  if (!total && !ctx.canWrite && !ctx.error) return null;

  const show = (next: boolean) => {
    setOpen(next);
    if (next) void ctx.reload(); // pick up replies written since the page loaded
  };

  const body = (
    <div className="space-y-3">
      {ctx.error ? (
        <p role="alert" className="flex flex-wrap items-center gap-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700">
          <span className="min-w-0 flex-1 break-words">{ctx.error}</span>
          <button type="button" onClick={() => void ctx.reload()} className="font-bold underline">
            Try again
          </button>
        </p>
      ) : ctx.loading ? (
        <p role="status" className="flex items-center gap-2 text-xs font-medium text-slate-500">
          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden /> Loading comments…
        </p>
      ) : null}
      {threads.length > 0 && (
        <CommentThreads
          threads={threads}
          actions={ctx.canWrite ? { onReply: (parent, text) => ctx.add(entityType, entityId, text, parent), onResolve: ctx.resolve } : undefined}
        />
      )}
      {ctx.canWrite && <Composer label={`Comment on ${title}`} placeholder="Write a comment…" submitLabel="Comment" onSubmit={(text) => ctx.add(entityType, entityId, text)} />}
    </div>
  );

  return (
    <div data-comments={`${entityType}:${entityId}`} className={cn("min-w-0", className)}>
      <button
        type="button"
        onClick={() => show(!open)}
        aria-expanded={variant === "inline" ? open : undefined}
        aria-controls={variant === "inline" && open ? bodyId : undefined}
        aria-haspopup={variant === "dialog" ? "dialog" : undefined}
        aria-label={`Comments on ${title}: ${total}${unresolved ? `, ${unresolved} open` : ""}`}
        data-comments-toggle
        className={cn(
          "inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-[11px] font-bold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0f0fbd]/40",
          unresolved ? "bg-violet-50 text-violet-800 hover:bg-violet-100" : "bg-slate-50 text-slate-600 hover:bg-slate-100",
        )}
      >
        <MessageSquare className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {total ? `${total} comment${total === 1 ? "" : "s"}` : "Comment"}
        {total > 0 && unresolved === 0 && <CheckCircle2 className="h-3 w-3 text-emerald-600" aria-hidden />}
        {variant === "inline" && <ChevronDown className={cn("h-3.5 w-3.5 transition", open && "rotate-180")} aria-hidden />}
      </button>
      {variant === "dialog" ? (
        <Modal open={open} onOpenChange={show} title="Comments" description={title}>
          {body}
        </Modal>
      ) : (
        open && (
          <div id={bodyId} className="mt-2 rounded-xl bg-slate-50 p-2.5 ring-1 ring-inset ring-slate-100 sm:p-3">
            {body}
          </div>
        )
      )}
    </div>
  );
}
