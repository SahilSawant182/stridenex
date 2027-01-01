"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, Variants } from "framer-motion";
import { formatCgpa } from "@/utils/formatCgpa";
import StudentBannerWidget from "@/components/dashboards/widgets/RoleBannerWidget";
import HorizontalTabs from "@/components/dashboards/shared/HorizontalTabs";
import StatsWidget from "@/components/dashboards/widgets/StatsWidget";
import HabitHeatmap from "@/components/dashboards/widgets/HabitHeatmap";
import CoachWidget from "@/components/dashboards/widgets/CoachWidget";
import SkillsWidget from "@/components/dashboards/widgets/SkillsWidget";
import AlertsWidget from "@/components/dashboards/widgets/AlertsWidget";
import InternshipsWidget from "@/components/dashboards/widgets/InternshipsWidget";
import { useAuth } from "@/context/AuthContext";
import {
  getDashboardStats,
  getStudentByEmail,
  getStudentInternshipList,
  getLearningActivity,
  getTodaysOpportunityAlerts,
} from "@/services/student.services";
import SuccessStoriesFooter from "@/components/dashboards/student/SuccessStoriesFooter";
import StudentGuidelineTour from "@/components/dashboards/student/StudentGuidelineTour";
import PsychometricTestModal from "@/components/PsychometricTestModal";
import PsychometricHistoryModal from "@/components/PsychometricHistoryModal";
import { psychometricApi } from "@/services/psychometricApi";
import {
  fetchStudentPlanStatus,
  useStudentPlan,
} from "@/utils/studentPlan";
import { Sparkles, History, Loader2 } from "lucide-react";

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
  show: {
    opacity: 1,
    y: 0,
    transition: {
      type: "spring",
      stiffness: 100,
      damping: 15,
    },
  },
};

export default function StudentDashboardPage() {
  const router = useRouter();
  const { currentUser, isInitialized } = useAuth();
  const { hasActivePlan, loading: planLoading } = useStudentPlan();

  const [profileCgpa, setProfileCgpa] = useState<number | string>();
  const [statsData, setStatsData] = useState<any>(() => {
    if (typeof window !== "undefined") {
      const stored = localStorage.getItem("studentStats");
      if (stored) {
        try {
          return JSON.parse(stored);
        } catch (_) {}
      }
    }
    return null;
  });
  const [internshipsData, setInternshipsData] = useState<any[]>([]);
  const [learningActivityData, setLearningActivityData] = useState<any>(null);
  const [opportunityAlerts, setOpportunityAlerts] = useState<{
    newPostings: any[];
    deadlineAlerts: any[];
  }>({ newPostings: [], deadlineAlerts: [] });
  const [showTestModal, setShowTestModal] = useState<boolean>(false);
  const [showHistoryModal, setShowHistoryModal] = useState<boolean>(false);
  const [hasCompletedTest, setHasCompletedTest] = useState<boolean>(false);
  const [isFirstLoginUser, setIsFirstLoginUser] = useState<boolean>(false);

  // If returning student has no active plan and is not taking first login tour, redirect to Plans
  useEffect(() => {
    if (planLoading || isFirstLoginUser) return;
    if (hasActivePlan !== true) {
      router.replace("/student/dashboard/plans");
    }
  }, [hasActivePlan, planLoading, isFirstLoginUser, router]);

  const handleTourClose = async () => {
    const active = await fetchStudentPlanStatus();
    if (!active) {
      router.push("/student/dashboard/plans");
    }
  };

  useEffect(() => {
    if (!isInitialized) return;
    const emailToCheck =
      currentUser ||
      (typeof window !== "undefined"
        ? localStorage.getItem("currentUser")
        : null);
    if (!emailToCheck) {
      setShowTestModal(false);
      return;
    }

    const checkOnboarding = async () => {
      try {
        const res = await psychometricApi.checkOnboardingStatus(emailToCheck);
        const isCompleted = !!(
          res.has_completed_test ||
          res.test_completed ||
          res.is_onboarded ||
          res.submission
        );
        setHasCompletedTest(isCompleted);

        const hasSeenTour =
          typeof window !== "undefined" &&
          (localStorage.getItem(`has_seen_student_tour_${emailToCheck}`) ===
            "true" ||
            sessionStorage.getItem(`completed_student_tour_${emailToCheck}`) ===
              "true");

        // Strictly differentiate: Only true first-time login users who haven't seen the tour
        const isExplicitFirstLogin =
          !hasSeenTour &&
          (localStorage.getItem(`is_first_login_${emailToCheck}`) === "true" ||
            sessionStorage.getItem("just_signed_up") === "true");

        setIsFirstLoginUser(!!isExplicitFirstLogin);

        // Show test modal only for genuine first-time students who haven't completed it
        if (isExplicitFirstLogin && !res.is_onboarded && !isCompleted) {
          setShowTestModal(true);
        } else {
          setShowTestModal(false);
          if (hasSeenTour && typeof window !== "undefined") {
            localStorage.setItem(`is_first_login_${emailToCheck}`, "false");
          }
        }
      } catch (err) {
        console.error("Failed to check student onboarding status", err);
      }
    };
    checkOnboarding();
  }, [currentUser, isInitialized]);

  useEffect(() => {
    if (!currentUser) return;
    const fetchStats = async () => {
      try {
        const res = await getDashboardStats(currentUser);
        const data = res?.data || res?.message;
        if (data) {
          setStatsData(data);
          if (typeof window !== "undefined") {
            localStorage.setItem("studentStats", JSON.stringify(data));
            window.dispatchEvent(new Event("student-stats-updated"));
          }
        }
      } catch (error) {
        console.error("Error fetching dashboard stats:", error);
      }
    };
    fetchStats();
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    const fetchLearningActivity = async () => {
      try {
        const res = await getLearningActivity(currentUser);
        const data = res?.data || res?.message;
        if (data) {
          setLearningActivityData(data);
        }
      } catch (error) {
        console.error("Error fetching learning activity:", error);
      }
    };
    fetchLearningActivity();
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) return;
    const fetchAlerts = async () => {
      try {
        const res = await getTodaysOpportunityAlerts(currentUser);
        const data = res?.data || res?.message;

        if (data) {
          setOpportunityAlerts({
            newPostings: data.new_postings || [],
            deadlineAlerts: data.deadline_alerts || [],
          });
        } else {
          setOpportunityAlerts({ newPostings: [], deadlineAlerts: [] });
        }
      } catch (error) {
        console.error("Error fetching opportunity alerts:", error);
      }
    };
    fetchAlerts();
  }, [currentUser]);

  useEffect(() => {
    const handleStatsUpdate = () => {
      if (typeof window !== "undefined") {
        const stored = localStorage.getItem("studentStats");
        if (stored) {
          try {
            setStatsData(JSON.parse(stored));
          } catch (_) {}
        }
      }
    };
    window.addEventListener("student-stats-updated", handleStatsUpdate);
    return () =>
      window.removeEventListener("student-stats-updated", handleStatsUpdate);
  }, []);

  useEffect(() => {
    if (!currentUser) return;
    let profileUpdated = false;
    setProfileCgpa(undefined);
    const handleProfileUpdate = (event: Event) => {
      const { email, cgpa } = (event as CustomEvent).detail;
      if (email !== currentUser) return;
      profileUpdated = true;
      setProfileCgpa(cgpa);
    };
    window.addEventListener("student-profile-updated", handleProfileUpdate);
    const fetchInternships = async () => {
      try {
        let course = null;
        let department = null;
        let academicYear = null;
        try {
          const studentRes = await getStudentByEmail(currentUser);
          const profile = studentRes?.message?.data || studentRes?.data || {};
          if (!profileUpdated) setProfileCgpa(profile.cgpa);
          course = profile.course || null;
          department = profile.department || null;
          academicYear = profile.current_year || profile.academic_year || null;
        } catch (err) {
          console.error(
            "Error fetching student profile for dashboard internships:",
            err,
          );
        }

        const res = await getStudentInternshipList(
          currentUser,
          course,
          department,
          academicYear,
        );
        const dataContainer =
          res?.data && typeof res.data === "object" && !Array.isArray(res.data)
            ? res
            : res?.message && typeof res.message === "object"
              ? res.message
              : res;
        const internshipData =
          dataContainer?.data?.internships || dataContainer?.internships || [];

        // Sort by match score descending and map real match score
        const sortedInternships = [...internshipData].sort(
          (a: any, b: any) =>
            Number(b.match_score ?? b.match_percentage ?? 0) -
            Number(a.match_score ?? a.match_percentage ?? 0),
        );

        const mapped = sortedInternships.slice(0, 3).map((item: any) => {
          const match = Math.round(
            Number(item.match_score ?? item.match_percentage ?? 0),
          );

          let ringColor = "border-emerald-500";
          let matchColor = "text-emerald-600";
          let bgColor = "bg-emerald-50";

          if (match < 80) {
            ringColor = "border-orange-500";
            matchColor = "text-orange-600";
            bgColor = "bg-orange-50";
          } else if (match < 90) {
            ringColor = "border-sky-500";
            matchColor = "text-sky-600";
            bgColor = "bg-sky-50";
          }

          let stipendStr = "Unpaid";
          if (item.stipend) {
            const amount = Number(item.stipend);
            if (amount >= 1000) {
              stipendStr = `₹${(amount / 1000).toFixed(0)}k/mo`;
            } else {
              stipendStr = `₹${amount}/mo`;
            }
          }

          return {
            role: item.title || "Internship Role",
            company: item.industry || "Company Name",
            match,
            location: item.location || "Remote",
            duration: item.duration,
            stipend: stipendStr,
            matchColor,
            ringColor,
            bgColor,
          };
        });

        setInternshipsData(mapped);
      } catch (error) {
        console.error("Error fetching matching internships:", error);
      }
    };
    fetchInternships();
    return () => {
      profileUpdated = true;
      window.removeEventListener(
        "student-profile-updated",
        handleProfileUpdate,
      );
    };
  }, [currentUser]);

  // First-time students see the overview for the guided tour; everyone else needs a confirmed plan
  if (hasActivePlan !== true && !isFirstLoginUser) {
    return (
      <div role="status" className="flex flex-col items-center justify-center py-24 gap-4">
        <Loader2 className="w-8 h-8 text-orange-500 animate-spin" />
        <p className="text-sm font-medium text-slate-500">Checking your plan...</p>
      </div>
    );
  }

  return (
    <>
      <motion.div
        variants={container}
        initial="hidden"
        animate="show"
        className="space-y-6"
      >
        {/* Stats Grid */}
        <motion.div
          variants={item}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6"
        >
          <StatsWidget
            title="Employability Score"
            data={{
              value:
                statsData?.employability_score !== undefined
                  ? statsData.employability_score
                  : 0,
              max: 100,
            }}
          />
          <StatsWidget
            title="Profile Completeness"
            data={{
              value:
                statsData?.profile_completeness !== undefined
                  ? `${statsData.profile_completeness}%`
                  : "0%",
            }}
          />
          <StatsWidget
            title="Total Skills"
            data={{
              value:
                statsData?.total_skills !== undefined
                  ? statsData.total_skills
                  : 0,
            }}
          />
          <StatsWidget
            title="CGPA"
            data={{
              value: formatCgpa(profileCgpa ?? statsData?.cgpa),
              change: statsData?.backlog !== undefined ? statsData.backlog : 0,
              changeLabel: "Backlogs",
              trend: statsData?.backlog > 0 ? "down" : "up",
            }}
          />
        </motion.div>

        {/* Main Content Grid */}
        <motion.div
          variants={item}
          className="grid grid-cols-1 lg:grid-cols-3 gap-4 md:gap-6"
        >
          {/* Left Column (Full width) */}
          <div className="lg:col-span-3">
            {/* Learning Activity Heatmap */}
            <div className="h-full">
              <HabitHeatmap studentEmail={currentUser || ""} />
            </div>
          </div>
        </motion.div>

        {/* Psychometric Assessment CTA Banner */}
        <motion.div
          variants={item}
          className="bg-gradient-to-r from-indigo-50 via-white to-white border border-indigo-100 rounded-2xl p-4 md:p-5 flex flex-col md:flex-row items-center justify-between gap-4 shadow-sm"
        >
          <div className="flex items-center gap-4 w-full md:w-auto">
            <div className="w-12 h-12 bg-indigo-100 text-indigo-600 rounded-xl flex items-center justify-center shrink-0 shadow-inner">
              <Sparkles className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800 tracking-tight">
                Discover Your Ideal Career Path
              </h3>
              <p className="text-sm text-slate-500 mt-0.5">
                Take the psychometric assessment to get personalized career and
                skill recommendations.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 w-full md:w-auto">
            {hasCompletedTest && (
              <button
                onClick={() => setShowHistoryModal(true)}
                className="flex-1 md:flex-none px-4 py-2.5 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-sm rounded-xl transition-all border border-slate-200 shadow-sm active:scale-95 whitespace-nowrap flex items-center justify-center gap-2"
              >
                <History className="w-4 h-4 text-slate-500" />
                View History
              </button>
            )}
            <button
              onClick={() => setShowTestModal(true)}
              className="flex-1 md:flex-none px-6 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm rounded-xl transition-all shadow-md active:scale-95 whitespace-nowrap flex items-center justify-center gap-2"
            >
              {hasCompletedTest ? "Retake Assessment" : "Take Assessment"}
            </button>
          </div>
        </motion.div>

        {/* Bottom Row */}
        <motion.div
          variants={item}
          className="grid grid-cols-1 lg:grid-cols-2 gap-4 md:gap-6"
        >
          <SkillsWidget />

          <AlertsWidget data={opportunityAlerts} />
        </motion.div>

        {/* Internships Row */}
        <motion.div variants={item}>
          <InternshipsWidget
            data={internshipsData.length > 0 ? internshipsData : undefined}
          />
        </motion.div>

        {/* Success Stories Footer */}
        <motion.div variants={item}>
          <SuccessStoriesFooter />
        </motion.div>
      </motion.div>
      {currentUser && (
        <StudentGuidelineTour
          studentEmail={currentUser!}
          isFirstLogin={isFirstLoginUser}
          disabled={showTestModal}
          onTourClose={handleTourClose}
        />
      )}
      <PsychometricTestModal
        isOpen={showTestModal}
        onClose={() => {
          setShowTestModal(false);
          if (isFirstLoginUser) {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent("open-student-tour"));
            }, 300);
          }
        }}
        onCompleted={() => {
          setShowTestModal(false);
          setHasCompletedTest(true);
          if (isFirstLoginUser) {
            setTimeout(() => {
              window.dispatchEvent(new CustomEvent("open-student-tour"));
            }, 300);
          }
        }}
        studentEmail={currentUser || undefined}
      />
      <PsychometricHistoryModal
        isOpen={showHistoryModal}
        onClose={() => setShowHistoryModal(false)}
        studentEmail={currentUser || undefined}
      />
    </>
  );
}
