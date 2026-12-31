"use client";

import { useState } from "react";
import { CalendarDays, CheckCircle2, Clock, Loader2, Search, X } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useOpportunityPage } from "@/hooks/useOpportunityPage";
import { applyCampusDrive, getCampusDriveList } from "@/services/student.services";
import { BASE_URL } from "@/services/api.services";
import { applicationError, applicationStage, checkApplicationResponse } from "@/utils/opportunity";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogOverlay, DialogPortal, DialogTitle, DialogTrigger } from "@radix-ui/react-dialog";
import { BaseCard } from "../shared/BaseCard";
import { Badge } from "@/components/ui/badge";
import Dropdown from "@/components/ui/Dropdown";
import { Pagination } from "@/components/ui/Pagination";
import { ApplicationHistory, OpportunityViews } from "./ApplicationHistory";
import { driveDate, driveSkills } from "./CampusDriveDetails";

type Drive = {
  name: string;
  company_name?: string;
  company?: string;
  industry_name?: string;
  industry?: string;
  job_title?: string;
  role?: string;
  college?: string;
  college_name?: string;
  status: string;
  applied_status?: string;
  application_id?: string;
  drive_date?: string;
  registration_deadline?: string;
  registeration_deadline?: string;
  can_apply?: boolean | number | string;
  is_eligible?: boolean | number | string;
  ineligibility_reasons?: string[] | string;
  criteria?: string;
  backlog?: number;
  package_offered?: string;
  required_skills?: unknown;
  required_skill?: unknown;
  description?: string;
  branches?: string[];
};

function registration(drive: Drive) {
  const applied = applicationStage(drive.applied_status) || (drive.application_id ? "Applied" : null);
  const eligible = !["false", "0"].includes(String(drive.is_eligible));
  const open = drive.status === "Registrations Open";
  const allowed = open && !applied && eligible && ["true", "1"].includes(String(drive.can_apply));
  const reasons = drive.ineligibility_reasons;
  const reason = Array.isArray(reasons) ? reasons.join(" · ") : reasons;
  const label = applied || (!open ? drive.status : !eligible ? "Not eligible" : allowed ? "Apply Now" : "Unavailable");
  return { allowed, label, reason: !applied && !allowed ? reason : null };
}

function DriveCard({ drive, busy, apply }: {
  drive: Drive; busy: string | null; apply: (drive: Drive) => void;
}) {
  const title = drive.job_title || drive.role || "Campus placement drive";
  const company = drive.company_name || drive.company || drive.industry_name || drive.industry;
  const deadline = driveDate(drive.registration_deadline || drive.registeration_deadline);
  const { allowed, label, reason } = registration(drive);
  const open = drive.status === "Registrations Open";
  const skills = driveSkills(drive.required_skills ?? drive.required_skill).split(",").map(skill => skill.trim()).filter(Boolean);
  const description = drive.description?.replace(/<[^>]*>/g, " ").trim();
  const college = drive.college_name || drive.college;
  const date = driveDate(drive.drive_date);
  const facts = [
    ["Drive date", date], ["Registration deadline", deadline],
    ["Package offered", drive.package_offered], ["Criteria", drive.criteria],
    ["Backlogs allowed", drive.backlog], ["College", college],
    ["Branches", String(drive.branches ?? "")],
  ].filter(([, value]) => value != null && value !== "");
  const avatar = (
    <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-xl border border-orange-100 bg-orange-50 text-lg font-bold text-orange-600 shadow-sm">
      {title[0].toUpperCase()}
    </span>
  );
  const statusBadge = (
    <Badge variant="outline" className={`text-[10px] font-bold ${open
      ? "border-emerald-100 bg-emerald-50 text-emerald-700"
      : drive.status === "Closed" ? "border-red-100 bg-red-50 text-red-700" : "border-slate-200 bg-slate-50 text-slate-600"}`}>
      {drive.status}
    </Badge>
  );
  const skillTags = (limit = skills.length) => (
    <div className="flex flex-wrap gap-1.5">
      {skills.slice(0, limit).map((skill, index) => (
        <span key={index} className="max-w-full break-words rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700">{skill}</span>
      ))}
      {skills.length > limit && <span className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[11px] font-semibold text-slate-500">+{skills.length - limit} more</span>}
    </div>
  );
  const warning = reason && <p className="rounded-xl bg-amber-50 p-3 text-xs font-medium text-amber-900">{reason}</p>;
  const applyButton = (
    <Button type="button" disabled={!allowed || !!busy} onClick={() => apply(drive)}
      className="h-10 rounded-xl bg-orange-500 px-5 text-xs font-bold text-white shadow-sm hover:bg-orange-600 disabled:bg-slate-100 disabled:text-slate-600 disabled:opacity-100">
      {busy === drive.name ? <Loader2 className="size-4 animate-spin" aria-label="Applying" /> : label}
    </Button>
  );
  return (
    <BaseCard className="flex h-full min-w-0 flex-col gap-4 border-slate-200 hover:shadow-lg">
      <div className="flex items-start gap-3">
        {avatar}
        <div className="min-w-0 flex-1 break-words">
          <h2 className="line-clamp-2 font-bold leading-snug text-slate-800">{title}</h2>
          {company && <p className="mt-1 text-xs font-medium text-slate-500">{company}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {statusBadge}
        {drive.package_offered && <Badge variant="outline" className="border-emerald-200 bg-emerald-50 text-[10px] font-bold text-emerald-700">Package · {drive.package_offered}</Badge>}
        {drive.criteria && <Badge variant="outline" className="border-purple-200 bg-purple-50 text-[10px] font-bold text-purple-700">{drive.criteria}</Badge>}
      </div>
      <div className="space-y-2 text-xs font-medium text-slate-600">
        {date && <p className="flex items-center gap-2"><CalendarDays size={14} className="shrink-0 text-slate-400" /> Drive · {date}</p>}
        {deadline && <p className="flex items-center gap-2 text-orange-700"><Clock size={14} className="shrink-0" /> Apply by {deadline}</p>}
      </div>
      {description && <p className="line-clamp-2 break-words text-xs font-medium leading-relaxed text-slate-600">{description}</p>}
      {!!skills.length && skillTags(3)}
      {warning}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-4">
        <Dialog>
          <DialogTrigger className="min-h-10 text-xs font-bold uppercase tracking-wider text-slate-500 hover:text-slate-800">
            View Details
          </DialogTrigger>
          <DialogPortal>
            <DialogOverlay className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm" />
            <DialogContent className="fixed left-1/2 top-1/2 z-50 flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-slate-100 bg-white shadow-2xl focus:outline-none">
              <header className="flex items-start gap-3 border-b border-slate-100 bg-slate-50/50 p-4 sm:p-6">
                {avatar}
                <div className="min-w-0 flex-1 break-words">
                  <DialogTitle className="font-extrabold leading-tight text-slate-800">{title}</DialogTitle>
                  <DialogDescription className="mb-2 mt-1 text-xs font-semibold text-slate-500">{company || college || "Campus drive"}</DialogDescription>
                  {statusBadge}
                </div>
                <DialogClose aria-label="Close details" className="grid size-8 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-500 hover:bg-slate-100">
                  <X size={16} />
                </DialogClose>
              </header>
              <div className="min-h-0 space-y-5 overflow-y-auto p-4 sm:p-6">
                <dl className="grid grid-cols-2 gap-3">
                  {facts.map(([key, value]) => (
                    <div key={key} className="rounded-xl border border-slate-100 bg-slate-50/50 p-3">
                      <dt className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{key}</dt>
                      <dd className="mt-1 break-words text-sm font-bold text-slate-700">{value}</dd>
                    </div>
                  ))}
                </dl>
                {!!skills.length && <section>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Required Skills</h3>
                  {skillTags()}
                </section>}
                {description && <section>
                  <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-500">Drive Description</h3>
                  <p className="whitespace-pre-line break-words text-sm leading-relaxed text-slate-700">{description}</p>
                </section>}
                {warning}
              </div>
              <footer className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 bg-slate-50/50 px-5 py-4">
                <DialogClose asChild><Button variant="outline" className="h-10 rounded-xl">Close</Button></DialogClose>
                {applyButton}
              </footer>
            </DialogContent>
          </DialogPortal>
        </Dialog>
        {applyButton}
      </div>
    </BaseCard>
  );
}

export default function CampusDrivesTabContent() {
  const { currentUser } = useAuth();
  return currentUser ? <StudentDrives key={currentUser} user={currentUser} /> : <p>Sign in to view campus drives.</p>;
}

function StudentDrives({ user }: { user: string }) {
  const { showToast } = useToast();
  const [search, setSearch] = useState("");
  const [skills, setSkills] = useState<string[]>([]);
  const [status, setStatus] = useState("All");
  const [applying, setApplying] = useState<string | null>(null);

  const page = useOpportunityPage("Campus Drive", user, [search, skills, status], (offset, size) =>
    getCampusDriveList({
      required_skill: skills.join(",") || undefined, search: search.trim(), status,
      limit_start: offset, limit_page_length: size,
    })
  );

  async function apply(drive: Drive) {
    if (!registration(drive).allowed || applying) return;
    setApplying(drive.name);
    try {
      const response = await applyCampusDrive({
        drive: drive.name, remarks: "Applying to campus drive.",
      });
      const fallback = "Could not submit your campus drive application.";
      checkApplicationResponse(response, fallback);
      const result = typeof response.message === "object" ? response.message : response;
      if (!result?.success && Number(result?.status ?? response.status) !== 200 &&
          !/^success$/i.test(result?.status) && !/\bsuccessfully\b/i.test(result?.message)) {
        throw new Error(applicationError(response, fallback));
      }
      showToast("Campus drive application submitted.", "success");
    } catch (error) {
      showToast(applicationError(error, "Could not apply. Please try again."), "error");
    } finally {
      setApplying(null);
      page.refresh();
    }
  }

  const { history, loading, error, items, totalCount, statusCounts, pagination, refresh } = page;
  const stats = [
    { title: "Registrations Open", count: statusCounts["Registrations Open"], icon: CalendarDays, color: "bg-emerald-50 text-emerald-600" },
    { title: "Closed", count: statusCounts.Closed, icon: Clock, color: "bg-orange-50 text-orange-600" },
    { title: "Completed", count: statusCounts.Completed, icon: CheckCircle2, color: "bg-purple-50 text-purple-600" },
  ].filter(stat => stat.count != null);
  const filtered = search || skills.length || status !== "All";
  return (
    <div className="space-y-6">
      <OpportunityViews {...history} />
      {history.showHistory ? (
        <ApplicationHistory {...page} />
      ) : (
        <section className="space-y-5">
          <header className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-xl font-bold tracking-tight text-slate-900 md:text-2xl">Campus Drives</h1>
                {!loading && !error && (
                  <button type="button" onClick={() => setStatus("All")} title="Show all drive statuses"
                    className="inline-flex items-center gap-1.5 rounded-full border border-blue-100 bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100">
                    Total Drives <strong className="tabular-nums">{totalCount}</strong>
                  </button>
                )}
              </div>
              <p className="mt-1 text-sm font-medium text-slate-500">Explore placement opportunities at your college and check your eligibility.</p>
            </div>
            {!!filtered && <button className="text-sm font-semibold text-orange-700"
              onClick={() => { setSearch(""); setSkills([]); setStatus("All"); }}>Reset filters</button>}
          </header>
          <div className="grid gap-3 md:grid-cols-3">
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 focus-within:border-orange-500">
              <Search size={16} className="shrink-0 text-slate-500" />
              <input type="search" aria-label="Search campus drives" placeholder="Search by title or company"
                className="h-11 min-w-0 flex-1 text-sm outline-none" value={search} onChange={event => setSearch(event.target.value)} />
            </label>
            <Dropdown id="skill-filter" modalTitle="Skills" placeholder="Filter by skill"
              endpoint={`${BASE_URL}method/stridenex_app.api_stridenex_app.college.master.get_master_data`}
              params={{ doctype: "Skill" }}
              mapOptions={(data: { name: string }[]) => data.map(skill => ({ value: skill.name, label: skill.name }))}
              value={skills} onChange={setSkills} multiSelect searchable />
            <select aria-label="Drive status" className="h-11 rounded-xl border border-slate-200 bg-white px-3 text-sm"
              value={status} onChange={event => setStatus(event.target.value)}>
              <option value="All">All statuses</option>
              {["Registrations Open", "Closed", "Completed"].map(stage => <option key={stage}>{stage}</option>)}
            </select>
          </div>
          {!loading && !error && stats.length > 0 && <div className="flex flex-wrap gap-4">
            {stats.map(({ title, count, icon: Icon, color }) => (
              <button key={title} type="button" aria-pressed={status === title}
                onClick={() => setStatus(status === title ? "All" : title)}
                className="flex min-w-[150px] flex-1 max-w-xs items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition-shadow hover:shadow-md aria-pressed:border-orange-300">
                <span className={`rounded-xl p-3 ${color}`}><Icon size={20} /></span>
                <span><span className="block text-[10px] font-bold uppercase tracking-wider text-slate-500">{title}</span>
                  <span className="text-2xl font-black text-slate-800">{count}</span></span>
              </button>
            ))}
          </div>}
          {loading ? <p role="status">Loading campus drives…</p> : error ? (
            <div role="alert" className="rounded-xl bg-red-50 p-4 text-sm text-red-800">
              <p>{error}</p>
              <button className="mt-2 font-semibold underline" onClick={refresh}>Retry</button>
            </div>
          ) : !items.length ? (
            <p className="rounded-2xl border border-dashed bg-white p-10 text-center text-slate-600">
              {filtered ? "No campus drives match your filters." : "No campus drives are available right now."}
            </p>
          ) : (
            <>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {items.map(drive => <DriveCard key={drive.name} drive={drive} busy={applying} apply={apply} />)}
              </div>
              <Pagination {...pagination} />
            </>
          )}
        </section>
      )}
    </div>
  );
}
