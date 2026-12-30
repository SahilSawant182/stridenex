import { useEffect, useEffectEvent, useState } from "react";
import { getStudentApplications } from "@/services/student.services";
import { applicationStage } from "@/utils/opportunity";

const PAGE_SIZE = 20;
const fields = { Job: "job_profile", Internship: "internship", Project: "project" };

export function useOpportunityPage(
  type: keyof typeof fields,
  student: string | null | undefined,
  filters: unknown[],
  load: (offset: number, size: number) => Promise<any>,
) {
  const key = JSON.stringify([type, student, ...filters]);
  const [cursor, setCursor] = useState({ key, page: 1 });
  const [version, setVersion] = useState(0);
  const [items, setItems] = useState<any[]>([]);
  const [studentApplications, setApplications] = useState<any[]>([]);
  const [statistics, setStatistics] = useState<Record<string, number>>({});
  const [totalCount, setTotalCount] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const currentPage = cursor.key === key ? cursor.page : 1;
  const loadPage = useEffectEvent(load);

  useEffect(() => {
    if (cursor.key !== key) {
      setCursor({ key, page: 1 });
      return;
    }
    let stale = false;
    setLoading(true);
    setError(false);
    const fetchPage = async () => {
      try {
        const [response, history] = await Promise.all([
          loadPage((currentPage - 1) * PAGE_SIZE, PAGE_SIZE),
          student ? getStudentApplications({ student, opportunity_type: type }).catch(() => null) : null,
        ]);
        if (stale) return;
        const apps = history?.data?.data ?? history?.message?.data ?? history?.data ?? history?.message;
        const applications: any[] = Array.isArray(apps) ? apps : [];
        const root = response?.data != null ? response : response?.message ?? response;
        // Jobs have a top-level items array and pagination. Other lists nest both under data.
        const body = Array.isArray(root?.data) ? root : root?.data ?? root;
        const rows = type === "Job" ? body?.data ?? body
          : type === "Project" ? body?.projects : body?.internships;
        if (!Array.isArray(rows)) throw new Error("Unexpected opportunity list response");
        const count = Number(body.pagination?.total_count ?? rows.length);
        const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
        if (currentPage > lastPage) {
          setCursor({ key, page: lastPage });
          return;
        }
        setTotalCount(count);
        setStatistics(body.statistics ?? root.statistics ?? {});
        setApplications(applications);
        setItems(rows.map(item => {
          const match = applications.find(app => app[fields[type]] === item.name);
          return { ...item, applied_status: applicationStage(match?.status, item.applied_status) };
        }));
      } catch (err) {
        if (stale) return;
        console.error("Failed to fetch opportunities", err);
        setError(true);
        setItems([]);
        setApplications([]);
        setStatistics({});
        setTotalCount(0);
      } finally {
        if (!stale) {
          setInitialized(true);
          setLoading(false);
        }
      }
    };
    const timer = setTimeout(fetchPage, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [key, cursor.key, currentPage, version, student, type]);

  const pagination = {
    currentPage,
    totalPages: Math.ceil(totalCount / PAGE_SIZE),
    onPageChange(page: number) {
      setCursor({ key, page });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  };
  return {
    items, setItems, studentApplications, statistics, totalCount, loading, initialized, error, pagination,
    refresh: () => setVersion(previous => previous + 1),
  };
}
