"use client";
import { ApplyConfirmation, useApplyResume } from "./ApplyResumeField";
import { OpportunityBadge, OpportunityStatusFilter } from "./OpportunityStatus";
import { ApplicationHistory, OpportunityViews } from "./ApplicationHistory";
import { Pagination } from "@/components/ui/Pagination";
import { useOpportunityPage } from "@/hooks/useOpportunityPage";
import {
  browseStatus,
  applicationError,
  checkApplicationResponse,
} from "@/utils/opportunity";
/* eslint-disable @typescript-eslint/no-explicit-any */
/* eslint-disable @typescript-eslint/no-unused-vars */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, Variants } from "framer-motion";

import {
  Briefcase,
  Send,
  CheckCircle2,
  Calendar,
  MapPin,
  Clock,
  IndianRupee,
  Loader2,
  Info,
  Building2,
  Globe,
  Zap,
  Target,
  GraduationCap,
  X,
  Search,
} from "lucide-react";
import StatsWidget from "@/components/dashboards/widgets/StatsWidget";
import { BaseCard } from "@/components/dashboards/shared/BaseCard";
import { OfferLetterModal } from "@/components/dashboards/shared/OfferLetterModal";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  getStudentInternshipList,
  applyOpportunity,
  getStudentByEmail,
  updateApplicationStatus,
} from "@/services/student.services";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

const container: Variants = {
  hidden: { opacity: 0 },
  show: {
    opacity: 1,
    transition: {
      staggerChildren: 0.1,
    },
  },
};

const item: Variants = {
  hidden: { opacity: 0, y: 20 },
  show: { opacity: 1, y: 0 },
};

export default function InternshipTabContent() {
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [acceptingOffer, setAcceptingOffer] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [successfullyApplied, setSuccessfullyApplied] = useState<string[]>([]);
  const [workModeFilter, setWorkModeFilter] = useState("All");

  const [selectedInternship, setSelectedInternship] = useState<any>(null);
  const [showDetails, setShowDetails] = useState(false);
  const [matchMyProfile, setMatchMyProfile] = useState(false);
  const [skillFilter, setSkillFilter] = useState("");

  // Offer Letter State
  const [showOfferModal, setShowOfferModal] = useState(false);
  const [offerPdfUrl, setOfferPdfUrl] = useState<string | null>(null);
  const [loadingOffer, setLoadingOffer] = useState(false);
  const [selectedOfferApp, setSelectedOfferApp] = useState<{
    item: any;
    type: string;
  } | null>(null);
  const [rejectingOffer, setRejectingOffer] = useState<string | null>(null);

  const getApplicationName = (item: any, type: string) => {
    if (item.application) return item.application;
    if (item.application_name) return item.application_name;
    if (item.application_id) return item.application_id;

    const match = studentApplications.find((app) => {
      if (type === "Internship") {
        return app.internship === item.name;
      }
      if (type === "Project") {
        return app.project === item.name;
      }
      if (type === "Job") {
        return app.job_profile === item.name;
      }
      return false;
    });
    return match?.name || null;
  };

  const handleAcceptOffer = async (item: any, type: string) => {
    const appName = getApplicationName(item, type);
    if (!appName) {
      alert("Application ID not found. Please try refreshing the page.");
      return;
    }

    if (!confirm("Are you sure you want to accept this offer?")) {
      return;
    }

    try {
      setAcceptingOffer(item.name);
      await updateApplicationStatus(appName, "Accepted");
      alert("Congratulations! You have accepted the offer.");
      refresh();
    } catch (err: any) {
      console.error("Error accepting offer:", err);
      alert(err.message || "Failed to accept the offer. Please try again.");
    } finally {
      setAcceptingOffer(null);
      setShowOfferModal(false);
    }
  };

  const handleRejectOffer = async (item: any, type: string) => {
    const appName = getApplicationName(item, type);
    if (!appName) return;

    if (
      !confirm(
        "Are you sure you want to reject this offer? This action cannot be undone.",
      )
    )
      return;

    try {
      setRejectingOffer(item.name);
      await updateApplicationStatus(appName, "Rejected");
      alert("You have rejected the offer.");
      refresh();
    } catch (err: any) {
      console.error("Error rejecting offer:", err);
      alert(err.message || "Failed to reject the offer. Please try again.");
    } finally {
      setRejectingOffer(null);
      setShowOfferModal(false);
    }
  };

  const handleViewOfferLetter = async (item: any, type: string) => {
    setSelectedOfferApp({ item, type });
    setShowOfferModal(true);
    setLoadingOffer(true);
    setOfferPdfUrl(null);

    try {
      const queryParams = new URLSearchParams({
        student: currentUser || "",
        name: item.name || "",
        offer_type: type || "",
        template: type || "",
      }).toString();

      const apiKey =
        typeof window !== "undefined" ? localStorage.getItem("apiKey") : null;
      const apiSecret =
        typeof window !== "undefined"
          ? localStorage.getItem("apiSecret")
          : null;
      const authHeader: Record<string, string> =
        apiKey && apiSecret
          ? { Authorization: `token ${apiKey}:${apiSecret}` }
          : {};

      const apiBase = process.env.NEXT_PUBLIC_API_BASE_URL
        ? process.env.NEXT_PUBLIC_API_BASE_URL.endsWith("/")
          ? process.env.NEXT_PUBLIC_API_BASE_URL
          : process.env.NEXT_PUBLIC_API_BASE_URL + "/"
        : "/";
      const response = await fetch(
        `${apiBase}method/stridenex_app.api_stridenex_app.app.get_offer_letter?${queryParams}`,
        {
          method: "GET",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            ...authHeader,
          },
        },
      );

      if (!response.ok) {
        throw new Error("Failed to load offer letter");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      setOfferPdfUrl(url);
    } catch (err: any) {
      console.error(err);
      alert("Could not load the offer letter.");
      setShowOfferModal(false);
    } finally {
      setLoadingOffer(false);
    }
  };

  const [search, setSearch] = useState("");

  const {
    items: internships,
    studentApplications,
    statistics,
    totalCount,
    loading,
    initialized,
    error,
    pagination,
    refresh,
    history,
    browseFilter,
    setBrowseFilter,
  } = useOpportunityPage(
    "Internship",
    currentUser,
    [search, workModeFilter, matchMyProfile, skillFilter],
    (offset, size, apiStatus) =>
      getStudentInternshipList(
        currentUser || undefined,
        null,
        null,
        null,
        search,
        workModeFilter,
        matchMyProfile,
        skillFilter || undefined,
        offset,
        size,
        apiStatus,
      ),
  );

  useEffect(() => {
    setSuccessfullyApplied([]);
  }, [currentUser]);

  const [pending, setPending] = useState<(typeof internships)[number] | null>(null);
  const [submitError, setSubmitError] = useState("");
  const resume = useApplyResume(pending ? currentUser : null);

  const handleApply = (internship: any) => {
    if (browseStatus(internship) !== "Open") return;
    if (!currentUser) {
      alert("Authentication Required: Please log in to apply for internships.");
      return;
    }

    setSubmitError("");
    setPending(internship);
  };

  const submitApplication = async () => {
    if (!currentUser || !pending || applying || !resume.ready || browseStatus(pending) !== "Open") return;
    setSubmitError("");
    const internship = pending;
    try {
      setApplying(internship.name);
      const payload = {
        student: currentUser,
        opportunity_type: "Internship",
        opportunity_name: internship.name,
        resume: await resume.resolve(),
        notes: "Very interested in this internship, available immediately.",
      };

      const response = await applyOpportunity(payload);

      checkApplicationResponse(response, "Failed to submit application.");
      const result = response?.message ?? response;
      const text = typeof result === "string" ? result : result?.message;
      const success = [response, result].some(
        (value) =>
          value?.success === true ||
          /^(2\d\d|success)$/i.test(String(value?.status)),
      );
      if (
        !success &&
        !(typeof text === "string" && /\bsuccess(ful(ly)?)?\b/i.test(text))
      ) {
        throw new Error(
          applicationError(
            { response: { data: response } },
            "Failed to submit application.",
          ),
        );
      }
      setSuccessfullyApplied((prev) => [...prev, internship.name]);
      showToast("Application sent successfully!", "success");
      refresh();
      setPending(null);
    } catch (err) {
      setSubmitError(applicationError(err, "Failed to submit application. Please try again."));
    } finally {
      setApplying(null);
    }
  };

  // Helper for status styling
  const getStatusConfig = (status: string) => {
    const s = status?.toLowerCase();
    switch (s) {
      case "applied":
        return {
          bg: "bg-blue-50",
          text: "text-blue-600",
          border: "border-blue-100",
          label: "Applied",
        };
      case "shortlisted":
        return {
          bg: "bg-emerald-50",
          text: "text-emerald-600",
          border: "border-emerald-100",
          label: "Shortlisted",
        };
      case "interview scheduled":
        return {
          bg: "bg-purple-50",
          text: "text-purple-600",
          border: "border-purple-100",
          label: "Interview Scheduled",
        };
      case "tech interview":
        return {
          bg: "bg-violet-50",
          text: "text-violet-700",
          border: "border-violet-200",
          label: "Tech Interview",
        };
      case "rejected":
        return {
          bg: "bg-red-50",
          text: "text-red-600",
          border: "border-red-100",
          label: "Rejected",
        };
      case "selected":
        return {
          bg: "bg-amber-50",
          text: "text-amber-600",
          border: "border-amber-100",
          label: "Selected",
        };
      case "accepted":
        return {
          bg: "bg-emerald-50",
          text: "text-emerald-600",
          border: "border-emerald-100",
          label: "Accepted",
        };
      default:
        return {
          bg: "bg-slate-50",
          text: "text-slate-600",
          border: "border-slate-100",
          label: status || "N/A",
        };
    }
  };

  // Stats data - from API statistics
  const statsData = [
    {
      id: 1,
      title: "APPLIED ON THIS PAGE",
      value: internships
        .filter((i) => i.applied_status === "Applied")
        .length.toString(),
      icon: Send,
      color: "blue",
    },
    {
      id: 2,
      title: "SHORTLISTED ON THIS PAGE",
      value: internships
        .filter((i) => i.applied_status === "Shortlisted")
        .length.toString(),
      icon: CheckCircle2,
      color: "emerald",
    },
    {
      id: 3,
      title: "INTERVIEWS",
      value: (statistics.scheduled_interview_count ?? 0).toString(),
      icon: Calendar,
      color: "purple",
    },
    {
      id: 4,
      title: "MATCHING INTERNSHIPS",
      value: totalCount.toString(),
      icon: Briefcase,
      color: "orange",
    },
  ];

  if (!initialized) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[400px] space-y-4">
        <Loader2 className="w-10 h-10 text-orange-500 animate-spin" />
        <p className="text-slate-500 font-medium">
          Fetching best internship opportunities...
        </p>
      </div>
    );
  }

  const offerModal = (
    <OfferLetterModal
      isOpen={showOfferModal}
      onClose={() => {
        setShowOfferModal(false);
        if (offerPdfUrl) URL.revokeObjectURL(offerPdfUrl);
      }}
      pdfUrl={offerPdfUrl}
      isLoading={loadingOffer}
      title="Internship Offer Letter"
      isAccepting={
        !!(selectedOfferApp && acceptingOffer === selectedOfferApp.item.name)
      }
      isRejecting={
        !!(selectedOfferApp && rejectingOffer === selectedOfferApp.item.name)
      }
      onAccept={() =>
        selectedOfferApp &&
        handleAcceptOffer(selectedOfferApp.item, selectedOfferApp.type)
      }
      onReject={() =>
        selectedOfferApp &&
        handleRejectOffer(selectedOfferApp.item, selectedOfferApp.type)
      }
    />
  );

  const content = history.showHistory ? (
    <ApplicationHistory
      history={history}
      totalCount={totalCount}
      pagination={pagination}
      loading={loading}
      error={error}
      refresh={refresh}
      onOffer={handleViewOfferLetter}
    />
  ) : (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Header Section */}
      <motion.div
        variants={item}
        className="flex flex-col md:flex-row items-center justify-between gap-6 px-1"
      >
        <div className="text-center md:text-left">
          <h1 className="text-xl md:text-2xl font-bold text-slate-900 tracking-tight">
            Internship Openings
          </h1>
          <p className="text-xs md:text-sm text-slate-500 font-medium mt-1 opacity-90 font-outfit">
            Apply to top-tier internship opportunities matching your career
            track
          </p>
        </div>

        {/* Search & Filter */}
        <div className="flex flex-col lg:flex-row items-center gap-3 w-full md:w-auto mt-4 md:mt-0">
          <div
            className="flex items-center gap-2 px-3 py-2 bg-white rounded-xl border border-slate-200 shadow-sm h-11 w-full lg:w-auto shrink-0 cursor-pointer"
            onClick={() => setMatchMyProfile(!matchMyProfile)}
          >
            <input
              type="checkbox"
              id="matchProfile"
              checked={matchMyProfile}
              readOnly
              className="w-4 h-4 text-orange-500 rounded focus:ring-orange-500 border-slate-300 pointer-events-none"
            />
            <label
              htmlFor="matchProfile"
              className="text-sm font-medium text-slate-700 cursor-pointer whitespace-nowrap pointer-events-none"
            >
              Match My Profile
            </label>
          </div>

          <div className="relative w-full sm:w-40 lg:w-40 shrink-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              type="text"
              placeholder="Skill (e.g. React)"
              value={skillFilter}
              onChange={(e) => setSkillFilter(e.target.value)}
              className="pl-10 h-11 bg-white border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 focus-visible:ring-orange-500 focus-visible:border-orange-500 shadow-sm"
            />
          </div>

          <div className="relative w-full sm:w-56 lg:w-56 shrink-0">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
            <Input
              type="text"
              placeholder="Search internships..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-10 h-11 bg-white border-slate-200 rounded-xl text-sm font-medium text-slate-800 placeholder:text-slate-400 focus-visible:ring-orange-500 focus-visible:border-orange-500 shadow-sm"
            />
          </div>

          <div className="w-full sm:w-36 lg:w-36 shrink-0">
            <select
              value={workModeFilter}
              onChange={(e) => setWorkModeFilter(e.target.value)}
              className="w-full h-11 px-3 bg-white border border-slate-200 rounded-xl text-sm font-medium text-slate-800 focus:outline-none focus:border-orange-500 focus:ring-1 focus:ring-orange-500 shadow-sm appearance-none"
              style={{
                backgroundImage:
                  'url("data:image/svg+xml;charset=US-ASCII,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20width%3D%22292.4%22%20height%3D%22292.4%22%3E%3Cpath%20fill%3D%22%2394A3B8%22%20d%3D%22M287%2069.4a17.6%2017.6%200%200%200-13-5.4H18.4c-5%200-9.3%201.8-12.9%205.4A17.6%2017.6%200%200%200%200%2082.2c0%205%201.8%209.3%205.4%2012.9l128%20127.9c3.6%203.6%207.8%205.4%2012.8%205.4s9.2-1.8%2012.8-5.4L287%2095c3.5-3.5%205.4-7.8%205.4-12.8%200-5-1.9-9.2-5.5-12.8z%22%2F%3E%3C%2Fsvg%3E")',
                backgroundRepeat: "no-repeat",
                backgroundPosition: "right 0.7rem top 50%",
                backgroundSize: "0.65rem auto",
              }}
            >
              <option value="All">All Modes</option>
              <option value="Remote">Remote</option>
              <option value="Hybrid">Hybrid</option>
              <option value="Onsite">Onsite</option>
            </select>
          </div>
        </div>
      </motion.div>

      <OpportunityStatusFilter
        value={browseFilter}
        onChange={setBrowseFilter}
      />

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {statsData.map((stat) => (
          <motion.div
            key={stat.id}
            variants={item}
            className={`bg-white rounded-2xl border border-slate-200 p-4 md:p-5 shadow-sm hover:shadow-md transition-all border-t-4 ${
              stat.color === "orange"
                ? "border-t-orange-400"
                : stat.color === "blue"
                  ? "border-t-blue-400"
                  : stat.color === "emerald"
                    ? "border-t-emerald-400"
                    : "border-t-purple-400"
            }`}
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] text-slate-400 font-bold uppercase tracking-[0.2em] mb-1">
                  {stat.title}
                </p>
                <p className="text-2xl font-black text-slate-900">
                  {stat.value}
                </p>
              </div>
              <div
                className={`p-3 rounded-xl ${
                  stat.color === "orange"
                    ? "bg-orange-50"
                    : stat.color === "blue"
                      ? "bg-blue-50"
                      : stat.color === "emerald"
                        ? "bg-emerald-50"
                        : "bg-purple-50"
                }`}
              >
                <stat.icon
                  className={`w-5 h-5 ${
                    stat.color === "orange"
                      ? "text-orange-500"
                      : stat.color === "blue"
                        ? "text-blue-500"
                        : stat.color === "emerald"
                          ? "text-emerald-500"
                          : "text-purple-500"
                  }`}
                />
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Internships Grid */}
      <motion.div
        variants={item}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
      >
        {loading
          ? Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={`skeleton-${idx}`}
                className="h-[360px] bg-white rounded-[2rem] border border-slate-200 animate-pulse p-5 flex flex-col justify-between shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-100" />
                      <div className="space-y-2">
                        <div className="h-4 bg-slate-100 rounded w-32" />
                        <div className="h-3 bg-slate-100 rounded w-24" />
                      </div>
                    </div>
                    <div className="h-6 w-12 bg-slate-100 rounded-full" />
                  </div>
                  <div className="flex flex-wrap gap-2 mb-4">
                    <div className="h-5 bg-slate-100 rounded-md w-16" />
                    <div className="h-5 bg-slate-100 rounded-md w-20" />
                    <div className="h-5 bg-slate-100 rounded-md w-24" />
                    <div className="h-5 bg-slate-100 rounded-md w-16" />
                  </div>
                  <div className="space-y-2 mb-4 mt-2">
                    <div className="h-3 bg-slate-100 rounded w-full" />
                    <div className="h-3 bg-slate-100 rounded w-5/6" />
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div className="h-4 bg-slate-100 rounded w-12" />
                    <div className="h-4 bg-slate-100 rounded w-16" />
                    <div className="h-4 bg-slate-100 rounded w-14" />
                  </div>
                </div>
                <div className="flex gap-2 mt-4">
                  <div className="h-10 bg-slate-100 rounded-xl flex-1" />
                  <div className="h-10 bg-slate-100 rounded-xl w-24" />
                </div>
              </div>
            ))
          : internships.map((internship, idx) => (
              <BaseCard
                key={internship.name || idx}
                padding="none"
                className="h-full flex flex-col justify-between overflow-hidden border-slate-200 hover:border-orange-500 hover:shadow-lg transition-all group"
              >
                <div className="p-5 flex-1 flex flex-col justify-between">
                  <div>
                    {/* Header with Logo and Match */}
                    <div className="flex items-start justify-between mb-3">
                      <div className="flex items-center gap-3">
                        <div
                          className={`w-12 h-12 rounded-xl bg-orange-50 border border-orange-100 flex items-center justify-center text-lg font-bold text-orange-600 group-hover:scale-105 transition-transform shadow-sm`}
                        >
                          {(internship.role_name || internship.title || "I")[0]}
                        </div>
                        <div>
                          <h3 className="font-bold text-slate-800 line-clamp-1">
                            {internship.role_name ||
                              internship.title ||
                              "Internship Role"}
                          </h3>
                          <p className="text-xs text-slate-500 font-medium">
                            {internship.industry || "Industry Partner"}
                          </p>
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-1.5 mt-1">
                        <div className={`text-lg font-bold text-emerald-600`}>
                          {internship.match_score || 100}%
                        </div>
                        <OpportunityBadge post={internship} />
                        {internship.applied_status && (
                          <Badge
                            className={`${getStatusConfig(internship.applied_status).bg} ${getStatusConfig(internship.applied_status).text} ${getStatusConfig(internship.applied_status).border} rounded-full text-[9px] px-2 py-0.5 font-bold border animate-pulse`}
                          >
                            {internship.applied_status}
                          </Badge>
                        )}
                      </div>
                    </div>

                    {/* Details Row */}
                    <div className="flex flex-wrap gap-2 mb-3">
                      <Badge
                        variant="outline"
                        className="bg-slate-50 text-slate-600 border-slate-200 gap-1 text-[10px] font-bold"
                      >
                        <MapPin className="w-3 h-3 text-slate-400" />
                        {internship.location || "Remote"}
                      </Badge>
                      {internship.work_mode && (
                        <Badge
                          variant="outline"
                          className="bg-slate-50 text-slate-600 border-slate-200 gap-1 text-[10px] font-bold"
                        >
                          <Briefcase className="w-3 h-3 text-slate-400" />
                          {internship.work_mode}
                        </Badge>
                      )}
                      <Badge
                        variant="outline"
                        className="bg-slate-50 text-slate-600 border-slate-200 gap-1 text-[10px] font-bold"
                      >
                        <Clock className="w-3 h-3 text-slate-400" />
                        {internship.duration
                          ? `${internship.duration} Days`
                          : "Not specified"}
                      </Badge>
                      <Badge
                        variant="outline"
                        className="bg-emerald-50 text-emerald-700 border-emerald-200 gap-1 text-[10px] font-bold"
                      >
                        <IndianRupee className="w-3 h-3" />
                        {internship.stipend
                          ? `₹${internship.stipend.toLocaleString("en-IN")}`
                          : "Best in Industry"}
                      </Badge>
                      {internship.application_deadline && (
                        <Badge
                          variant="outline"
                          className="bg-orange-50 text-orange-700 border-orange-200 gap-1 text-[10px] font-bold"
                        >
                          <Calendar className="w-3 h-3 text-orange-400" />
                          Apply By:{" "}
                          {new Date(
                            internship.application_deadline,
                          ).toLocaleDateString("en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </Badge>
                      )}
                      {internship.openings && (
                        <Badge
                          variant="outline"
                          className="bg-blue-50 text-blue-700 border-blue-200 gap-1 text-[10px] font-bold"
                        >
                          {internship.openings} Opening
                          {internship.openings !== 1 ? "s" : ""}
                        </Badge>
                      )}
                    </div>

                    <p className="text-xs text-slate-600 leading-relaxed font-medium mb-3 line-clamp-2 h-9 opacity-85">
                      {internship.description ||
                        "Explore exciting internship opportunities and grow your career with industry partners."}
                    </p>

                    {/* Skills Tags */}
                    {internship.skills && internship.skills.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mb-4">
                        {internship.skills
                          .slice(0, 4)
                          .map((s: any, si: number) => (
                            <span
                              key={si}
                              className="text-[10px] font-bold text-sky-700 bg-sky-50 border border-sky-200 px-2 py-0.5 rounded-md"
                            >
                              {s.skill}
                            </span>
                          ))}
                        {internship.skills.length > 4 && (
                          <span className="text-[10px] font-bold text-slate-500 bg-slate-100 border border-slate-200 px-2 py-0.5 rounded-md">
                            +{internship.skills.length - 4}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center gap-2 mt-4">
                    <Button
                      onClick={() => handleApply(internship)}
                      disabled={
                        applying === internship.name ||
                        browseStatus(internship) !== "Open" ||
                        successfullyApplied.includes(internship.name) ||
                        internship.applied_status
                      }
                      className={`flex-1 ${
                        browseStatus(internship) !== "Open"
                          ? "bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed"
                          : internship.applied_status ||
                              successfullyApplied.includes(internship.name)
                            ? `${getStatusConfig(internship.applied_status || "Applied").bg} ${getStatusConfig(internship.applied_status || "Applied").text} border ${getStatusConfig(internship.applied_status || "Applied").border} shadow-sm`
                            : "bg-orange-500 hover:bg-orange-600 text-white shadow-lg shadow-orange-500/10 active:scale-95"
                      } font-bold rounded-xl h-10 transition-all`}
                    >
                      {applying === internship.name ? (
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                      ) : successfullyApplied.includes(internship.name) ||
                        internship.applied_status ? (
                        <CheckCircle2 className="w-4 h-4 mr-2" />
                      ) : null}
                      {successfullyApplied.includes(internship.name) ||
                      internship.applied_status
                        ? internship.applied_status
                          ? internship.applied_status
                          : "Applied"
                        : "Apply Now"}
                    </Button>

                    <Button
                      variant="outline"
                      onClick={() => {
                        setSelectedInternship(internship);
                        setShowDetails(true);
                      }}
                      className="px-4 border-slate-200 text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl h-10 font-bold text-xs"
                    >
                      Details
                    </Button>

                    {internship.applied_status?.toLowerCase() ===
                      "selected" && (
                      <Button
                        onClick={() =>
                          handleViewOfferLetter(internship, "Internship")
                        }
                        className="px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl h-10 transition-all text-xs"
                      >
                        View Offer Letter
                      </Button>
                    )}
                  </div>
                </div>
              </BaseCard>
            ))}
      </motion.div>

      {error && (
        <button className="text-sm text-red-700 underline" onClick={refresh}>
          Unable to load results. Retry
        </button>
      )}
      {!loading && <Pagination {...pagination} />}

      {/* Details Modal */}
      {showDetails &&
        selectedInternship &&
        createPortal(
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-sm">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              className="bg-white rounded-[2.5rem] shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col border border-slate-100"
            >
              {/* Modal Header */}
              <div className="p-8 border-b border-slate-50 flex items-center justify-between bg-slate-50/50">
                <div className="flex items-center gap-4">
                  <div className="w-14 h-14 rounded-2xl bg-orange-500 flex items-center justify-center shadow-lg shadow-orange-200">
                    <Briefcase className="w-7 h-7 text-white" />
                  </div>
                  <div>
                    <h2 className="text-xl font-bold text-slate-800">
                      {selectedInternship.title || "Internship Details"}
                    </h2>
                    <OpportunityBadge post={selectedInternship} />
                    <p className="text-sm text-slate-500 font-semibold">
                      {selectedInternship.industry || "Industry Partner"}
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowDetails(false)}
                  className="w-10 h-10 rounded-full bg-white border border-slate-200 flex items-center justify-center text-slate-400 hover:text-slate-600 transition-all shadow-sm"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="flex-1 overflow-y-auto p-8 custom-scrollbar space-y-8">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                  {/* Left Column: Core Info */}
                  <div className="space-y-6">
                    <section>
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <Info className="w-3 h-3" /> Basic Information
                      </h3>
                      <div className="grid grid-cols-1 gap-4">
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
                              <MapPin className="w-4 h-4 text-blue-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase">
                                Location
                              </p>
                              <p className="text-sm font-bold text-slate-700">
                                {selectedInternship.location || "Remote"}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-emerald-50 flex items-center justify-center">
                              <IndianRupee className="w-4 h-4 text-emerald-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase">
                                Stipend
                              </p>
                              <p className="text-sm font-bold text-slate-700">
                                ₹{selectedInternship.stipend || "Not specified"}
                              </p>
                            </div>
                          </div>
                        </div>
                        <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                          <div className="flex items-center gap-3">
                            <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center">
                              <Clock className="w-4 h-4 text-purple-500" />
                            </div>
                            <div>
                              <p className="text-[10px] font-bold text-slate-400 uppercase">
                                Duration
                              </p>
                              <p className="text-sm font-bold text-slate-700">
                                {selectedInternship.duration
                                  ? `${selectedInternship.duration} Days`
                                  : "Not specified"}
                              </p>
                            </div>
                          </div>
                        </div>
                        {selectedInternship.application_deadline && (
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center">
                                <Calendar className="w-4 h-4 text-orange-500" />
                              </div>
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase">
                                  Deadline
                                </p>
                                <p className="text-sm font-bold text-slate-700">
                                  {new Date(
                                    selectedInternship.application_deadline,
                                  ).toLocaleDateString("en-GB", {
                                    day: "2-digit",
                                    month: "short",
                                    year: "numeric",
                                  })}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                        {selectedInternship.work_mode && (
                          <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
                            <div className="flex items-center gap-3">
                              <div className="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
                                <Briefcase className="w-4 h-4 text-indigo-500" />
                              </div>
                              <div>
                                <p className="text-[10px] font-bold text-slate-400 uppercase">
                                  Work Mode
                                </p>
                                <p className="text-sm font-bold text-slate-700">
                                  {selectedInternship.work_mode}
                                </p>
                              </div>
                            </div>
                          </div>
                        )}
                      </div>
                    </section>

                    <section>
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <Target className="w-3 h-3" /> Skills Required
                      </h3>
                      <div className="flex flex-wrap gap-2">
                        {Array.isArray(selectedInternship.skills) &&
                        selectedInternship.skills.length > 0 ? (
                          selectedInternship.skills.map(
                            (s: any, idx: number) => (
                              <Badge
                                key={idx}
                                variant="outline"
                                className="bg-white border-slate-200 text-slate-700 px-3 py-1 text-[11px] font-bold rounded-lg"
                              >
                                {s.skill}
                              </Badge>
                            ),
                          )
                        ) : (
                          <p className="text-xs text-slate-400 italic">
                            No specific skills listed
                          </p>
                        )}
                      </div>
                    </section>
                  </div>

                  {/* Right Column: Other Details */}
                  <div className="space-y-6">
                    <section>
                      <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                        <GraduationCap className="w-3 h-3" /> Eligibility
                      </h3>
                      <div className="bg-slate-50 p-5 rounded-3xl border border-slate-100">
                        <p className="text-sm text-slate-600 font-bold">
                          {selectedInternship.eligibility ||
                            "Open to all relevant backgrounds."}
                        </p>
                      </div>
                    </section>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="p-4 bg-orange-50 rounded-2xl border border-orange-100">
                        <p className="text-[10px] font-bold text-orange-400 uppercase">
                          Openings
                        </p>
                        <p className="text-lg font-bold text-orange-600">
                          {selectedInternship.openings || 0}
                        </p>
                      </div>
                      <div className="p-4 bg-blue-50 rounded-2xl border border-blue-100">
                        <p className="text-[10px] font-bold text-blue-400 uppercase">
                          Start Date
                        </p>
                        <p className="text-sm font-bold text-blue-600">
                          {selectedInternship.start_date || "TBD"}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Full Width Description */}
                <section>
                  <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2">
                    <Zap className="w-3 h-3" /> About the Internship
                  </h3>
                  <div className="bg-slate-50 p-5 rounded-3xl border border-slate-100">
                    <p className="text-sm text-slate-600 leading-relaxed font-medium break-words whitespace-pre-wrap">
                      {selectedInternship.description ||
                        "No description provided by the industry partner."}
                    </p>
                  </div>
                </section>
              </div>

              {/* Modal Footer */}
              <div className="p-8 border-t border-slate-50 flex items-center justify-end gap-3 bg-slate-50/50">
                <Button
                  variant="outline"
                  onClick={() => setShowDetails(false)}
                  className="px-8 h-12 rounded-xl text-sm font-bold border-slate-200 text-slate-600 hover:text-slate-800 hover:bg-slate-100 transition-all"
                >
                  Close
                </Button>
                {selectedInternship.applied_status?.toLowerCase() ===
                  "selected" && (
                  <Button
                    onClick={() => {
                      handleViewOfferLetter(selectedInternship, "Internship");
                      setShowDetails(false);
                    }}
                    className="px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl h-12 transition-all text-sm"
                  >
                    View Offer Letter
                  </Button>
                )}
                <Button
                  onClick={() => {
                    handleApply(selectedInternship);
                    setShowDetails(false);
                  }}
                  disabled={
                    applying === selectedInternship.name ||
                    browseStatus(selectedInternship) !== "Open" ||
                    successfullyApplied.includes(selectedInternship.name) ||
                    selectedInternship.applied_status
                  }
                  className={`px-10 h-12 rounded-xl text-sm font-bold ${
                    browseStatus(selectedInternship) !== "Open"
                      ? "bg-slate-100 text-slate-400 border-slate-200"
                      : selectedInternship.applied_status ||
                          successfullyApplied.includes(selectedInternship.name)
                        ? `${getStatusConfig(selectedInternship.applied_status || "Applied").bg} ${getStatusConfig(selectedInternship.applied_status || "Applied").text} border ${getStatusConfig(selectedInternship.applied_status || "Applied").border}`
                        : "bg-orange-500 hover:bg-orange-600 text-white shadow-xl shadow-orange-500/10"
                  } transition-all`}
                >
                  {successfullyApplied.includes(selectedInternship.name) ||
                  selectedInternship.applied_status
                    ? selectedInternship.applied_status
                      ? selectedInternship.applied_status
                      : "Applied"
                    : "Apply Now"}
                </Button>
              </div>
            </motion.div>
          </div>,
          document.body,
        )}

      {internships.length === 0 && !loading && !error && (
        <div className="py-20 flex flex-col items-center justify-center bg-white border border-dashed border-slate-200 rounded-3xl">
          <Briefcase className="w-12 h-12 text-slate-200 mb-4" />
          <h3 className="text-lg font-bold text-slate-800">
            No Openings Found
          </h3>
          <p className="text-sm text-slate-500 max-w-xs text-center mt-2">
            Try another status or change your search filters.
          </p>
        </div>
      )}
    </motion.div>
  );

  return (
    <div className="space-y-6">
      <OpportunityViews {...history} />
      {content}
      {offerModal}
      {pending && (
        <ApplyConfirmation
          title={pending.role_name || pending.title || pending.name}
          resume={resume}
          busy={!!applying}
          error={submitError}
          onClose={() => setPending(null)}
          onSubmit={submitApplication}
        />
      )}
    </div>
  );
}
