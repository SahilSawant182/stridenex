import { differenceInCalendarDays, format, isValid, parseISO } from "date-fns";

export const parseDay = (iso?: string | null) => {
  if (!iso) return null;
  const d = parseISO(iso.slice(0, 10));
  return isValid(d) ? d : null;
};

export const fmtDay = (iso?: string | null) => {
  const d = parseDay(iso);
  return d ? format(d, "d MMM yyyy") : "No date";
};

/** Label + colour for a due/target date ("Due in 3 days", "2 days overdue"). */
export function dueInfo(iso: string | null | undefined, done: boolean, now = new Date()): { label: string; tone: string; overdue: boolean } {
  const d = parseDay(iso);
  if (!d) return { label: "No target date", tone: "text-slate-400", overdue: false };
  const label = format(d, "d MMM yyyy");
  if (done) return { label, tone: "text-slate-500", overdue: false };
  const days = differenceInCalendarDays(d, now);
  if (days < 0) return { label: `${label} · ${-days}d overdue`, tone: "text-red-600", overdue: true };
  if (days === 0) return { label: `${label} · due today`, tone: "text-orange-600", overdue: false };
  if (days <= 7) return { label: `${label} · in ${days}d`, tone: "text-orange-600", overdue: false };
  return { label, tone: "text-slate-500", overdue: false };
}
