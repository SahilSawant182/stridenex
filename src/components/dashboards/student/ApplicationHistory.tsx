import {
  CampusOfferLetter,
  driveDate,
  driveSkills,
} from "./CampusDriveDetails";
import { useState } from "react";
import {
  ArrowRight,
  BriefcaseBusiness,
  Building2,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  FileText,
  ListFilter,
  MapPin,
  RotateCcw,
  Search,
  SearchX,
  X,
  AlertCircle,
} from "lucide-react";
import { Pagination } from "@/components/ui/Pagination";
import type { useOpportunityPage } from "@/hooks/useOpportunityPage";

type Page = ReturnType<typeof useOpportunityPage>;
type History = Page["history"];

export function OpportunityViews({
  type,
  showHistory,
  setShowHistory,
}: History) {
  return (
    <div
      role="group"
      aria-label={`${type} view`}
      className="grid w-full grid-cols-2 items-stretch gap-1 rounded-xl border border-slate-200 bg-slate-100/80 p-1 sm:inline-grid sm:w-auto"
    >
      {[false, true].map((history) => {
        const Icon = history ? ClipboardList : BriefcaseBusiness;
        return (
          <button
            key={String(history)}
            type="button"
            aria-pressed={showHistory === history}
            onClick={() => setShowHistory(history)}
            className={`flex items-center justify-center min-h-11 gap-1.5 rounded-lg px-1 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 sm:px-4 sm:text-sm ${
              showHistory === history
                ? "bg-white text-orange-700 shadow-sm ring-1 ring-slate-200/70"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Icon className="h-4 w-4 shrink-0" aria-hidden />
            {history
              ? "My Applications"
              : type === "Campus Drive"
                ? "Campus Drives"
                : `${type} Opportunities`}
          </button>
        );
      })}
    </div>
  );
}

type DisplayFields = {
  job_title?: string;
  role_name?: string;
  internship_name?: string;
  project_name?: string;
  title?: string;
  company_name?: string;
  industry_name?: string;
  industry?: string;
};

type Application = DisplayFields & {
  name?: string;
  application_id?: string;
  status?: string;
  applied_status?: string;
  applied_on?: string;
  drive_name?: string;
  drive_status?: string;
  application_status?: string;
  offer_letter?: string;
  package_lpa?: number;
  remarks?: string;
  drive_details?: DisplayFields & {
    drive_date?: string;
    registration_deadline?: string;
    registeration_deadline?: string;
    college_name?: string;
    college?: string;
    package_offered?: string;
    criteria?: string;
    backlog?: number;
    required_skills?: unknown;
    description?: string;
  };
  opportunity_name?: string;
  opportunity_title?: string;
  opportunity_status?: string;
  job_profile?: string;
  internship?: string;
  project?: string;
  opportunity_details?: DisplayFields & {
    status?: string;
    location?: string;
    work_mode?: string;
    description?: string;
    duration?: string | number;
    salary_from?: number;
    salary_to?: number;
    stipend?: string;
    last_date?: string;
    application_deadline?: string;
    openings?: number;
    filled?: number;
  };
};

function displayNames(app: Application, type: History["type"]) {
  const details = app.drive_details ?? app.opportunity_details ?? {};
  const references = [
    app.application_id,
    app.name,
    app.drive_name,
    app.opportunity_name,
    app.job_profile,
    app.internship,
    app.project,
  ];
  const readable = (...values: unknown[]) => {
    for (const value of values) {
      if (typeof value !== "string") continue;
      const text = value.trim();
      if (!text || references.includes(text)) continue;
      if (
        /^(?:[\da-f]{10,}|[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[a-z]+(?:[-_][a-z]+)*[-_]\d[\d_-]*|\d+)$/i.test(
          text,
        )
      )
        continue;
      return text;
    }
  };
  const title = readable(
    details.job_title,
    details.role_name,
    details.project_name,
    details.title,
    app.job_title,
    app.role_name,
    app.project_name,
    app.opportunity_title,
    app.title,
    details.internship_name,
    app.internship_name,
  );
  const company = readable(
    details.company_name,
    details.industry_name,
    app.company_name,
    app.industry_name,
    details.industry,
    app.industry,
  );
  return { title: title || `${type} application`, company };
}

function displayDate(value?: string) {
  if (!value) return "";
  const date = new Date(value.slice(0, 10) + "T00:00:00");
  return Number.isNaN(date.getTime())
    ? ""
    : date.toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

type Props = Pick<
  Page,
  "history" | "totalCount" | "loading" | "error" | "pagination" | "refresh"
> & {
  onOffer?: (
    item: { name: string; application_id: string },
    type: string,
  ) => void;
};

const focus =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 focus-visible:ring-offset-2";
const tones = {
  positive: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  interview: "bg-violet-50 text-violet-800 ring-violet-200",
  shortlisted: "bg-amber-50 text-amber-800 ring-amber-200",
  rejected: "bg-rose-50 text-rose-800 ring-rose-200",
  applied: "bg-sky-50 text-sky-800 ring-sky-200",
};

function stageTone(stage: string) {
  if (/^(selected|accepted|awarded|completed|hired)$/i.test(stage))
    return tones.positive;
  if (/interview|^hr$/i.test(stage)) return tones.interview;
  if (/shortlisted/i.test(stage)) return tones.shortlisted;
  return /rejected/i.test(stage) ? tones.rejected : tones.applied;
}

function ApplicationCard({
  app,
  type,
  onOffer,
}: {
  app: Application;
  type: History["type"];
  onOffer: Props["onOffer"];
}) {
  const [expanded, setExpanded] = useState(false);
  const details = app.opportunity_details ?? {};
  const drive = app.drive_details;
  const stage =
    app.applied_status || app.application_status || app.status || "Applied";
  const posting = app.drive_status || app.opportunity_status || details.status;
  const id = app.application_id || app.name;
  const name =
    app.opportunity_name || app.job_profile || app.internship || app.project;
  const { title, company } = displayNames(app, type);
  const initials = company
    ?.split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
  const applied = displayDate(app.applied_on);
  const location = [details.location, details.work_mode]
    .filter(Boolean)
    .join(" · ");
  const deadline = displayDate(
    details.last_date || details.application_deadline,
  );
  const salary = [details.salary_from, details.salary_to]
    .filter(Boolean)
    .map((amount) => "₹" + Number(amount).toLocaleString("en-IN"))
    .join(" – ");
  const facts = [
    ["Application deadline", deadline],
    [
      "Duration",
      type === "Internship" || type === "Project"
        ? details.duration
          ? `${details.duration} Days`
          : "Not specified"
        : details.duration,
    ],
    ["Salary", salary],
    ["Drive date", driveDate(drive?.drive_date)],
    [
      "Registration deadline",
      driveDate(drive?.registration_deadline || drive?.registeration_deadline),
    ],
    ["College", drive?.college_name || drive?.college],
    ["Package offered", drive?.package_offered],
    [
      "Selected package",
      app.package_lpa ? app.package_lpa + " LPA" : undefined,
    ],
    ["Criteria", drive?.criteria],
    ["Backlogs allowed", drive?.backlog],
    ["Required skills", driveSkills(drive?.required_skills)],
    ["Remarks", app.remarks],
    ["Stipend", details.stipend],
    ["Openings", details.openings],
  ].filter(([, value]) => value != null && value !== "");
  const description = (drive?.description || details.description)
    ?.replace(/<\/?(p|br|li)\b[^>]*>/gi, "\n")
    .replace(/<[^>]*>/g, "")
    .trim();
  const hasDetails = facts.length > 0 || !!description;
  const attachment = type === "Campus Drive" && app.offer_letter;
  const offer =
    type !== "Campus Drive" && stage.toLowerCase() === "selected" && name && id;
  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white shadow-sm transition-shadow hover:shadow-md">
      <div className="flex-1 space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${stageTone(stage)}`}
          >
            <span className="size-1.5 rounded-full bg-current" />
            {stage}
          </span>
          {applied && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <CalendarDays size={14} aria-hidden /> Applied {applied}
            </span>
          )}
        </div>
        <div className="flex items-start gap-3">
          <div
            aria-hidden
            className="grid size-11 shrink-0 place-items-center rounded-xl bg-orange-50 text-sm font-bold text-orange-800 ring-1 ring-inset ring-orange-100"
          >
            {initials || <Building2 size={20} />}
          </div>
          <div className="min-w-0 space-y-1 [overflow-wrap:anywhere]">
            <h2 className="text-base font-bold leading-snug tracking-tight text-slate-900">
              {title}
            </h2>
            {company && (
              <p className="text-sm font-medium text-slate-600">{company}</p>
            )}
          </div>
        </div>
        {(location || posting) && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600">
            {location && (
              <span className="inline-flex min-w-0 items-center gap-1.5 [overflow-wrap:anywhere]">
                <MapPin size={15} className="shrink-0" />
                {location}
              </span>
            )}
            {posting && (
              <span className="inline-flex items-center gap-1.5">
                {/^(closed|expired)$/i.test(posting) ? (
                  <Clock3 size={15} />
                ) : (
                  <CheckCircle2 size={15} />
                )}
                {type} {posting.toLowerCase()}
              </span>
            )}
          </div>
        )}
      </div>
      {(hasDetails || offer || attachment) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-4 py-2 sm:px-5">
          {hasDetails && (
            <button
              type="button"
              aria-expanded={expanded}
              onClick={() => setExpanded(!expanded)}
              className={`inline-flex min-h-10 items-center gap-1 rounded-lg text-sm font-semibold text-slate-700 hover:text-orange-700 ${focus}`}
            >
              {expanded ? "Hide details" : "View details"}
              <ChevronDown
                size={16}
                className={`transition-transform ${expanded ? "rotate-180" : ""}`}
              />
            </button>
          )}
          {attachment && <CampusOfferLetter path={attachment} />}
          {offer && onOffer && (
            <button
              type="button"
              onClick={() => onOffer({ name, application_id: id }, type)}
              className={`inline-flex min-h-10 items-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 ${focus}`}
            >
              <FileText size={16} /> View Offer Letter
            </button>
          )}
        </div>
      )}
      {expanded && (
        <div className="space-y-4 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 p-5 [overflow-wrap:anywhere]">
          <dl className="grid grid-cols-2 gap-4">
            {facts.map(([label, value]) => (
              <div key={label}>
                <dt className="text-xs text-slate-500">{label}</dt>
                <dd className="mt-1 text-sm font-semibold text-slate-800">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
          {description && (
            <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600">
              {description}
            </p>
          )}
        </div>
      )}
    </article>
  );
}

export function ApplicationHistory({
  history,
  totalCount,
  pagination,
  loading,
  error,
  refresh,
  onOffer,
}: Props) {
  const {
    type,
    search,
    setSearch,
    status,
    setStatus,
    rows,
    statusCounts,
    setShowHistory,
  } = history;
  const stages =
    type === "Campus Drive"
      ? new Set([
          "Applied",
          "Shortlisted",
          "Selected",
          "Rejected",
          "Not Applied",
        ])
      : new Set([
          "Applied",
          "Shortlisted",
          "Tech Interview",
          "HR",
          "Selected",
          "Accepted",
          "Rejected",
          ...(type === "Project" ? ["Awarded", "Completed"] : ["Hired"]),
          ...Object.keys(statusCounts),
          status,
        ]);
  stages.delete("All");
  const filtered = !!search || status !== "All";
  const reset = () => {
    setSearch("");
    setStatus("All");
  };
  const EmptyIcon = error ? AlertCircle : filtered ? SearchX : ClipboardList;
  const plural = type.toLowerCase() + "s";
  return (
    <section
      aria-label={`${type} application history`}
      className="min-w-0 space-y-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            My Applications
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Track your {type.toLowerCase()} applications and review offers.
          </p>
        </div>
      </header>

      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50/70 px-3 focus-within:border-orange-500 focus-within:ring-2 focus-within:ring-orange-100">
            <Search className="size-4 shrink-0 text-slate-500" aria-hidden />
            <input
              type="search"
              aria-label="Search applications"
              placeholder="Search by title or company"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="h-11 min-w-0 flex-1 bg-transparent text-sm outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {search && (
              <button
                aria-label="Clear search"
                onClick={() => setSearch("")}
                className={`rounded-md p-2 text-slate-500 ${focus}`}
              >
                <X size={16} />
              </button>
            )}
          </div>
          <div className="relative">
            <ListFilter
              size={16}
              className="pointer-events-none absolute left-3 top-3.5 text-slate-500"
            />
            <select
              aria-label="Application status"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
              className={`h-11 w-full cursor-pointer appearance-none rounded-xl border border-slate-200 bg-white pl-10 pr-10 text-sm font-medium text-slate-700 sm:w-52 ${focus}`}
            >
              <option value="All">All statuses</option>
              {Array.from(stages).map((stage) => (
                <option key={stage}>{stage}</option>
              ))}
            </select>
            <ChevronDown
              size={16}
              className="pointer-events-none absolute right-3 top-3.5 text-slate-500"
            />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span role="status" className="mr-2 text-sm font-bold text-slate-800">
            {loading
              ? "Loading applications…"
              : error
                ? "Applications unavailable"
                : `${totalCount} application${totalCount === 1 ? "" : "s"}`}
          </span>
          {!loading &&
            !error &&
            Object.entries(statusCounts)
              .filter(([, count]) => count > 0)
              .map(([stage, count]) => (
                <button
                  key={stage}
                  aria-pressed={status === stage}
                  onClick={() => setStatus(status === stage ? "All" : stage)}
                  className={`inline-flex min-h-9 items-center gap-2 rounded-lg px-3 text-xs font-semibold ring-inset hover:ring-2 ${focus} ${stageTone(stage)} ${status === stage ? "ring-2" : "ring-1"}`}
                >
                  {stage}{" "}
                  <span className="font-bold tabular-nums">{count}</span>
                </button>
              ))}
          {filtered && (
            <button
              onClick={reset}
              className={`ml-auto inline-flex min-h-9 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-orange-700 hover:bg-orange-50 ${focus}`}
            >
              <RotateCcw size={13} /> Reset filters
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div aria-hidden className="grid gap-4 lg:grid-cols-2">
          {[1, 2, 3, 4].map((index) => (
            <div
              key={index}
              className="space-y-5 rounded-2xl border border-slate-200 bg-white p-5 motion-safe:animate-pulse"
            >
              <div className="h-5 w-24 rounded-full bg-slate-100" />
              <div className="h-10 w-3/4 rounded-lg bg-slate-100" />
              <div className="h-4 w-1/2 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      ) : error || !rows.length ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-14 text-center">
          <div className="mx-auto grid size-14 place-items-center rounded-2xl bg-orange-50 text-orange-700">
            <EmptyIcon size={26} />
          </div>
          <h2 className="mt-4 font-bold text-slate-900">
            {error
              ? "Couldn’t load your applications"
              : filtered
                ? "No matching applications"
                : "No applications yet"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {error
              ? type === "Campus Drive"
                ? error
                : "Check your connection and try again."
              : filtered
                ? "Try another title, company or status."
                : `Your applications will appear here once you apply for ${plural}.`}
          </p>
          <button
            onClick={
              error ? refresh : filtered ? reset : () => setShowHistory(false)
            }
            className={`mt-5 inline-flex min-h-11 items-center gap-2 rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-700 ${focus}`}
          >
            {error
              ? "Retry"
              : filtered
                ? "Show all applications"
                : `Browse ${plural}`}{" "}
            <ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <>
          <div className="grid items-start gap-4 lg:grid-cols-2">
            {rows.map((app: Application) => (
              <ApplicationCard
                key={app.application_id || app.name}
                app={app}
                type={type}
                onOffer={onOffer}
              />
            ))}
          </div>
          <Pagination
            {...pagination}
            className="flex-wrap gap-2 max-sm:justify-center max-sm:px-1"
          />
        </>
      )}
    </section>
  );
}
