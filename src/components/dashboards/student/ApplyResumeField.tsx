"use client";

import { useEffect, useRef, useState } from "react";
import { FileText, Loader2, X } from "lucide-react";
import { getResumeProfile, uploadApplicationResume } from "@/services/student.services";
import { ResumePreviewButton } from "../industry/ResumePreviewModal";

export function useApplyResume(student: string | null) {
  const [details, setProfile] = useState<Awaited<ReturnType<typeof getResumeProfile>>>();
  const profile = details?.resume;
  const [failed, setFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [removed, setRemoved] = useState(false);
  const [file, setFile] = useState<File>();
  const [error, setError] = useState("");
  const uploaded = useRef<{ file: File; url: string } | null>(null);

  useEffect(() => {
    let active = true;
    setProfile(undefined);
    setRemoved(false);
    setFile(undefined);
    setError("");
    setFailed(false);
    uploaded.current = null;
    if (student) {
      getResumeProfile(student).then(
        value => { if (active) setProfile(value); },
        () => { if (active) setFailed(true); },
      );
    }
    return () => { active = false; };
  }, [student, retry]);

  const ready = !!student && profile !== undefined && !error && (!removed || !!file);
  async function resolve() {
    if (!ready) throw new Error("Please check your resume selection.");
    if (!file) return profile || undefined;
    if (uploaded.current?.file !== file) {
      uploaded.current = { file, url: await uploadApplicationResume(file) };
    }
    return uploaded.current.url;
  }

  return {
    student, studentName: details?.studentName, profile, failed, file, error, removed, ready, resolve,
    retry: () => setRetry(value => value + 1),
    remove() {
      setFile(undefined);
      setRemoved(!!profile);
    },
    restore() {
      setRemoved(false);
      setError("");
    },
    select(next: File) {
      if (!next.size || !/\.(pdf|docx?)$/i.test(next.name)) {
        setError("Choose a non-empty PDF, DOC or DOCX file.");
        return;
      }
      setError("");
      setFile(next);
    },
  };
}

type FieldProps = { resume: ReturnType<typeof useApplyResume>; busy: boolean };

function filename(path: string) {
  const name = path.split(/[?#]/)[0].split("/").pop() || "Profile resume";
  try { return decodeURIComponent(name); } catch { return name; }
}

export function ApplyResumeField({ resume, busy }: FieldProps) {
  const { profile, file, removed, student } = resume;
  const name = file?.name || (profile && !removed ? filename(profile) : "");
  const action = "text-sm font-semibold text-orange-700 hover:underline";
  return (
    <fieldset disabled={busy} className="min-w-0 space-y-2 text-sm text-slate-700">
      <legend className="mb-2 font-semibold">Resume</legend>
      {resume.failed ? (
        <p role="alert">Couldn’t load your profile. <button type="button" className={action} onClick={resume.retry}>Retry</button></p>
      ) : profile === undefined ? (
        <p role="status" className="flex items-center gap-2"><Loader2 size={16} className="animate-spin" /> Checking profile…</p>
      ) : name ? (
        <>
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <FileText size={18} className="shrink-0 text-orange-600" />
            <span className="min-w-0 flex-1 truncate" title={name}>{name}</span>
            <ResumePreviewButton studentName={resume.studentName} student={student ?? undefined} file={file} className={action}>View</ResumePreviewButton>
            <button type="button" aria-label="Remove resume" onClick={resume.remove} className="rounded p-1 hover:bg-slate-200"><X size={16} /></button>
          </div>
          <p className="text-xs text-slate-500">{file ? "This file will be uploaded for this application only." : "Attached from your profile."}</p>
        </>
      ) : (
        <>
          <input type="file" aria-label="Upload resume" accept=".pdf,.doc,.docx"
            className="block w-full rounded-xl border border-dashed border-slate-300 p-3 text-xs file:mr-3 file:rounded-lg file:border-0 file:bg-orange-50 file:px-3 file:py-2 file:font-semibold file:text-orange-700"
            onChange={event => {
              const next = event.target.files?.[0];
              if (next) resume.select(next);
              event.target.value = "";
            }}
          />
          <p className="text-xs text-slate-500">{removed ? "Choose a replacement or restore your profile resume to continue." : "Optional · PDF, DOC or DOCX for this application only."}</p>
          {removed && <button type="button" className={action} onClick={resume.restore}>Restore profile resume</button>}
          {resume.error && <p role="alert" className="text-red-700">{resume.error} {!removed && <button type="button" className={action} onClick={resume.restore}>Clear</button>}</p>}
        </>
      )}
    </fieldset>
  );
}

export function ApplyConfirmation({ title, busy, resume, error, onClose, onSubmit }: FieldProps & {
  title: string; error: string; onClose: () => void; onSubmit: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);
  return (
    <dialog ref={dialog} aria-label="Confirm application" className="m-auto w-[92vw] max-w-md rounded-2xl bg-white p-6 text-slate-900 shadow-xl backdrop:bg-slate-900/50"
      onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
      <h2 className="mb-5 break-words text-lg font-bold">Apply for {title}</h2>
      <ApplyResumeField resume={resume} busy={busy} />
      {error && <p role="alert" className="mt-3 text-sm text-red-700">{error}</p>}
      <div className="mt-6 flex justify-end gap-4 border-t pt-4 text-sm font-semibold">
        <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
        <button type="button" disabled={busy || !resume.ready} onClick={onSubmit}
          className="rounded-xl bg-orange-600 px-4 py-3 text-white hover:bg-orange-700 disabled:opacity-50">
          {busy ? "Submitting…" : "Submit Application"}
        </button>
      </div>
    </dialog>
  );
}
