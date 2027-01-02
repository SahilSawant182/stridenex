"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  Clock,
  Info,
  Lock,
  Mail,
  Phone,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
} from "lucide-react";
import {
  AccountDeletionPreview,
  confirmAccountDeletion,
  requestWebDeletionOtp,
  verifyWebDeletionOtp,
} from "@/services/onboarding.services";

type VerificationChannel = "email" | "mobile";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MOBILE_PATTERN = /^\d{10}$/;

function normalizeMobileInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (digits.length > 10 && digits.startsWith("91")) {
    return digits.slice(-10);
  }
  return digits.slice(0, 10);
}

const DELETION_REASONS = [
  "No longer using StrideNex",
  "Switching to another email / account",
  "Privacy or data minimization preference",
  "Completed my learning or hiring goals",
  "Technical issues or missing features",
];

function extractErrorText(error: unknown, fallback: string): string {
  const errObj = error as {
    response?: { data?: { message?: string | { message?: string } } };
    message?: string;
  } | null;
  const nestedMsg = errObj?.response?.data?.message;
  const raw =
    (typeof nestedMsg === "object" ? nestedMsg?.message : nestedMsg) ||
    errObj?.message ||
    fallback;
  if (typeof raw === "string" && raw.trim()) {
    return raw.replace(/<[^>]*>/g, "").trim();
  }
  return fallback;
}

function formatNestedValue(val: unknown): string {
  if (val == null || val === "" || val === false) return "";
  if (val === true) return "Yes";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number") return String(val);
  if (Array.isArray(val)) {
    return val.map(formatNestedValue).filter(Boolean).join(", ");
  }
  if (typeof val === "object") {
    const obj = val as Record<string, unknown>;
    const direct =
      obj.message ||
      obj.description ||
      obj.summary ||
      obj.label ||
      obj.title ||
      obj.detail ||
      obj.note ||
      obj.reason ||
      obj.name;
    if (typeof direct === "string" && direct.trim()) {
      const count = typeof obj.count === "number" ? ` (${obj.count})` : "";
      return `${direct.trim()}${count}`;
    }
    return Object.entries(obj)
      .map(([subK, subV]) => {
        const subLabel = subK.replace(/_/g, " ");
        if (subV == null || subV === "" || subV === false) return "";
        if (subV === true) return subLabel;
        const formattedSub = formatNestedValue(subV);
        return formattedSub ? `${subLabel}: ${formattedSub}` : "";
      })
      .filter(Boolean)
      .join(" • ");
  }
  return String(val);
}

function normalizeDisplayItems(value: unknown): string[] {
  if (!value) return [];
  if (typeof value === "string") return value.trim() ? [value.trim()] : [];
  if (Array.isArray(value)) {
    return value.map(formatNestedValue).filter(Boolean);
  }
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>)
      .map(([k, v]) => {
        const label = k.replace(/_/g, " ");
        if (v == null || v === false || v === "") return "";
        if (v === true) return label;
        if (Array.isArray(v)) {
          const joined = v.map(formatNestedValue).filter(Boolean).join(", ");
          return joined ? `${label}: ${joined}` : `${label}: ${v.length}`;
        }
        if (typeof v === "object") {
          const nested = formatNestedValue(v);
          return nested ? `${label}: ${nested}` : label;
        }
        return `${label}: ${String(v)}`;
      })
      .filter(Boolean);
  }
  return [];
}

function formatCountdown(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

export default function DeleteAccountPage() {
  const [channel, setChannel] = useState<VerificationChannel>("email");

  const [email, setEmail] = useState("");
  const [emailTouched, setEmailTouched] = useState(false);
  const [emailError, setEmailError] = useState("");

  const [mobileNo, setMobileNo] = useState("");
  const [mobileTouched, setMobileTouched] = useState(false);
  const [mobileError, setMobileError] = useState("");

  const [otp, setOtp] = useState("");
  const [otpTouched, setOtpTouched] = useState(false);
  const [otpError, setOtpError] = useState("");

  const [otpSent, setOtpSent] = useState(false);
  const [otpVerified, setOtpVerified] = useState(false);
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [otpExpiresSecondsLeft, setOtpExpiresSecondsLeft] = useState(0);
  const [otpSentBanner, setOtpSentBanner] = useState<string | null>(null);
  const [otpVerifiedBanner, setOtpVerifiedBanner] = useState<string | null>(null);

  const [deletionToken, setDeletionToken] = useState("");
  const [tokenSecondsLeft, setTokenSecondsLeft] = useState(0);
  const [preview, setPreview] = useState<AccountDeletionPreview | null>(null);

  const [reason, setReason] = useState("");
  const [acknowledgedTerms, setAcknowledgedTerms] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  const [statusMessage, setStatusMessage] = useState<{
    type: "success" | "error" | "info";
    text: string;
  } | null>(null);

  const [deleting, setDeleting] = useState(false);
  const [deletionReceipt, setDeletionReceipt] = useState<{
    message: string;
    receipt: {
      deleted_at?: string;
      user_types?: string[];
      deleted_summary?: Record<string, unknown>;
      retained_summary?: Record<string, unknown>;
      retention_policy_note?: string;
      [key: string]: unknown;
    };
  } | null>(null);

  const confirmDialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const appParam = params.get("app")?.toLowerCase();
    const modeParam = params.get("mode")?.toLowerCase();
    if (appParam === "blue" || modeParam === "mobile") {
      setChannel("mobile");
    }
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  useEffect(() => {
    if (tokenSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setTokenSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [tokenSecondsLeft]);

  useEffect(() => {
    if (otpExpiresSecondsLeft <= 0) return;
    const timer = setInterval(() => {
      setOtpExpiresSecondsLeft((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [otpExpiresSecondsLeft]);

  const validateEmailValue = (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) return "Please enter your registered email address.";
    if (!EMAIL_PATTERN.test(trimmed)) {
      return "Enter a valid email address (for example, name@example.com).";
    }
    return "";
  };

  const validateMobileValue = (value: string): string => {
    const cleaned = normalizeMobileInput(value);
    if (!cleaned) return "Please enter your registered 10-digit mobile number.";
    if (!MOBILE_PATTERN.test(cleaned)) {
      return "Enter a valid 10-digit mobile number (for example, 9876543210).";
    }
    return "";
  };

  const validateOtpValue = (value: string): string => {
    const trimmed = value.trim();
    if (!trimmed) {
      return channel === "mobile"
        ? "Please enter the 6-digit SMS verification code sent to your mobile number."
        : "Please enter the 6-digit verification code sent to your email.";
    }
    if (!/^\d{6}$/.test(trimmed)) {
      return "Enter the exact 6-digit numeric OTP.";
    }
    return "";
  };

  const resetVerificationFlow = () => {
    if (otpSent || otpVerified || otp || deletionToken || preview || deletionReceipt) {
      setOtpSent(false);
      setOtpVerified(false);
      setOtp("");
      setOtpTouched(false);
      setOtpError("");
      setResendCooldown(0);
      setOtpExpiresSecondsLeft(0);
      setOtpSentBanner(null);
      setOtpVerifiedBanner(null);
      setDeletionToken("");
      setTokenSecondsLeft(0);
      setPreview(null);
      setDeletionReceipt(null);
      setConfirmText("");
    }
    setStatusMessage(null);
  };

  const handleChannelChange = (nextChannel: VerificationChannel) => {
    if (nextChannel === channel || deleting) return;
    setChannel(nextChannel);
    setEmailError("");
    setEmailTouched(false);
    setMobileError("");
    setMobileTouched(false);
    resetVerificationFlow();
  };

  const handleEmailChange = (value: string) => {
    setEmail(value);
    if (emailError && validateEmailValue(value) === "") {
      setEmailError("");
    }
    resetVerificationFlow();
  };

  const handleMobileChange = (value: string) => {
    const cleaned = normalizeMobileInput(value);
    setMobileNo(cleaned);
    if (mobileError && validateMobileValue(cleaned) === "") {
      setMobileError("");
    }
    resetVerificationFlow();
  };

  const handleOtpChange = (value: string) => {
    const cleaned = value.replace(/\D/g, "").slice(0, 6);
    setOtp(cleaned);
    if (otpError && validateOtpValue(cleaned) === "") {
      setOtpError("");
    }
    if (otpVerified) {
      setOtpVerified(false);
      setOtpVerifiedBanner(null);
      setDeletionToken("");
      setTokenSecondsLeft(0);
      setPreview(null);
    }
    setStatusMessage(null);
  };

  const handleSendOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobileInput(mobileNo);

    if (channel === "email") {
      setEmailTouched(true);
      const err = validateEmailValue(email);
      setEmailError(err);
      if (err) {
        setStatusMessage({ type: "error", text: err });
        return;
      }
    } else {
      setMobileTouched(true);
      const err = validateMobileValue(cleanMobile);
      setMobileError(err);
      if (err) {
        setStatusMessage({ type: "error", text: err });
        return;
      }
    }

    setSendingOtp(true);
    setStatusMessage(null);
    setOtpVerified(false);
    setOtp("");
    setOtpError("");
    setOtpTouched(false);
    setOtpSentBanner(null);
    setOtpVerifiedBanner(null);
    setOtpExpiresSecondsLeft(0);
    setDeletionToken("");
    setTokenSecondsLeft(0);
    setPreview(null);
    setDeletionReceipt(null);

    try {
      const response = await requestWebDeletionOtp(
        channel === "mobile"
          ? { mobile_no: cleanMobile }
          : { email: cleanEmail }
      );
      const expirySeconds =
        typeof response?.expires_in_seconds === "number" && response.expires_in_seconds > 0
          ? response.expires_in_seconds
          : typeof response?.expires_in_minutes === "number" && response.expires_in_minutes > 0
            ? response.expires_in_minutes * 60
            : 600;
      const targetDisplay =
        channel === "mobile" ? `+91 ${cleanMobile}` : cleanEmail;
      const sentMsg =
        response?.message ||
        `Verification OTP sent to ${targetDisplay}.`;
      setOtpSent(true);
      setResendCooldown(60);
      setOtpExpiresSecondsLeft(expirySeconds);
      setOtpSentBanner(sentMsg);
      setStatusMessage(null);
    } catch (error: unknown) {
      setStatusMessage({
        type: "error",
        text: extractErrorText(
          error,
          channel === "mobile"
            ? "Failed to send SMS verification code. Please check your mobile number and try again."
            : "Failed to send verification code. Please check your email and try again."
        ),
      });
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setOtpTouched(true);

    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = normalizeMobileInput(mobileNo);

    let idErr = "";
    if (channel === "email") {
      setEmailTouched(true);
      idErr = validateEmailValue(email);
      setEmailError(idErr);
    } else {
      setMobileTouched(true);
      idErr = validateMobileValue(cleanMobile);
      setMobileError(idErr);
    }

    const codeErr = validateOtpValue(otp);
    setOtpError(codeErr);

    if (idErr || codeErr) {
      setStatusMessage({ type: "error", text: idErr || codeErr });
      return;
    }

    setVerifyingOtp(true);
    setStatusMessage(null);

    try {
      const response = await verifyWebDeletionOtp(
        channel === "mobile"
          ? { mobile_no: cleanMobile }
          : { email: cleanEmail },
        otp.trim()
      );
      if (!response?.success || !response?.deletion_token) {
        throw new Error(response?.message || "Invalid or expired OTP.");
      }

      const previewPayload =
        response.preview ||
        ({ can_delete: true } as AccountDeletionPreview);

      setDeletionToken(response.deletion_token);
      setTokenSecondsLeft(
        typeof response.expires_in_seconds === "number" && response.expires_in_seconds > 0
          ? response.expires_in_seconds
          : typeof response.expires_in_minutes === "number" && response.expires_in_minutes > 0
            ? response.expires_in_minutes * 60
            : 600
      );
      setPreview(previewPayload);
      setOtpVerified(true);
      setOtpExpiresSecondsLeft(0);
      setOtpError("");

      const verifiedMsg =
        response?.message ||
        "OTP verified successfully! Your account preview is ready below.";
      setOtpVerifiedBanner(verifiedMsg);

      const previewBlockers = normalizeDisplayItems(previewPayload?.blockers);
      if (previewPayload?.can_delete === false || previewBlockers.length > 0) {
        setStatusMessage({
          type: "error",
          text:
            "Identity verified, but your account currently has deletion blockers that must be resolved before deleting.",
        });
      } else {
        setStatusMessage(null);
      }
    } catch (error: unknown) {
      const failureMsg = extractErrorText(
        error,
        "OTP verification failed. Please check the 6-digit code and retry."
      );
      setOtpVerified(false);
      setDeletionToken("");
      setTokenSecondsLeft(0);
      setPreview(null);
      setOtpError(failureMsg);
      setStatusMessage({ type: "error", text: failureMsg });
    } finally {
      setVerifyingOtp(false);
    }
  };

  const blockers = useMemo(() => normalizeDisplayItems(preview?.blockers), [preview]);
  const warnings = useMemo(() => normalizeDisplayItems(preview?.warnings), [preview]);
  const willBeDeleted = useMemo(() => normalizeDisplayItems(preview?.will_be_deleted), [preview]);
  const willBeRetained = useMemo(() => normalizeDisplayItems(preview?.will_be_retained), [preview]);

  const tokenExpired = otpVerified && Boolean(deletionToken) && tokenSecondsLeft <= 0;
  const blockedByBackend = preview ? preview.can_delete === false || blockers.length > 0 : false;
  const canDelete =
    otpVerified &&
    Boolean(deletionToken) &&
    !tokenExpired &&
    !blockedByBackend &&
    acknowledgedTerms &&
    !deleting &&
    !deletionReceipt;

  const openConfirmDialog = () => {
    if (!canDelete) return;
    setConfirmText("");
    confirmDialogRef.current?.showModal();
  };

  const closeConfirmDialog = () => {
    if (confirmDialogRef.current?.open) {
      confirmDialogRef.current.close();
    }
  };

  const handleDialogClose = () => {
    setConfirmText("");
    if (confirmDialogRef.current) {
      confirmDialogRef.current.returnValue = "";
    }
  };

  const clearWebSessionIfPresent = () => {
    if (typeof window === "undefined") return;
    const authKeys = [
      "apiKey",
      "api_key",
      "apiSecret",
      "api_secret",
      "token",
      "authToken",
      "access_token",
      "currentUser",
      "userEmail",
      "email",
      "user",
      "userRole",
      "isOnboarded",
      "userFullName",
      "operational_profile",
    ];
    authKeys.forEach((k) => {
      try {
        localStorage.removeItem(k);
      } catch {
        // ignore storage errors
      }
    });
  };

  const handleConfirmDelete = async () => {
    if (!otpVerified || !deletionToken || confirmText.trim() !== "DELETE") return;
    setDeleting(true);
    setStatusMessage(null);

    try {
      const payload =
        channel === "mobile"
          ? {
              mobile_no: normalizeMobileInput(mobileNo),
              deletion_token: deletionToken,
              confirm_text: "DELETE",
              reason: reason || undefined,
            }
          : {
              email: email.trim().toLowerCase(),
              deletion_token: deletionToken,
              confirm_text: "DELETE",
              reason: reason || undefined,
            };

      const res = await confirmAccountDeletion(payload);

      closeConfirmDialog();

      if (res?.success === false) {
        throw new Error(res?.message || "Failed to delete account.");
      }

      clearWebSessionIfPresent();

      const receiptData = res?.receipt || res;
      const successMsg =
        (typeof res?.message === "string" && res.message) ||
        "Your StrideNex account and personal data have been permanently deleted.";

      setDeletionReceipt({
        message: successMsg,
        receipt: receiptData,
      });
      setStatusMessage({
        type: "success",
        text: successMsg,
      });
    } catch (error: unknown) {
      closeConfirmDialog();
      setStatusMessage({
        type: "error",
        text: extractErrorText(
          error,
          "An error occurred while confirming account deletion."
        ),
      });
    } finally {
      setDeleting(false);
    }
  };

  const activeIdentifier =
    channel === "mobile"
      ? `+91 ${normalizeMobileInput(mobileNo)}`
      : email.trim().toLowerCase();

  const currentStep = deletionReceipt ? 3 : otpVerified ? 3 : otpSent ? 2 : 1;

  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white">
      {/* Hero Banner matching Legal Pages */}
      <div className="bg-gradient-to-r from-navy to-royal text-white py-16 px-6">
        <div className="max-w-7xl mx-auto">
          <div className="flex items-center gap-2 text-accent-light mb-4 text-sm font-medium">
            <Link href="/" className="hover:underline">
              Home
            </Link>
            <ChevronRight className="w-4 h-4" />
            <span>Delete Account</span>
          </div>
          <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
            <div>
              <h1 className="text-4xl md:text-5xl font-bold mb-4 font-display">
                Delete Your StrideNex Account
              </h1>
              <p className="text-xl text-white/85 max-w-3xl leading-relaxed">
                Verify your registered email address or mobile number with a
                6-digit OTP, review your personalized data removal preview, and
                confirm permanent deletion.
              </p>
            </div>
            <div className="flex flex-wrap gap-3 text-xs font-semibold shrink-0">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/25 text-white">
                <ShieldCheck className="w-4 h-4 text-emerald-300" />
                DPDP Act 2023 Compliant
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 border border-white/25 text-white">
                <Mail className="w-4 h-4 text-accent-light" />
                6-Digit Email / SMS OTP
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Main Two-Column Content */}
      <div className="max-w-7xl mx-auto px-6 py-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left: Terms of Account Deletion + Personalized Preview when verified */}
        <section
          aria-labelledby="terms-of-deletion-heading"
          className="lg:col-span-7 bg-white rounded-2xl shadow-xl border border-primary/10 p-6 md:p-10 space-y-8"
        >
          <div className="bg-red-50 rounded-xl p-5 border-l-4 border-red-600 flex items-start gap-3">
            <AlertTriangle
              className="w-6 h-6 text-red-600 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div>
              <h2
                id="terms-of-deletion-heading"
                className="text-lg font-bold text-red-900"
              >
                Terms of Account Deletion — Please Read Carefully
              </h2>
              <p className="text-sm text-red-800/90 mt-1 leading-relaxed">
                Deleting your StrideNex account is{" "}
                <strong>permanent and irreversible</strong>. Once confirmed,
                your personal details are scrubbed/deleted, upcoming sessions are
                cancelled, active billing packages expire, and all sessions &amp;
                API keys are immediately revoked.
              </p>
            </div>
          </div>

          {/* Personalized Account Preview returned after OTP verification */}
          {preview && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-5 md:p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-navy/10 text-navy flex items-center justify-center">
                    <UserCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-navy">
                      {preview.user?.full_name || "Verified Account"}
                    </h3>
                    <p className="text-xs text-slate-600">
                      {[preview.user?.email, preview.user?.mobile_no]
                        .filter(Boolean)
                        .join(" • ") || activeIdentifier}
                    </p>
                  </div>
                </div>
                {Array.isArray(preview.user?.user_types) &&
                  preview.user.user_types.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {preview.user.user_types.map((t, idx) => (
                        <span
                          key={idx}
                          className="px-2.5 py-1 rounded-full bg-white border border-slate-200 text-xs font-semibold text-navy"
                        >
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
              </div>

              {blockers.length > 0 && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-red-900">
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
                    <span>Blockers Preventing Account Deletion</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs md:text-sm text-red-800">
                    {blockers.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {warnings.length > 0 && (
                <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2">
                  <div className="flex items-center gap-2 text-sm font-bold text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>Important Warnings Before Proceeding</span>
                  </div>
                  <ul className="list-disc pl-5 space-y-1 text-xs md:text-sm text-amber-900/90">
                    {warnings.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {willBeDeleted.length > 0 && (
                  <div className="rounded-xl bg-white border border-red-100 p-4 space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-red-700">
                      Will Be Scrubbed / Deleted
                    </h4>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                      {willBeDeleted.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {willBeRetained.length > 0 && (
                  <div className="rounded-xl bg-white border border-slate-200 p-4 space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-600">
                      Retained (Anonymized / Statutory)
                    </h4>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700">
                      {willBeRetained.map((item, idx) => (
                        <li key={idx}>{item}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="space-y-6 text-slate-700">
            <article className="border-b border-slate-100 pb-6">
              <h3 className="text-xl font-bold text-navy mb-3">
                1. Data &amp; Content Permanently Erased
              </h3>
              <p className="text-sm md:text-base mb-3 leading-relaxed">
                Completing account deletion scrubs and removes access across all
                StrideNex platforms (StrideNex Web Portal, Mobile App, and
                StrideNex Blue across Student, College, Industry, Mentor,
                Entrepreneur, Partner, and Worker accounts), including:
              </p>
              <ul className="space-y-2 text-sm md:text-base list-disc pl-5 text-slate-600">
                <li>
                  Personal profile identity, PII, login credentials, API keys,
                  and profile photographs.
                </li>
                <li>
                  Academic records, uploaded resumes, documents, skill ledger
                  progress, assessments, and AI guidance history.
                </li>
                <li>
                  Upcoming mentorship sessions (cancelled automatically) and
                  personal activity preferences.
                </li>
              </ul>
            </article>

            <article className="border-b border-slate-100 pb-6">
              <h3 className="text-xl font-bold text-navy mb-3">
                2. Subscriptions, Credits &amp; Payouts
              </h3>
              <ul className="space-y-2 text-sm md:text-base list-disc pl-5 text-slate-600">
                <li>
                  Active billing packages expire immediately upon deletion
                  without automatic prorated refunds unless covered under our{" "}
                  <Link
                    href="/terms-of-use"
                    className="text-accent font-medium hover:underline"
                  >
                    Terms of Use
                  </Link>
                  .
                </li>
                <li>
                  Unused credits, referral codes, and promotional vouchers are
                  forfeited permanently.
                </li>
                <li>
                  For Mentors and Partners, pending payouts or active blockers
                  returned in your account preview should be reviewed before
                  confirming deletion.
                </li>
              </ul>
            </article>

            <article className="border-b border-slate-100 pb-6">
              <h3 className="text-xl font-bold text-navy mb-3">
                3. Institutional &amp; Shared Workspaces
              </h3>
              <p className="text-sm md:text-base leading-relaxed text-slate-600">
                Shared organization, venture, or statutory billing/payout records
                may be preserved in anonymized form where required to keep shared
                institutional workflows intact and maintain audit integrity.
              </p>
            </article>

            <article className="border-b border-slate-100 pb-6">
              <h3 className="text-xl font-bold text-navy mb-3">
                4. Statutory Retention Exceptions
              </h3>
              <p className="text-sm md:text-base leading-relaxed text-slate-600">
                In accordance with the{" "}
                <strong>Digital Personal Data Protection Act, 2023</strong> and
                applicable Indian tax/accounting regulations, StrideNex preserves
                anonymized billing invoices, payout records, and compliance logs
                strictly for statutory retention periods. Review our{" "}
                <Link
                  href="/privacy-policy"
                  className="text-accent font-medium hover:underline"
                >
                  Privacy Policy
                </Link>{" "}
                for full details.
              </p>
            </article>

            <article>
              <h3 className="text-xl font-bold text-navy mb-3">
                5. Identity Verification &amp; Support
              </h3>
              <p className="text-sm md:text-base leading-relaxed text-slate-600">
                You must verify ownership of your registered email address or
                mobile number via a 6-digit OTP (10-minute expiry). Any user
                with a registered email can verify via Email Address, or verify
                via Mobile Number if registered with a mobile number.
                Administrator and System Manager accounts are protected against
                self-service deletion. Need help? Contact{" "}
                <a
                  href="mailto:info@stridenex.ai"
                  className="text-accent font-semibold hover:underline"
                >
                  info@stridenex.ai
                </a>
                .
              </p>
            </article>
          </div>
        </section>

        {/* Right: Interactive Verification & Deletion Card */}
        <aside className="lg:col-span-5 lg:sticky lg:top-24">
          <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
            {/* Card Header + 3-Step Indicator */}
            <div className="bg-slate-900 text-white px-6 py-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-red-500/20 border border-red-400/30 flex items-center justify-center shrink-0">
                  <ShieldAlert
                    className="w-5 h-5 text-red-400"
                    aria-hidden="true"
                  />
                </div>
                <div>
                  <h2 className="text-lg font-bold">
                    Verify Identity &amp; Delete Account
                  </h2>
                  <p className="text-xs text-slate-300 mt-0.5">
                    Step {currentStep} of 3:{" "}
                    {deletionReceipt
                      ? "Account Deleted"
                      : currentStep === 1
                        ? channel === "mobile"
                          ? "Enter Mobile Number"
                          : "Enter Email ID"
                        : currentStep === 2
                          ? "Verify 6-Digit OTP"
                          : "Confirm Account Deletion"}
                  </p>
                </div>
              </div>

              <ol
                aria-label="Account deletion progress"
                className="grid grid-cols-3 gap-2 mt-5 text-xs font-semibold"
              >
                <li
                  className={`rounded-lg px-2.5 py-2 text-center border ${
                    otpSent || otpVerified
                      ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                      : "bg-white/10 border-white/25 text-white"
                  }`}
                >
                  1. {channel === "mobile" ? "Mobile" : "Email"}
                </li>
                <li
                  className={`rounded-lg px-2.5 py-2 text-center border ${
                    otpVerified
                      ? "bg-emerald-500/20 border-emerald-400/40 text-emerald-200"
                      : otpSent
                        ? "bg-accent/25 border-accent/60 text-white"
                        : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  2. Verify OTP
                </li>
                <li
                  className={`rounded-lg px-2.5 py-2 text-center border ${
                    otpVerified
                      ? "bg-red-500/25 border-red-400/50 text-red-100"
                      : "bg-white/5 border-white/10 text-slate-400"
                  }`}
                >
                  3. Delete
                </li>
              </ol>
            </div>

            <div className="p-6 space-y-6">
              {!deletionReceipt ? (
                <>
                  {/* Channel Selector: Email Address vs Mobile Number */}
                  <fieldset className="space-y-2">
                    <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
                      Verify Account Using
                    </legend>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        aria-pressed={channel === "email"}
                        onClick={() => handleChannelChange("email")}
                        disabled={deleting}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-royal/40 ${
                          channel === "email"
                            ? "bg-navy text-white border-navy shadow-sm"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        <Mail className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Email Address</span>
                      </button>
                      <button
                        type="button"
                        aria-pressed={channel === "mobile"}
                        onClick={() => handleChannelChange("mobile")}
                        disabled={deleting}
                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-royal/40 ${
                          channel === "mobile"
                            ? "bg-navy text-white border-navy shadow-sm"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                        <span>Mobile Number</span>
                      </button>
                    </div>
                  </fieldset>

                  {/* Step 1: Email or Mobile Entry + Request OTP */}
                  <form onSubmit={handleSendOtp} noValidate className="space-y-3">
                    {channel === "email" ? (
                      <div>
                        <label
                          htmlFor="delete-email"
                          className="block text-sm font-semibold text-navy mb-1"
                        >
                          Registered Email ID <span className="text-red-600">*</span>
                        </label>
                        <p
                          id="delete-email-hint"
                          className="text-xs text-slate-500 mb-2"
                        >
                          Enter your registered email address (works for both
                          StrideNex and StrideNex Blue accounts).
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <input
                            id="delete-email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            autoCorrect="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            required
                            aria-describedby={
                              emailError && emailTouched
                                ? "delete-email-hint delete-email-error"
                                : "delete-email-hint"
                            }
                            aria-invalid={
                              emailTouched && Boolean(emailError) ? "true" : "false"
                            }
                            value={email}
                            onChange={(e) => handleEmailChange(e.target.value)}
                            onBlur={() => {
                              setEmailTouched(true);
                              setEmailError(validateEmailValue(email));
                            }}
                            placeholder="you@example.com"
                            disabled={deleting}
                            className={`flex-1 min-h-[48px] px-3.5 rounded-xl border text-sm text-slate-900 bg-white placeholder:text-slate-400 focus:outline-none focus-visible:ring-2 ${
                              emailTouched && emailError
                                ? "border-red-500 focus-visible:ring-red-500/40"
                                : otpVerified
                                  ? "border-emerald-500 bg-emerald-50/40 focus-visible:ring-emerald-500/40"
                                  : "border-slate-300 focus-visible:ring-royal/40"
                            }`}
                          />
                          <button
                            type="submit"
                            disabled={sendingOtp || deleting || resendCooldown > 0}
                            className="min-h-[48px] px-4 rounded-xl bg-navy hover:bg-royal text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-navy"
                          >
                            {sendingOtp
                              ? "Sending..."
                              : otpSent
                                ? resendCooldown > 0
                                  ? `Resend (${resendCooldown}s)`
                                  : "Resend OTP"
                                : "Send OTP"}
                          </button>
                        </div>
                        {emailTouched && emailError ? (
                          <p
                            id="delete-email-error"
                            className="text-xs font-medium text-red-600 mt-1.5"
                          >
                            {emailError}
                          </p>
                        ) : null}
                      </div>
                    ) : (
                      <div>
                        <label
                          htmlFor="delete-mobile"
                          className="block text-sm font-semibold text-navy mb-1"
                        >
                          Registered Mobile Number <span className="text-red-600">*</span>
                        </label>
                        <p
                          id="delete-mobile-hint"
                          className="text-xs text-slate-500 mb-2"
                        >
                          Enter your registered 10-digit mobile number to
                          receive a 6-digit SMS OTP.
                        </p>
                        <div className="flex flex-col sm:flex-row gap-2.5">
                          <div
                            className={`flex flex-1 items-center rounded-xl border bg-white overflow-hidden focus-within:ring-2 ${
                              mobileTouched && mobileError
                                ? "border-red-500 focus-within:ring-red-500/40"
                                : otpVerified
                                  ? "border-emerald-500 bg-emerald-50/40 focus-within:ring-emerald-500/40"
                                  : "border-slate-300 focus-within:ring-royal/40"
                            }`}
                          >
                            <span className="px-3 text-sm font-bold text-slate-700 bg-slate-50 border-r border-slate-200 self-stretch flex items-center select-none">
                              +91
                            </span>
                            <input
                              id="delete-mobile"
                              name="mobile_no"
                              type="tel"
                              inputMode="numeric"
                              autoComplete="tel-national"
                              pattern="[0-9]{10}"
                              maxLength={10}
                              required
                              aria-describedby={
                                mobileError && mobileTouched
                                  ? "delete-mobile-hint delete-mobile-error"
                                  : "delete-mobile-hint"
                              }
                              aria-invalid={
                                mobileTouched && Boolean(mobileError) ? "true" : "false"
                              }
                              value={mobileNo}
                              onChange={(e) => handleMobileChange(e.target.value)}
                              onBlur={() => {
                                setMobileTouched(true);
                                setMobileError(validateMobileValue(mobileNo));
                              }}
                              placeholder="9876543210"
                              disabled={deleting}
                              className="flex-1 min-h-[48px] px-3.5 text-sm font-mono tracking-wide text-slate-900 bg-transparent placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400 focus:outline-none"
                            />
                          </div>
                          <button
                            type="submit"
                            disabled={sendingOtp || deleting || resendCooldown > 0}
                            className="min-h-[48px] px-4 rounded-xl bg-navy hover:bg-royal text-white text-sm font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-navy"
                          >
                            {sendingOtp
                              ? "Sending..."
                              : otpSent
                                ? resendCooldown > 0
                                  ? `Resend (${resendCooldown}s)`
                                  : "Resend OTP"
                                : "Send OTP"}
                          </button>
                        </div>
                        {mobileTouched && mobileError ? (
                          <p
                            id="delete-mobile-error"
                            className="text-xs font-medium text-red-600 mt-1.5"
                          >
                            {mobileError}
                          </p>
                        ) : null}
                      </div>
                    )}

                    <div aria-live="polite">
                      {otpSent && otpSentBanner && !otpVerified ? (
                        <div className="mt-2.5 rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs text-emerald-900">
                          <div className="flex items-center gap-2 min-w-0">
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
                            <span className="font-semibold">{otpSentBanner}</span>
                          </div>
                          <span className="font-mono font-bold text-emerald-800 shrink-0 bg-emerald-100 px-2 py-0.5 rounded-md">
                            {otpExpiresSecondsLeft > 0
                              ? `Expires ${formatCountdown(otpExpiresSecondsLeft)}`
                              : "OTP Expired"}
                          </span>
                        </div>
                      ) : null}
                    </div>
                  </form>

                  {/* Step 2: Single 6-Digit Numeric OTP Input */}
                  <form
                    onSubmit={handleVerifyOtp}
                    noValidate
                    className={`space-y-3 rounded-xl border p-4 transition-colors ${
                      otpVerified
                        ? "bg-emerald-50/70 border-emerald-200"
                        : otpSent
                          ? "bg-slate-50 border-slate-200"
                          : "bg-slate-50/50 border-slate-200/70 opacity-75"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <label
                        htmlFor="delete-otp"
                        className="block text-sm font-semibold text-navy"
                      >
                        6-Digit Verification Code (OTP)
                      </label>
                      {otpVerified && (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                          <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                          Verified
                          {tokenSecondsLeft > 0
                            ? ` (${formatCountdown(tokenSecondsLeft)})`
                            : ""}
                        </span>
                      )}
                    </div>
                    <p id="delete-otp-hint" className="text-xs text-slate-500">
                      {otpSent
                        ? channel === "mobile"
                          ? "Enter the 6-digit numeric SMS OTP sent to your mobile number (expires in 10 minutes)."
                          : "Enter the 6-digit numeric code sent to your email (expires in 10 minutes)."
                        : channel === "mobile"
                          ? "Send an SMS OTP to your mobile number first to unlock verification."
                          : "Send an OTP to your email address first to unlock verification."}
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <input
                        id="delete-otp"
                        name="otp"
                        type="text"
                        inputMode="numeric"
                        autoComplete="one-time-code"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        disabled={!otpSent || otpVerified || verifyingOtp || deleting}
                        aria-describedby={
                          otpError && otpTouched
                            ? "delete-otp-hint delete-otp-error"
                            : "delete-otp-hint"
                        }
                        aria-invalid={
                          otpTouched && Boolean(otpError) ? "true" : "false"
                        }
                        value={otp}
                        onChange={(e) => handleOtpChange(e.target.value)}
                        onBlur={() => {
                          if (otpSent) {
                            setOtpTouched(true);
                            setOtpError(validateOtpValue(otp));
                          }
                        }}
                        placeholder="6-digit OTP"
                        className={`flex-1 min-h-[48px] px-3.5 rounded-xl border text-base tracking-widest font-mono text-slate-900 bg-white placeholder:text-slate-400 placeholder:tracking-normal placeholder:font-sans focus:outline-none focus-visible:ring-2 disabled:bg-slate-100 disabled:text-slate-400 ${
                          otpTouched && otpError
                            ? "border-red-500 focus-visible:ring-red-500/40"
                            : "border-slate-300 focus-visible:ring-royal/40"
                        }`}
                      />
                      <button
                        type="submit"
                        disabled={
                          !otpSent ||
                          otpVerified ||
                          verifyingOtp ||
                          deleting ||
                          otp.trim().length !== 6
                        }
                        className="min-h-[48px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors disabled:bg-slate-200 disabled:text-slate-500 disabled:cursor-not-allowed whitespace-nowrap focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-emerald-600"
                      >
                        {verifyingOtp
                          ? "Verifying..."
                          : otpVerified
                            ? "Verified"
                            : "Verify OTP"}
                      </button>
                    </div>
                    {otpTouched && otpError ? (
                      <p
                        id="delete-otp-error"
                        className="text-xs font-medium text-red-600"
                      >
                        {otpError}
                      </p>
                    ) : null}
                    <div aria-live="polite">
                      {otpVerified && otpVerifiedBanner ? (
                        <div className="rounded-lg bg-emerald-100/80 border border-emerald-200 px-3 py-2 flex items-center gap-2 text-xs font-semibold text-emerald-900">
                          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                          <span>{otpVerifiedBanner}</span>
                        </div>
                      ) : null}
                    </div>
                    {tokenExpired && (
                      <p className="text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2.5">
                        Your deletion session expired. Click Resend OTP above to
                        generate a fresh verification token.
                      </p>
                    )}
                  </form>

                  {/* Step 3: Reason, Terms Acknowledgment & Activated Delete Button */}
                  <div className="space-y-4 pt-1 border-t border-slate-100">
                    <div>
                      <label
                        htmlFor="delete-reason"
                        className="block text-sm font-semibold text-navy mb-1"
                      >
                        Reason for Deletion{" "}
                        <span className="text-xs font-normal text-slate-500">
                          (Optional)
                        </span>
                      </label>
                      <p id="delete-reason-hint" className="text-xs text-slate-500 mb-2">
                        Helps us improve StrideNex across future releases.
                      </p>
                      <select
                        id="delete-reason"
                        name="reason"
                        aria-describedby="delete-reason-hint"
                        value={reason}
                        onChange={(e) => setReason(e.target.value)}
                        disabled={deleting}
                        className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 focus:outline-none focus-visible:ring-2 focus-visible:ring-royal/40"
                      >
                        <option value="">Select a reason (optional)</option>
                        {DELETION_REASONS.map((item) => (
                          <option key={item} value={item}>
                            {item}
                          </option>
                        ))}
                      </select>
                    </div>

                    <label
                      htmlFor="delete-acknowledge"
                      className="flex items-start gap-3 p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 cursor-pointer hover:bg-slate-50 transition-colors"
                    >
                      <input
                        id="delete-acknowledge"
                        name="acknowledgedTerms"
                        type="checkbox"
                        checked={acknowledgedTerms}
                        onChange={(e) => setAcknowledgedTerms(e.target.checked)}
                        disabled={deleting}
                        className="mt-0.5 h-5 w-5 rounded border-slate-300 text-red-600 focus:ring-red-500 shrink-0"
                      />
                      <span className="text-xs md:text-sm text-slate-700 leading-relaxed">
                        I have read the <strong>Terms of Account Deletion</strong>{" "}
                        and my account preview, and understand that deleting my
                        account is permanent.
                      </span>
                    </label>

                    <button
                      type="button"
                      onClick={openConfirmDialog}
                      disabled={!canDelete}
                      className={`w-full min-h-[50px] px-5 rounded-xl text-sm font-bold flex items-center justify-center gap-2 transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                        canDelete
                          ? "bg-red-600 hover:bg-red-700 text-white shadow-lg shadow-red-600/20 focus-visible:ring-red-600 cursor-pointer"
                          : "bg-slate-100 text-slate-400 border border-slate-200 cursor-not-allowed"
                      }`}
                    >
                      {otpVerified && !blockedByBackend ? (
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      ) : (
                        <Lock className="w-4 h-4" aria-hidden="true" />
                      )}
                      <span>
                        {deleting ? "Deleting Account..." : "Delete Account"}
                      </span>
                    </button>

                    {!otpVerified && (
                      <p className="text-xs text-slate-500 text-center flex items-center justify-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>
                          Button activates once your {channel === "mobile" ? "Mobile SMS OTP" : "Email OTP"} is verified and
                          terms are checked.
                        </span>
                      </p>
                    )}
                  </div>
                </>
              ) : (
                /* Deletion Receipt Panel */
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <CheckCircle2
                      className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <h3 className="text-base font-bold text-emerald-950">
                        Account Deletion Receipt
                      </h3>
                      <p className="text-xs md:text-sm text-emerald-900 mt-1 leading-relaxed">
                        {deletionReceipt.message}
                      </p>
                    </div>
                  </div>

                  {deletionReceipt.receipt &&
                    typeof deletionReceipt.receipt === "object" && (
                      <div className="space-y-3 text-xs text-slate-700">
                        <div className="bg-white rounded-lg border border-emerald-200/80 p-3 space-y-2">
                          {deletionReceipt.receipt.deleted_at && (
                            <div className="flex items-center justify-between gap-3">
                              <span className="font-semibold text-slate-500">
                                Deleted At
                              </span>
                              <span className="font-mono text-slate-900 text-right">
                                {new Date(
                                  deletionReceipt.receipt.deleted_at
                                ).toLocaleString()}
                              </span>
                            </div>
                          )}
                          {Array.isArray(deletionReceipt.receipt.user_types) &&
                            deletionReceipt.receipt.user_types.length > 0 && (
                              <div className="flex items-center justify-between gap-3">
                                <span className="font-semibold text-slate-500">
                                  Account Types
                                </span>
                                <span className="font-semibold text-slate-900 text-right">
                                  {deletionReceipt.receipt.user_types.join(", ")}
                                </span>
                              </div>
                            )}
                          {deletionReceipt.receipt.deleted_summary &&
                            typeof deletionReceipt.receipt.deleted_summary ===
                              "object" && (
                              <div className="pt-2 border-t border-slate-100">
                                <p className="font-bold text-slate-700 mb-1.5">
                                  Removed Records Summary
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {Object.entries(
                                    deletionReceipt.receipt.deleted_summary as Record<
                                      string,
                                      unknown
                                    >
                                  )
                                    .filter(([, count]) => Number(count) > 0)
                                    .map(([key, count]) => (
                                      <span
                                        key={key}
                                        className="px-2 py-0.5 rounded bg-red-50 border border-red-100 text-red-800 capitalize"
                                      >
                                        {key.replace(/_/g, " ")}: {String(count)}
                                      </span>
                                    ))}
                                  {Object.values(
                                    deletionReceipt.receipt.deleted_summary as Record<
                                      string,
                                      unknown
                                    >
                                  ).every((count) => Number(count) === 0) && (
                                    <span className="text-slate-500">
                                      Profile &amp; personal credentials scrubbed
                                    </span>
                                  )}
                                </div>
                              </div>
                            )}
                          {deletionReceipt.receipt.retained_summary &&
                            typeof deletionReceipt.receipt.retained_summary ===
                              "object" &&
                            Object.values(
                              deletionReceipt.receipt.retained_summary as Record<
                                string,
                                unknown
                              >
                            ).some((count) => Number(count) > 0) && (
                              <div className="pt-2 border-t border-slate-100">
                                <p className="font-bold text-slate-700 mb-1.5">
                                  Anonymized Legal / Billing Records
                                </p>
                                <div className="flex flex-wrap gap-1.5">
                                  {Object.entries(
                                    deletionReceipt.receipt
                                      .retained_summary as Record<string, unknown>
                                  )
                                    .filter(([, count]) => Number(count) > 0)
                                    .map(([key, count]) => (
                                      <span
                                        key={key}
                                        className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 text-slate-700 capitalize"
                                      >
                                        {key.replace(/_/g, " ")}: {String(count)}
                                      </span>
                                    ))}
                                </div>
                              </div>
                            )}
                        </div>

                        {deletionReceipt.receipt.retention_policy_note && (
                          <div className="bg-white/90 rounded-lg border border-emerald-200/80 p-3 text-slate-600 leading-relaxed">
                            <p className="font-bold text-slate-800 mb-1">
                              Retention Policy Note
                            </p>
                            <p>
                              {String(
                                deletionReceipt.receipt.retention_policy_note
                              )}
                            </p>
                          </div>
                        )}
                      </div>
                    )}

                  <Link
                    href="/"
                    className="w-full min-h-[46px] rounded-xl bg-navy hover:bg-royal text-white text-sm font-semibold flex items-center justify-center transition-colors"
                  >
                    Return to Home
                  </Link>
                </div>
              )}

              {/* Polite Live Status Region */}
              <div aria-live="polite" className="min-h-[1px]">
                {statusMessage && !deletionReceipt && (
                  <div
                    className={`rounded-xl p-3.5 text-xs md:text-sm border flex items-start gap-2.5 ${
                      statusMessage.type === "success"
                        ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                        : statusMessage.type === "error"
                          ? "bg-red-50 border-red-200 text-red-800"
                          : "bg-blue-50 border-blue-200 text-blue-900"
                    }`}
                  >
                    {statusMessage.type === "success" ? (
                      <CheckCircle2
                        className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : statusMessage.type === "error" ? (
                      <AlertTriangle
                        className="w-4 h-4 text-red-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    ) : (
                      <Info
                        className="w-4 h-4 text-blue-600 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                    )}
                    <span className="leading-relaxed">{statusMessage.text}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </aside>
      </div>

      {/* Accessible Native Modal Confirmation Dialog */}
      <dialog
        ref={confirmDialogRef}
        aria-labelledby="confirm-delete-title"
        aria-describedby="confirm-delete-desc"
        onClose={handleDialogClose}
        onClick={(e) => {
          if (e.target === confirmDialogRef.current) {
            closeConfirmDialog();
          }
        }}
        className="w-[calc(100%-2rem)] max-w-md rounded-2xl border border-slate-200 bg-white p-0 shadow-2xl m-auto"
      >
        <div className="p-6 space-y-4">
          <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 flex items-center justify-center">
            <Trash2 className="w-6 h-6" aria-hidden="true" />
          </div>

          <div>
            <h1
              id="confirm-delete-title"
              className="text-xl font-bold text-slate-900"
            >
              Confirm Permanent Account Deletion
            </h1>
            <p
              id="confirm-delete-desc"
              className="text-sm text-slate-600 mt-2 leading-relaxed"
            >
              You are about to permanently delete the StrideNex account
              registered to{" "}
              <strong className="text-slate-900 break-all">
                {activeIdentifier}
              </strong>
              . Upcoming sessions will be cancelled, active billing packages will
              expire, and all sessions and API keys will be revoked immediately.
            </p>
          </div>

          <div>
            <label
              htmlFor="confirm-delete-text"
              className="block text-sm font-semibold text-slate-900 mb-1"
            >
              Final Confirmation <span className="text-red-600">*</span>
            </label>
            <p id="confirm-delete-text-hint" className="text-xs text-slate-500 mb-2">
              Type <strong className="font-mono text-slate-800">DELETE</strong> in
              uppercase to enable deletion.
            </p>
            <input
              id="confirm-delete-text"
              name="confirm_text"
              type="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              aria-describedby="confirm-delete-text-hint"
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              disabled={deleting}
              className="w-full min-h-[46px] px-3.5 rounded-xl border border-slate-300 font-mono text-sm text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40"
            />
          </div>

          <div className="flex flex-col-reverse sm:flex-row gap-3 pt-2">
            <button
              type="button"
              autoFocus
              onClick={closeConfirmDialog}
              disabled={deleting}
              className="flex-1 min-h-[48px] px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-400"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting || confirmText.trim() !== "DELETE"}
              className="flex-1 min-h-[48px] px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold transition-colors disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-red-600"
            >
              {deleting ? "Deleting..." : "Yes, Delete Account"}
            </button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
