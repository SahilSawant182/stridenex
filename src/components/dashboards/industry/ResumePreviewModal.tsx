"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Download, FileText, Loader2, X } from "lucide-react";
import { getAuthorizationHeader } from "@/services/api.services";
import { applicationResumeUrl, resumePdfName } from "@/utils/opportunity";

type ResumeProps = { applicationId?: string; student?: string; studentName?: string; file?: File };
type Preview = { src: string; type: string; filename: string };

export function ResumePreviewButton({
  applicationId, student, studentName, file, className, children,
}: ResumeProps & { className: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" aria-haspopup="dialog" className={className} onClick={() => setOpen(true)}>
        {children}
      </button>
      {open && (
        <ResumePreviewModal
          key={applicationId || student}
          applicationId={applicationId}
          student={student}
          studentName={studentName}
          file={file}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}

const extensions: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.oasis.opendocument.text": "odt",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

export function ResumePreviewModal({ applicationId, student, studentName, file, onClose }: ResumeProps & { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [preview, setPreview] = useState<Preview>();
  const [error, setError] = useState("");
  const url = applicationResumeUrl(applicationId, student);

  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    let src: string | undefined;
    setPreview(undefined);
    setError("");

    async function load() {
      if (file) {
        const type = /\.pdf$/i.test(file.name) ? "application/pdf" : "application/octet-stream";
        src = URL.createObjectURL(file.slice(0, file.size, type));
        setPreview({ src, type, filename: file.name });
        return;
      }
      if (!url) return setError("No resume is available for this application.");
      const auth = getAuthorizationHeader();
      const response = await fetch(url + "&download=0", {
        headers: auth ? { Authorization: auth } : {},
        credentials: "include",
        redirect: "error",
        signal,
      });
      if (signal.aborted) return;
      if (response.status === 401 || response.status === 403) {
        return setError("Resume access denied. Check your sign-in and permissions.");
      }
      if (response.status === 404) return setError("This resume could not be found.");
      if (!response.ok) throw new Error();

      let blob = await response.blob();
      if (signal.aborted) return;
      if (!blob.size) return setError("The resume file is empty.");
      let type = blob.type.split(";")[0].trim().toLowerCase();
      if (type === "text/html" || type.endsWith("json")) throw new Error();
      if ((!type || type === "application/octet-stream") && await blob.slice(0, 5).text() === "%PDF-") {
        type = "application/pdf";
        blob = blob.slice(0, blob.size, type);
      }
      if (signal.aborted) return;
      const disposition = response.headers.get("content-disposition");
      const name = disposition?.match(/filename="?([^";/\\]+)"?/i)?.[1];
      const filename = name || (extensions[type] ? "resume." + extensions[type] : "resume");
      src = URL.createObjectURL(blob);
      setPreview({ src, type, filename });
    }

    load().catch(() => {
      if (!signal.aborted) setError("Unable to load the resume. Please try again.");
    });
    return () => {
      controller.abort();
      if (src) URL.revokeObjectURL(src);
    };
  }, [url, file]);

  const download = preview && {
    href: preview.src,
    download: preview.type === "application/pdf" ? resumePdfName(studentName) : preview.filename,
  };
  const button = "inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white hover:bg-blue-700";
  return (
    <dialog
      ref={dialog}
      aria-label="Resume preview"
      onCancel={onClose}
      className="m-auto h-[90dvh] w-[95vw] max-w-5xl overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/60"
    >
      <div className="flex h-full flex-col">
        <header className="flex items-center gap-3 border-b border-slate-200 p-4">
          <h2 className="mr-auto font-semibold">Resume preview</h2>
          {download && <a {...download} className={button}><Download size={16} /> Download</a>}
          <button type="button" aria-label="Close resume preview" onClick={onClose} className="rounded-lg p-2 hover:bg-slate-100">
            <X size={20} />
          </button>
        </header>
        <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-100 text-center text-sm text-slate-600">
          {error ? (
            <p role="alert" className="p-6 text-red-700">{error}</p>
          ) : !preview ? (
            <div role="status" className="flex items-center gap-2"><Loader2 className="animate-spin" /> Loading resume…</div>
          ) : preview.type === "application/pdf" ? (
            <iframe title="Student resume" src={preview.src} className="h-full w-full border-0" />
          ) : preview.type.startsWith("image/") ? (
            <img src={preview.src} alt="Student resume" className="h-full w-full object-contain" />
          ) : (
            <div className="space-y-4 p-6">
              <FileText className="mx-auto text-slate-400" size={40} />
              <p>Preview unavailable for this file type. Download the resume to view it.</p>
              <a {...download} className={button}><Download size={16} /> Download Resume</a>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
