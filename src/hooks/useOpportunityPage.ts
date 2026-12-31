import { useEffect, useEffectEvent, useRef, useState } from "react";
import { getMyCampusDriveApplications, getStudentApplications } from "@/services/student.services";
import { applicationError, applicationStage, browseStatus, type BrowseStatus, checkApplicationResponse } from "@/utils/opportunity";

const PAGE_SIZE = 20;
const fields = { Job: "job_profile", Internship: "internship", Project: "project", "Campus Drive": "drive_name" };

export function useOpportunityPage(
  type: keyof typeof fields,
  student: string | null | undefined,
  filters: unknown[],
  load: (offset: number, size: number, status?: string) => Promise<any>,
) {
  const [browseFilter, setBrowseFilter] = useState<BrowseStatus>("Open");
  const grouped = useRef<{ key: string; rows: Record<string, unknown>[] } | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("All");
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({});
  const key = JSON.stringify([type, student, showHistory, ...(showHistory ? [search, status] : [browseFilter, ...filters])]);
  const [loadedKey, setLoadedKey] = useState("");
  const [cursor, setCursor] = useState({ key, page: 1 });
  const [version, setVersion] = useState(0);
  const [items, setItems] = useState<any[]>([]);
  const [studentApplications, setApplications] = useState<any[]>([]);
  const [statistics, setStatistics] = useState<Record<string, number>>({});
  const [totalCount, setTotalCount] = useState(0);
  const [initialized, setInitialized] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const currentPage = cursor.key === key ? cursor.page : 1;
  const loadPage = useEffectEvent(load);

  useEffect(() => {
    if (cursor.key !== key) {
      setCursor({ key, page: 1 });
      return;
    }
    let stale = false;
    setLoading(true);
    setError(null);
    const fetchPage = async () => {
      try {
        const offset = (currentPage - 1) * PAGE_SIZE;
        const campus = type === "Campus Drive";
        const activeStatus = !campus && browseFilter === "Open" ? (type === "Job" ? "Open" : "Active") : undefined;
        const derived = !campus && !showHistory && (browseFilter === "Closed" || browseFilter === "Positions Filled");
        const params = { status, search: search.trim(), limit_start: offset, limit_page_length: PAGE_SIZE };
        const [response, history] = await Promise.all([
          !showHistory ? loadPage(derived ? 0 : offset, derived ? 100 : PAGE_SIZE, activeStatus)
            : campus ? getMyCampusDriveApplications(params)
            : getStudentApplications({ opportunity_type: type, ...params }),
          !showHistory && !campus && student
            ? getStudentApplications({ student, opportunity_type: type }).catch(() => null)
            : null,
        ]);
        if (stale) return;
        // Campus endpoints may return a permission error with an empty data array.
        if (campus) checkApplicationResponse(response, "Couldn’t load campus drive data.");
        const apps = history?.data?.data ?? history?.message?.data ?? history?.data ?? history?.message;
        const applications: any[] = Array.isArray(apps) ? apps : [];
        const unpack = (result: typeof response) => {
          const root = result?.data != null ? result : result?.message ?? result;
          const body = Array.isArray(root?.data) ? root : root?.data ?? root;
          const rows = showHistory || type === "Job" ? body?.data ?? body
            : campus ? body?.drives ?? body?.data ?? body
            : type === "Project" ? body?.projects : body?.internships;
          if (!Array.isArray(rows)) throw new Error("Unexpected opportunity list response");
          return {
            rows,
            count: Number(body.pagination?.total_count ?? root.pagination?.total_count ?? rows.length),
            stats: body.statistics ?? root.statistics ?? {},
          };
        };
        const first = unpack(response);
        const { stats } = first;
        let { rows, count } = first;
        // The API stores filled and manually closed posts under the same status.
        // Separate them before slicing pages, including expired posts in Closed.
        if (derived || (activeStatus && !showHistory && rows.some(row => browseStatus(row) !== "Open"))) {
          const cacheKey = JSON.stringify([key, version]);
          if (grouped.current?.key !== cacheKey || !offset) {
            let batch = derived ? first : unpack(await loadPage(0, 100, activeStatus));
            const matches = [];
            let scanned = 0;
            while (!stale) {
              matches.push(...batch.rows.filter(row => browseStatus(row) === browseFilter));
              scanned += batch.rows.length;
              if (!batch.rows.length || scanned >= batch.count) break;
              batch = unpack(await loadPage(scanned, 100, activeStatus));
            }
            if (stale) return;
            grouped.current = { key: cacheKey, rows: matches };
          }
          count = grouped.current.rows.length;
          rows = grouped.current.rows.slice(offset, offset + PAGE_SIZE);
        }
        const lastPage = Math.max(1, Math.ceil(count / PAGE_SIZE));
        if (currentPage > lastPage) {
          setCursor({ key, page: lastPage });
          return;
        }
        setLoadedKey(key);
        setTotalCount(count);
        if (showHistory) {
          setApplications(rows);
          setStatusCounts(stats.status_counts ?? {});
          setItems([]);
          return;
        }
        setStatistics(stats);
        if (campus) {
          setStatusCounts(stats.status_counts ?? {});
          setItems(rows);
          return;
        }
        setApplications(applications);
        setItems(rows.map(item => {
          const match = applications.find(app => (app.opportunity_name ?? app[fields[type]]) === item.name);
          return {
            ...item,
            application_id: item.application_id ?? match?.application_id ?? match?.name,
            applied_status: applicationStage(match?.applied_status, match?.status, item.applied_status),
          };
        }));
      } catch (err) {
        if (stale) return;
        console.error("Failed to fetch opportunities", err);
        setLoadedKey(key);
        const fallback = showHistory ? "Couldn’t load your applications." : "Couldn’t load opportunities.";
        setError(type === "Campus Drive" ? applicationError(err, fallback) : fallback);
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
  }, [key, cursor.key, currentPage, version, student, type, showHistory, search, status, browseFilter]);

  const pagination = {
    currentPage,
    totalPages: Math.ceil(totalCount / PAGE_SIZE),
    onPageChange(page: number) {
      setCursor({ key, page });
      window.scrollTo({ top: 0, behavior: "smooth" });
    },
  };
  return {
    items: loadedKey === key ? items : [], setItems, studentApplications, statistics, totalCount,
    browseFilter, setBrowseFilter, statusCounts, loading: loading || loadedKey !== key, initialized, error: loadedKey === key ? error : null, pagination,
    history: {
      type, showHistory, setShowHistory, search, setSearch, status, setStatus, statusCounts,
      rows: studentApplications,
    },
    refresh: () => setVersion(previous => previous + 1),
  };
}
