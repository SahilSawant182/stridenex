"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Eye, Loader2, PenLine, Search, Send, X } from "lucide-react";
import { teamService, type CollaboratorPermission, type StudentSearchResult } from "@/services/team.services";
import { cn } from "@/lib/utils";
import { Avatar, FieldLabel, Modal, VLButton, inputClass } from "../shared/primitives";

export const ROLE_SUGGESTIONS = ["Co-founder", "Product & Tech", "Marketing & Growth", "Operations", "Research Lead"] as const;

export const PERMISSION_COPY: Record<CollaboratorPermission, { title: string; body: string }> = {
  Editor: {
    title: "Editor (Read & Write)",
    body: "Can view everything, edit Idea/BMC, create & assign tasks, and update milestones.",
  },
  Viewer: {
    title: "Viewer (Read Only)",
    body: "Can view all tabs and progress, but cannot create, edit, or delete.",
  },
};

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

/** Role title input with quick-pick chips. */
export function RoleField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
  return (
    <div>
      <FieldLabel htmlFor={id}>Role title</FieldLabel>
      <input id={id} value={value} maxLength={80} onChange={(e) => onChange(e.target.value)} placeholder="e.g. Tech Lead" className={inputClass} />
      <div className="mt-2 flex flex-wrap gap-1.5" role="group" aria-label="Quick pick a role">
        {ROLE_SUGGESTIONS.map((r) => (
          <button
            key={r}
            type="button"
            aria-pressed={value === r}
            onClick={() => onChange(r)}
            className={cn(
              "inline-flex min-h-8 items-center rounded-full px-3 text-xs font-semibold ring-1 ring-inset transition",
              value === r ? "bg-[#0f0fbd] text-white ring-[#0f0fbd]" : "bg-white text-slate-700 ring-slate-200 hover:ring-slate-300",
            )}
          >
            {r}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Editor / Viewer as two radio cards. */
export function PermissionCards({ name, value, onChange }: { name: string; value: CollaboratorPermission; onChange: (v: CollaboratorPermission) => void }) {
  return (
    <fieldset>
      <legend className="mb-1.5 block text-sm font-semibold text-slate-800">Permission level</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["Editor", "Viewer"] as const).map((p) => {
          const on = value === p;
          const Icon = p === "Editor" ? PenLine : Eye;
          return (
            <label
              key={p}
              data-permission={p}
              className={cn(
                "flex cursor-pointer gap-3 rounded-xl border p-3 transition has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#0f0fbd]",
                on ? "border-[#0f0fbd] bg-indigo-50/60 ring-1 ring-[#0f0fbd]" : "border-slate-200 bg-white hover:border-slate-300",
              )}
            >
              <input type="radio" name={name} value={p} checked={on} onChange={() => onChange(p)} className="sr-only" />
              <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", p === "Editor" ? "bg-indigo-100 text-indigo-700" : "bg-slate-100 text-slate-600")}>
                <Icon className="h-4 w-4" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900">{PERMISSION_COPY[p].title}</span>
                <span className="mt-0.5 block text-xs leading-relaxed text-slate-600">{PERMISSION_COPY[p].body}</span>
              </span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Debounced student search with a keyboard-friendly result list. */
function StudentSearch({
  selected,
  onSelect,
  excluded,
}: {
  selected: StudentSearchResult | null;
  onSelect: (s: StudentSearchResult | null) => void;
  /** Lower-cased emails / ids already on the team. */
  excluded: Set<string>;
}) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<StudentSearchResult[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [error, setError] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Debounced (300ms) search; only the latest request's answer is used. */
  const search = (value: string) => {
    setQuery(value);
    window.clearTimeout(timer.current);
    const mine = ++seq.current;
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      setState("idle");
      return;
    }
    setState("loading");
    timer.current = window.setTimeout(() => {
      teamService.searchStudents(q).then(
        (list) => {
          if (mine !== seq.current) return;
          setResults(list);
          setActive(0);
          setState("done");
        },
        (e) => {
          if (mine !== seq.current) return;
          setError(errMsg(e));
          setState("error");
        },
      );
    }, 300);
  };

  const taken = (s: StudentSearchResult) => excluded.has(s.email.toLowerCase()) || excluded.has(s.name.toLowerCase());
  const pick = (s: StudentSearchResult) => {
    if (taken(s)) return;
    onSelect(s);
    search("");
  };

  if (selected) {
    return (
      <div>
        <FieldLabel htmlFor="vl-inv-selected">Student</FieldLabel>
        <div id="vl-inv-selected" data-selected-student={selected.name} className="flex items-center gap-3 rounded-xl border border-[#0f0fbd]/40 bg-indigo-50/50 p-2.5">
          <Avatar name={selected.student_name} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900">{selected.student_name}</p>
            <p className="truncate text-xs text-slate-500">{selected.email}</p>
          </div>
          <button
            type="button"
            onClick={() => onSelect(null)}
            aria-label={`Change student (${selected.student_name})`}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-white hover:text-slate-900"
          >
            <X className="h-4 w-4" aria-hidden />
          </button>
        </div>
      </div>
    );
  }

  const open = state !== "idle" && query.trim().length >= 2;
  return (
    <div className="relative">
      <FieldLabel htmlFor="vl-inv-search">Find a student</FieldLabel>
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
        <input
          id="vl-inv-search"
          autoFocus
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[active] ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={(e) => {
            if (!results.length) return;
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((i) => (i + 1) % results.length);
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((i) => (i - 1 + results.length) % results.length);
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (results[active]) pick(results[active]);
            }
          }}
          placeholder="Search by name or email"
          autoComplete="off"
          className={cn(inputClass, "pl-9")}
        />
        {state === "loading" && <Loader2 className="absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-slate-400" aria-hidden />}
      </div>
      {query.trim().length > 0 && query.trim().length < 2 && <p className="mt-1 text-xs text-slate-500">Type at least 2 characters.</p>}
      {open && (
        <div className="absolute inset-x-0 top-full z-10 mt-1 max-h-64 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg">
          {state === "error" ? (
            <p className="px-3 py-3 text-sm text-red-700">Couldn’t search students: {error}</p>
          ) : state === "loading" && results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-3 text-sm text-slate-500">No students match “{query.trim()}”.</p>
          ) : (
            <ul id={listId} role="listbox" aria-label="Matching students">
              {results.map((s, i) => {
                const isTaken = taken(s);
                const meta = [s.department, s.college].filter(Boolean).join(" · ");
                return (
                  <li
                    key={s.name}
                    id={`${listId}-${i}`}
                    role="option"
                    aria-selected={i === active}
                    aria-disabled={isTaken}
                    data-student={s.name}
                    onMouseEnter={() => setActive(i)}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => pick(s)}
                    className={cn(
                      "flex items-center gap-3 px-3 py-2.5",
                      isTaken ? "cursor-not-allowed opacity-60" : "cursor-pointer",
                      i === active && !isTaken && "bg-indigo-50",
                    )}
                  >
                    <Avatar name={s.student_name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900">{s.student_name}</p>
                      <p className="truncate text-xs text-slate-500">
                        {s.email}
                        {meta && ` · ${meta}`}
                      </p>
                    </div>
                    {isTaken && <span className="shrink-0 text-[11px] font-semibold text-slate-500">Already on team</span>}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

export interface InviteInput {
  student: string;
  role_title: string;
  permission_level: CollaboratorPermission;
  /** For the toast. */
  student_name: string;
}

/** Owner-only: search a student, give them a role and Editor / Viewer access. Mount keyed so it resets. */
export default function InviteMemberModal({
  open,
  onOpenChange,
  excluded,
  onInvite,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  excluded: Set<string>;
  onInvite: (input: InviteInput) => Promise<void>;
}) {
  const [student, setStudent] = useState<StudentSearchResult | null>(null);
  const [role, setRole] = useState("");
  const [permission, setPermission] = useState<CollaboratorPermission>("Editor");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!student) return setError("Search for a student and pick them from the list.");
    if (!role.trim()) return setError("Give them a role title, e.g. Co-founder.");
    setBusy(true);
    setError(null);
    try {
      await onInvite({ student: student.name, role_title: role.trim(), permission_level: permission, student_name: student.student_name });
    } catch (err) {
      setError(errMsg(err));
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={(o) => !busy && onOpenChange(o)}
      title="Invite a collaborator"
      description="They’ll see the invitation on their My Ventures page and get access once they accept."
      footer={
        <>
          <VLButton variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-invite-form" disabled={busy}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />} {busy ? "Sending…" : "Send invitation"}
          </VLButton>
        </>
      }
    >
      <form id="vl-invite-form" onSubmit={submit} noValidate className="space-y-5">
        <StudentSearch selected={student} onSelect={setStudent} excluded={excluded} />
        <RoleField id="vl-inv-role" value={role} onChange={setRole} />
        <PermissionCards name="vl-inv-permission" value={permission} onChange={setPermission} />
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
