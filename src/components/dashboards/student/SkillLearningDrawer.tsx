"use client";

import { useEffect, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { AnimatePresence, motion } from "framer-motion";
import { Check, Info, Loader2, Lock, Play, RefreshCw, ShieldCheck, X } from "lucide-react";
import { SkillEnrollment } from "@/services/student.services";
import { isAssessmentReady, isEnrollmentVerified, isPointDone } from "@/hooks/useSkillEnrollments";
import { clampPercent } from "./ActiveSkillsSection";

interface SkillLearningDrawerProps {
  /** Skill to show, or null when none is chosen. */
  enrollment: SkillEnrollment | null;
  open: boolean;
  onClose: () => void;
  pendingPoints: Record<string, boolean>;
  startingAssessment: boolean;
  /** The test was passed but saving the verification failed. */
  needsVerificationRetry: boolean;
  loadDetail: (name: string) => Promise<unknown>;
  onTogglePoint: (enrollmentName: string, pointName: string, completed: boolean) => void;
  onTakeAssessment: (enrollment: SkillEnrollment) => void;
  onRetryVerification: (enrollment: SkillEnrollment) => Promise<unknown>;
  onResume: (enrollment: SkillEnrollment) => Promise<unknown>;
}

const footerButton =
  "w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-colors";

function DrawerBody({
  enrollment: e,
  pendingPoints,
  startingAssessment,
  needsVerificationRetry,
  loadDetail,
  onTogglePoint,
  onTakeAssessment,
  onRetryVerification,
  onResume,
}: Omit<SkillLearningDrawerProps, "enrollment" | "open" | "onClose"> & { enrollment: SkillEnrollment }) {
  const [loadState, setLoadState] = useState<"loading" | "ready" | "error">("loading");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    loadDetail(e.name)
      .then(() => !cancelled && setLoadState("ready"))
      .catch((err) => {
        if (cancelled) return;
        console.error("Failed to load skill enrollment:", err);
        setLoadState("error");
      });
    return () => {
      cancelled = true;
    };
  }, [e.name, attempt, loadDetail]);

  const run = async (action: (enrollment: SkillEnrollment) => Promise<unknown>) => {
    setBusy(true);
    await action(e);
    setBusy(false);
  };

  const verified = isEnrollmentVerified(e);
  const paused = e.status === "Paused";
  const ready = isAssessmentReady(e);
  const pct = verified ? 100 : clampPercent(e.completion_percent);
  const points = [...(e.learning_points ?? [])].sort((a, b) => a.idx - b.idx);

  return (
    <>
      <div className="px-5 pt-5 pb-4 border-b border-slate-100 shrink-0">
        <div className="flex items-start gap-3 pr-10">
          <Dialog.Title className="min-w-0 break-words text-lg font-bold text-slate-800">{e.skill}</Dialog.Title>
          <span className="shrink-0 mt-1 px-2 py-0.5 rounded-md bg-blue-50 border border-blue-100 text-blue-700 text-[11px] font-semibold">
            {e.target_level}
          </span>
        </div>
        <Dialog.Description className="sr-only">Topics and assessment for {e.skill}</Dialog.Description>
        {e.source_career_path && (
          <p className="mt-0.5 text-xs font-medium text-slate-500 break-words">From {e.source_career_path}</p>
        )}
        <div
          role="progressbar"
          aria-label={`${e.skill} progress`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="mt-4 w-full h-2 bg-slate-100 rounded-full overflow-hidden"
        >
          <div
            className={`h-full rounded-full transition-all duration-300 ${pct === 100 ? "bg-emerald-500" : "bg-blue-600"}`}
            style={{ width: `${pct}%` }}
          />
        </div>
        <div className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs font-semibold text-slate-500">
          <span>
            {e.completed_points} / {e.total_points} topics completed
          </span>
          <span>{pct}%</span>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 py-4">
        {points.length > 0 ? (
          <ul className="space-y-2">
            {points.map((p) => {
              const done = isPointDone(p.status);
              const saving = p.name in pendingPoints;
              return (
                <li key={p.name}>
                  <label
                    className={`flex items-start gap-3 rounded-xl border p-3 transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-blue-500 ${
                      done ? "bg-slate-50 border-slate-100" : "bg-white border-slate-200"
                    } ${verified || paused ? "" : saving ? "cursor-wait" : "cursor-pointer hover:border-blue-300"}`}
                  >
                    <input
                      type="checkbox"
                      className="sr-only"
                      checked={done}
                      disabled={saving || verified || paused}
                      onChange={(ev) => onTogglePoint(e.name, p.name, ev.target.checked)}
                    />
                    <span
                      aria-hidden
                      className={`mt-0.5 w-[18px] h-[18px] shrink-0 rounded-[5px] border flex items-center justify-center ${
                        done ? "bg-blue-600 border-blue-600 text-white" : "bg-white border-slate-300 text-slate-400"
                      }`}
                    >
                      {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : done && <Check className="w-3 h-3" strokeWidth={3} />}
                    </span>
                    <span
                      className={`min-w-0 break-words text-sm font-medium ${done ? "text-slate-400 line-through" : "text-slate-700"}`}
                    >
                      {p.point_title}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        ) : loadState === "loading" ? (
          <div className="space-y-2 animate-pulse" aria-label="Loading topics">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-11 rounded-xl bg-slate-100" />
            ))}
          </div>
        ) : loadState === "error" ? (
          <div className="py-8 text-center">
            <p className="text-sm font-medium text-slate-600">Topics could not be loaded.</p>
            <button
              type="button"
              onClick={() => {
                setLoadState("loading");
                setAttempt((n) => n + 1);
              }}
              className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-700 hover:bg-slate-50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try again
            </button>
          </div>
        ) : (
          <div className="flex items-start gap-2.5 rounded-xl border border-blue-100 bg-blue-50 p-3">
            <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
            <p className="text-sm font-medium text-blue-900">
              No syllabus topics listed — assessment is ready to take.
            </p>
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-slate-100 bg-white px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
        {verified ? (
          <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50 p-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <p className="min-w-0 break-words text-sm font-semibold text-emerald-800">
              Passed! {e.skill} has been verified and added to your Skill Ledger.
            </p>
          </div>
        ) : needsVerificationRetry ? (
          <>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(onRetryVerification)}
              className={`${footerButton} bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-60`}
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
              Retry verification
            </button>
            <p className="mt-2 text-center text-xs font-medium text-slate-500">
              You passed the assessment. Only saving it to your Skill Ledger failed.
            </p>
          </>
        ) : paused ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => run(onResume)}
            className={`${footerButton} bg-slate-800 text-white hover:bg-slate-900 disabled:opacity-60`}
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
            Resume learning
          </button>
        ) : (
          <>
            <button
              type="button"
              disabled={!ready || startingAssessment}
              aria-describedby={ready ? undefined : "assessment-locked-hint"}
              onClick={() => onTakeAssessment(e)}
              className={`${footerButton} bg-emerald-600 text-white hover:bg-emerald-700 disabled:cursor-not-allowed ${
                ready ? "disabled:opacity-60" : "disabled:bg-slate-100 disabled:text-slate-400"
              }`}
            >
              {startingAssessment ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : ready ? (
                <ShieldCheck className="w-4 h-4" />
              ) : (
                <Lock className="w-4 h-4" />
              )}
              {startingAssessment ? "Loading test..." : "Take Skill Assessment"}
            </button>
            {!ready && (
              <p id="assessment-locked-hint" className="mt-2 text-center text-xs font-medium text-slate-500">
                Complete all topics (100%) to unlock the skill assessment.
              </p>
            )}
          </>
        )}
      </div>
    </>
  );
}

/** Topic checklist and assessment for one skill: full width on phones, a side panel on larger screens. */
export default function SkillLearningDrawer({ enrollment, open, onClose, ...bodyProps }: SkillLearningDrawerProps) {
  const visible = open && !!enrollment;
  return (
    <Dialog.Root open={visible} onOpenChange={(next) => !next && onClose()}>
      <AnimatePresence>
        {visible && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild forceMount>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-[90] bg-slate-900/40"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild forceMount>
              <motion.div
                initial={{ x: "100%" }}
                animate={{ x: 0 }}
                exit={{ x: "100%" }}
                transition={{ duration: 0.25, ease: "easeOut" }}
                className="fixed right-0 top-0 z-[91] flex h-dvh w-full flex-col bg-white shadow-2xl outline-none sm:max-w-md"
              >
                <DrawerBody key={enrollment.name} enrollment={enrollment} {...bodyProps} />
                <Dialog.Close
                  aria-label="Close"
                  className="absolute right-4 top-4 rounded-full p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="w-5 h-5" />
                </Dialog.Close>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
