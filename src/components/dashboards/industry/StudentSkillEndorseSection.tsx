"use client";

import { useEffect, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { Award, CheckCircle2, Loader2, X, ShieldCheck } from "lucide-react";
import { addSkillEndorsement, getStudentSkillLedger } from "@/services/industry.services";
import { useToast } from "@/context/ToastContext";
import { parseBackendError } from "@/utils/error.utils";

interface SkillItem {
  name: string;
  skill?: string;
  skill_name?: string;
  skill_category?: string;
  current_level?: string;
  endorsement_count?: number;
  industry_endorsed?: number | boolean;
  ai_verified?: number | boolean;
}

const LEVELS: Array<"Beginner" | "Intermediate" | "Advanced"> = [
  "Beginner",
  "Intermediate",
  "Advanced",
];

interface StudentSkillEndorseSectionProps {
  studentEmail?: string | null;
  companyName?: string;
}

export function StudentSkillEndorseSection({
  studentEmail,
  companyName = "",
}: StudentSkillEndorseSectionProps) {
  const { showToast } = useToast();
  const [skills, setSkills] = useState<SkillItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeSkillId, setActiveSkillId] = useState<string | null>(null);
  const [endorsedLevel, setEndorsedLevel] = useState<"Beginner" | "Intermediate" | "Advanced">("Intermediate");
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadSkills = useCallback(async () => {
    if (!studentEmail) {
      setSkills([]);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const res: any = await getStudentSkillLedger(studentEmail);
      const list = res?.message?.skills || res?.data?.skills || res?.skills || [];
      setSkills(Array.isArray(list) ? list : []);
    } catch (err: any) {
      console.error("Failed to fetch skill ledger:", err);
      setError(parseBackendError(err, "Failed to load student's skills."));
    } finally {
      setLoading(false);
    }
  }, [studentEmail]);

  useEffect(() => {
    loadSkills();
    setActiveSkillId(null);
    setComment("");
  }, [loadSkills]);

  const handleOpenEndorse = (skill: SkillItem) => {
    const current = (skill.current_level || "Intermediate") as "Beginner" | "Intermediate" | "Advanced";
    setEndorsedLevel(LEVELS.includes(current) ? current : "Intermediate");
    setComment("");
    setActiveSkillId(activeSkillId === skill.name ? null : skill.name);
  };

  const handleEndorseSubmit = async (skill: SkillItem) => {
    if (!skill.name || submitting) return;
    setSubmitting(true);
    try {
      const res: any = await addSkillEndorsement({
        student_skill: skill.name,
        endorsed_level: endorsedLevel,
        endorser_role: "Industry",
        endorser_company: companyName,
        comment: comment.trim(),
      });
      const msg = res?.message?.message || res?.message || "Skill endorsed successfully!";
      showToast(typeof msg === "string" ? msg : "Skill endorsed successfully!", "success");
      setActiveSkillId(null);
      setComment("");
      await loadSkills();
    } catch (err: any) {
      showToast(parseBackendError(err, "Failed to endorse skill."), "error");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm mt-4 text-left">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-[11px] font-bold text-slate-800 uppercase tracking-widest flex items-center gap-2">
          <Award className="w-4 h-4 text-amber-500" /> Skill Ledger &amp; Endorsements
        </h3>
        {skills.length > 0 && (
          <span className="text-[11px] font-semibold text-slate-500">
            {skills.length} {skills.length === 1 ? "skill" : "skills"}
          </span>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-6 gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-purple-600" />
          <span>Loading skill ledger...</span>
        </div>
      ) : error ? (
        <p className="text-xs text-rose-600 py-2">{error}</p>
      ) : skills.length === 0 ? (
        <p className="text-xs text-slate-500 py-2">No skills found in this student&apos;s ledger.</p>
      ) : (
        <div className="space-y-2.5">
          {skills.map((s) => {
            const label = s.skill || s.skill_name || s.name;
            const isOpen = activeSkillId === s.name;
            return (
              <div
                key={s.name}
                className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-sm font-bold text-slate-800 truncate">{label}</span>
                      {s.ai_verified ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-blue-50 text-blue-600 border border-blue-100">
                          <ShieldCheck className="w-3 h-3" /> AI
                        </span>
                      ) : null}
                      {s.industry_endorsed ? (
                        <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3 h-3" /> Endorsed
                        </span>
                      ) : null}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {s.skill_category || "Skill"} • Level: {s.current_level || "Beginner"} •{" "}
                      {s.endorsement_count || 0} endorsements
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleOpenEndorse(s)}
                    className="px-3 py-1.5 rounded-lg text-xs font-bold bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 transition-colors shrink-0"
                  >
                    {isOpen ? "Cancel" : "Endorse Skill"}
                  </button>
                </div>

                {isOpen && (
                  <div className="pt-2.5 border-t border-slate-200 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Endorsed Level
                      </label>
                      <div className="flex gap-2">
                        {LEVELS.map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setEndorsedLevel(lvl)}
                            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold border transition-colors ${
                              endorsedLevel === lvl
                                ? "bg-purple-600 text-white border-purple-600"
                                : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                        Comment (optional)
                      </label>
                      <input
                        type="text"
                        value={comment}
                        onChange={(e) => setComment(e.target.value)}
                        placeholder="Add endorsement feedback..."
                        className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleEndorseSubmit(s)}
                      disabled={submitting}
                      className="w-full py-2 rounded-lg bg-purple-600 hover:bg-purple-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-60"
                    >
                      {submitting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Endorsing...</span>
                        </>
                      ) : (
                        <>
                          <Award className="w-3.5 h-3.5" />
                          <span>Confirm Endorsement</span>
                        </>
                      )}
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface StudentSkillLedgerModalProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  studentEmail: string;
  studentCollege?: string;
  companyName?: string;
}

export function StudentSkillLedgerModal({
  isOpen,
  onClose,
  studentName,
  studentEmail,
  studentCollege,
  companyName,
}: StudentSkillLedgerModalProps) {
  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl shadow-xl w-full max-w-lg max-h-[88vh] overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-slate-900 p-5 flex items-center justify-between text-white">
          <div className="text-left min-w-0 pr-3">
            <h2 className="text-lg font-bold truncate">{studentName || "Student Ledger"}</h2>
            {studentCollege && (
              <p className="text-xs text-slate-400 truncate mt-0.5">{studentCollege}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-full text-white/60 hover:text-white hover:bg-white/10 transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 overflow-y-auto bg-slate-50/50">
          <StudentSkillEndorseSection
            studentEmail={studentEmail}
            companyName={companyName}
          />
        </div>
      </div>
    </div>,
    document.body
  );
}
