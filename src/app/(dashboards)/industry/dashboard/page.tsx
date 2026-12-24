// app/(dashboards)/industry/dashboard/page.tsx
"use client";

import { useEffect, useState } from "react";
import { motion, Variants } from "framer-motion";
import {
  Users,
  Briefcase,
  Target,
  Zap,
  Sparkles,
  Award,
  Calendar,
  ChevronRight,
  ClipboardList,
  Loader2,
  BookOpen
} from "lucide-react";
import StatsWidget from "@/components/dashboards/widgets/StatsWidget";
import { BaseCard } from "@/components/dashboards/shared/BaseCard";
import { CardHeader } from "@/components/dashboards/shared/CardHeader";
import { useIndustry } from "@/context/IndustryContext";
import { useAuth } from "@/context/AuthContext";
import {
  getApplications,
  getApplicationsCount,
  getApplicationStatusCount,
  getFindTalentList,
} from "@/services/industry.services";
import { useRouter } from "next/navigation";
import LmsUpgradeModal from "@/components/modals/LmsUpgradeModal";
import { checkLmsAccess } from "@/utils/lmsAccess";
import IndustryGuidelineTour from "@/components/dashboards/industry/IndustryGuidelineTour";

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
      damping: 15
    }
  },
};


const topCandidates = [
  {
    id: 1,
    initials: "PS",
    bgColor: "bg-red-500",
    name: "Priya Sharma",
    college: "VJTI Mumbai • CGPA 8.7",
    skills: ["Python", "ML", "SQL"],
    match: 94
  },
  {
    id: 2,
    initials: "SP",
    bgColor: "bg-lime-500",
    name: "Sneha Patel",
    college: "COEP Pune • CGPA 8.4",
    skills: ["Python", "SQL"],
    match: 88
  },
  {
    id: 3,
    initials: "AN",
    bgColor: "bg-green-500",
    name: "Arjun Nair",
    college: "IIT Bombay • CGPA 9.1",
    skills: ["ML", "Python"],
    match: 82
  }
];

const initialPipelineStages = [
  { stage: "New Applications", count: 0, color: "bg-slate-800", width: "5%", apiKey: "Applied" },
  { stage: "AI Pre-screened", count: 0, color: "bg-blue-500", width: "5%", apiKey: "Shortlisted" },
  { stage: "HR Shortlisted", count: 0, color: "bg-orange-500", width: "5%", apiKey: "HR" },
  { stage: "Interview Round 1", count: 0, color: "bg-orange-400", width: "5%", apiKey: "Tech Interview" },
  { stage: "Final Round", count: 0, color: "bg-emerald-500", width: "5%", apiKey: "Final" },
  { stage: "Offers Extended", count: 0, color: "bg-emerald-600", width: "5%", apiKey: "Selected" }
];

export default function IndustryOverviewPage() {
  const router = useRouter();
  const { industryData } = useIndustry();
  const { currentUser } = useAuth();
  const [pipelineStages, setPipelineStages] = useState(initialPipelineStages);
  const [loadingPipeline, setLoadingPipeline] = useState(false);

  const [searchableStudentsCount, setSearchableStudentsCount] = useState<number>(0);
  const [loadingStudents, setLoadingStudents] = useState<boolean>(true);
  const [applicationsReceivedCount, setApplicationsReceivedCount] = useState<number>(0);
  const [inPipelineCount, setInPipelineCount] = useState<number>(0);
  const [offersExtendedCount, setOffersExtendedCount] = useState<number>(0);
  const [showUpgradeModal, setShowUpgradeModal] = useState(false);
  const [isFirstLoginUser, setIsFirstLoginUser] = useState<boolean>(false);

  useEffect(() => {
    const emailToCheck = currentUser || (typeof window !== "undefined" ? localStorage.getItem("currentUser") : null);
    if (!emailToCheck) return;

    const userKey = `has_seen_industry_tour_${emailToCheck}`;
    const hasSeen = typeof window !== "undefined" && (
      localStorage.getItem(userKey) === "true" ||
      sessionStorage.getItem(`completed_industry_tour_${emailToCheck}`) === "true"
    );

    if (hasSeen) {
      setIsFirstLoginUser(false);
      return;
    }

    const storedFirst = typeof window !== "undefined" && (
      localStorage.getItem(`is_first_login_${emailToCheck}`) === "true" ||
      sessionStorage.getItem(`is_first_login_${emailToCheck}`) === "true" ||
      sessionStorage.getItem("just_signed_up") === "true"
    );

    setIsFirstLoginUser(!!storedFirst);
  }, [currentUser]);

  const handleLmsStudioClick = async () => {
    try {
      const allowed = await checkLmsAccess(currentUser || (industryData as any)?.company_email);
      if (allowed) {
        router.push("/lms/courses");
      } else {
        setShowUpgradeModal(true);
      }
    } catch {
      setShowUpgradeModal(true);
    }
  };

  useEffect(() => {
    const fetchSearchableStudents = async () => {
      try {
        setLoadingStudents(true);
        const response: any = await getFindTalentList({ page: 1, page_size: 1 });
        const dataObj =
          response?.message?.data ||
          response?.data?.data ||
          response?.data ||
          response?.message ||
          response ||
          {};
        const total =
          dataObj?.pagination?.total_count ??
          dataObj?.pagination?.total ??
          response?.data?.pagination?.total_count ??
          response?.data?.pagination?.total ??
          response?.message?.pagination?.total_count ??
          response?.message?.pagination?.total ??
          response?.pagination?.total_count ??
          response?.pagination?.total ??
          0;
        setSearchableStudentsCount(Number(total) || 0);
      } catch (err) {
        console.error("Error fetching searchable students count:", err);
      } finally {
        setLoadingStudents(false);
      }
    };

    fetchSearchableStudents();
  }, []);

  useEffect(() => {
    const fetchPipelineCounts = async () => {
      const companyName = industryData?.company_name || industryData?.name;
      if (!companyName) return;

      try {
        setLoadingPipeline(true);
        const [
          jobAppsCountRes,
          internAppsCountRes,
          projAppsCountRes,
          generalAppsCountRes,
          statusCountRes,
          appsListRes,
        ] = await Promise.allSettled([
          getApplicationsCount({ industry: companyName, opportunity_type: "Job" }),
          getApplicationsCount({ industry: companyName, opportunity_type: "Internship" }),
          getApplicationsCount({ industry: companyName, opportunity_type: "Project" }),
          getApplicationsCount({ industry: companyName } as any),
          getApplicationStatusCount(companyName),
          getApplications({ industry: companyName } as any),
        ]);

        const extractCounts = (settledRes: PromiseSettledResult<any>): Record<string, number> => {
          if (settledRes.status !== "fulfilled" || !settledRes.value) return {};
          const val = settledRes.value;
          const data = val?.data?.data || val?.message?.data || val?.data || val?.message || val;
          if (data && typeof data === "object" && !Array.isArray(data)) {
            const res: Record<string, number> = {};
            for (const [k, v] of Object.entries(data)) {
              const num = Number(v);
              if (!isNaN(num)) {
                res[k] = num;
              }
            }
            return res;
          }
          return {};
        };

        const jobCounts = extractCounts(jobAppsCountRes);
        const internCounts = extractCounts(internAppsCountRes);
        const projCounts = extractCounts(projAppsCountRes);
        const generalCounts = extractCounts(generalAppsCountRes);
        const statusCounts = extractCounts(statusCountRes);

        let rawAppsList: any[] = [];
        if (appsListRes.status === "fulfilled" && appsListRes.value) {
          const val = appsListRes.value;
          const data = val?.data?.data || val?.message?.data || val?.data || val?.message || val;
          if (Array.isArray(data)) {
            rawAppsList = data;
          } else if (data && typeof data === "object" && Array.isArray(data.data)) {
            rawAppsList = data.data;
          }
        }

        const aggregatedStatusMap: Record<string, number> = {};
        const addCountsToMap = (counts: Record<string, number>) => {
          for (const [status, count] of Object.entries(counts)) {
            const normKey = status.trim();
            aggregatedStatusMap[normKey] = (aggregatedStatusMap[normKey] || 0) + count;
          }
        };

        const oppTypeTotal =
          Object.values(jobCounts).reduce((a, b) => a + b, 0) +
          Object.values(internCounts).reduce((a, b) => a + b, 0) +
          Object.values(projCounts).reduce((a, b) => a + b, 0);

        if (oppTypeTotal > 0) {
          addCountsToMap(jobCounts);
          addCountsToMap(internCounts);
          addCountsToMap(projCounts);
        } else if (Object.keys(generalCounts).length > 0) {
          addCountsToMap(generalCounts);
        } else if (Object.keys(statusCounts).length > 0) {
          addCountsToMap(statusCounts);
        }

        const aggregatedTotal = Object.values(aggregatedStatusMap).reduce((a, b) => a + b, 0);
        if (rawAppsList.length > aggregatedTotal) {
          Object.keys(aggregatedStatusMap).forEach((k) => delete aggregatedStatusMap[k]);
          for (const app of rawAppsList) {
            const status = String(app?.status || "Applied").trim();
            aggregatedStatusMap[status] = (aggregatedStatusMap[status] || 0) + 1;
          }
        }

        const getStageCount = (...keys: string[]) => {
          let sum = 0;
          const targets = keys.map((k) => k.toLowerCase().trim());
          for (const [k, v] of Object.entries(aggregatedStatusMap)) {
            if (targets.includes(k.toLowerCase().trim())) {
              sum += Number(v) || 0;
            }
          }
          return sum;
        };

        const totalApplications = Object.values(aggregatedStatusMap).reduce((a, b) => a + (Number(b) || 0), 0);
        const inPipeline = getStageCount("Shortlisted", "Tech Interview", "Final", "HR");
        const totalHired = getStageCount("Selected", "Accepted", "Hired");

        setApplicationsReceivedCount(totalApplications);
        setInPipelineCount(inPipeline);
        setOffersExtendedCount(totalHired);

        const counts = initialPipelineStages.map((stage) =>
          stage.apiKey === "Selected"
            ? getStageCount("Selected", "Accepted", "Hired")
            : getStageCount(stage.apiKey)
        );
        const maxCount = Math.max(...counts, 1);

        const updatedStages = initialPipelineStages.map((stage, idx) => {
          const count = counts[idx];
          return {
            ...stage,
            count,
            width: `${Math.max((count / maxCount) * 100, 5)}%`
          };
        });

        setPipelineStages(updatedStages);
      } catch (err) {
        console.error("Error fetching pipeline counts:", err);
      } finally {
        setLoadingPipeline(false);
      }
    };

    fetchPipelineCounts();
  }, [industryData?.company_name, industryData?.name]);

  const industryStats = [
    {
      id: 1,
      title: "SEARCHABLE STUDENTS",
      value: loadingStudents ? "..." : searchableStudentsCount.toLocaleString(),
      icon: Users,
      iconBg: "bg-blue-50",
      iconColor: "text-blue-600",
      trend: "up"
    },
    {
      id: 2,
      title: "APPLICATIONS RECEIVED",
      value: loadingPipeline ? "..." : applicationsReceivedCount.toLocaleString(),
      icon: ClipboardList,
      iconBg: "bg-slate-100",
      iconColor: "text-slate-600",
      trend: "up"
    },
    {
      id: 3,
      title: "IN PIPELINE / SHORTLISTED",
      value: loadingPipeline ? "..." : inPipelineCount.toLocaleString(),
      icon: Award,
      iconBg: "bg-orange-50",
      iconColor: "text-orange-500",
      trend: "up"
    },
    {
      id: 4,
      title: "OFFERS EXTENDED",
      value: loadingPipeline ? "..." : offersExtendedCount.toLocaleString(),
      icon: Zap,
      iconBg: "bg-emerald-50",
      iconColor: "text-emerald-500",
      trend: "up"
    }
  ];

  return (
    <motion.div
      variants={container}
      initial="hidden"
      animate="show"
      className="space-y-6"
    >
      {/* Stats Grid */}
      <motion.div variants={item} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {industryStats.map((stat) => (
          <StatsWidget
            key={stat.id}
            title={stat.title}
            data={{
              value: stat.value,
              icon: stat.icon,
              iconBg: stat.iconBg,
              iconColor: stat.iconColor,
              trend: stat.trend as "up" | "down" | "neutral"
            }}
          />
        ))}
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Pipeline */}
        <motion.div variants={item} className="lg:col-span-2">
          <BaseCard className="border-slate-200 h-full flex flex-col">
            <CardHeader title="Application Pipeline" />
            <div className="p-5 space-y-5 min-h-[300px] flex-1 flex flex-col justify-center">
              {loadingPipeline ? (
                <div className="flex flex-col items-center justify-center space-y-3 opacity-60">
                  <Loader2 className="w-8 h-8 text-blue-600 animate-spin" />
                  <p className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">Updating Pipeline...</p>
                </div>
              ) : (
                pipelineStages.map((item, idx) => (
                  <div key={idx} className="flex items-center">
                    <div className="w-36 text-sm font-medium text-slate-700 shrink-0">
                      {item.stage}
                    </div>
                    <div className="flex-1 mx-4 h-2 bg-slate-100 rounded-full overflow-hidden">
                      <motion.div
                        initial={{ width: 0 }}
                        animate={{ width: item.width }}
                        transition={{ duration: 1, ease: "easeOut" }}
                        className={`h-full rounded-full ${item.color}`}
                      />
                    </div>
                    <div className="w-8 text-right font-bold text-slate-800 text-sm">
                      {item.count}
                    </div>
                  </div>
                ))
              )}
            </div>
          </BaseCard>
        </motion.div>

        {/* Right Column - Actions */}
        <motion.div variants={item} className="lg:col-span-1">
          <BaseCard className="border-slate-200 p-5 h-full">
            <h3 className="font-bold text-slate-800 mb-4 text-base">Quick Actions</h3>
            <div className="space-y-3">
              <button
                onClick={() => router.push("/industry/dashboard/internships?action=post-new")}
                className="w-full text-left px-4 py-3 border border-slate-200 rounded-xl flex items-center gap-3 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center shrink-0">
                  <Briefcase className="w-4 h-4 text-orange-500" />
                </div>
                <span className="font-medium text-slate-700 text-sm flex-1">Post New Internship</span>
              </button>
              <button
                onClick={() => router.push("/industry/dashboard/projects?action=post-new")}
                className="w-full text-left px-4 py-3 border border-slate-200 rounded-xl flex items-center gap-3 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center shrink-0">
                  <Target className="w-4 h-4 text-blue-500" />
                </div>
                <span className="font-medium text-slate-700 text-sm flex-1">Post Live Project</span>
              </button>
              <button
                onClick={handleLmsStudioClick}
                className="w-full text-left px-4 py-3 border border-slate-200 rounded-xl flex items-center gap-3 hover:border-slate-300 hover:bg-slate-50 transition-colors"
              >
                <div className="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center shrink-0">
                  <BookOpen className="w-4 h-4 text-purple-600" />
                </div>
                <span className="font-medium text-slate-700 text-sm flex-1">LMS Studio</span>
              </button>
            </div>
          </BaseCard>
        </motion.div>
      </div>

      <LmsUpgradeModal
        isOpen={showUpgradeModal}
        onClose={() => setShowUpgradeModal(false)}
        role="industry"
      />
      <IndustryGuidelineTour industryEmail={currentUser || undefined} isFirstLogin={isFirstLoginUser} />
    </motion.div>
  );
}