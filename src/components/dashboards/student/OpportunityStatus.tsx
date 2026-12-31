import { Badge } from "@/components/ui/badge";
import { browseStatus, browseStatuses, type BrowseStatus } from "@/utils/opportunity";

const colors = {
  Open: "border-emerald-200 bg-emerald-50 text-emerald-800",
  "Positions Filled": "border-amber-200 bg-amber-50 text-amber-800",
  Closed: "border-slate-200 bg-slate-100 text-slate-700",
};

export function OpportunityBadge({ post }: { post: Parameters<typeof browseStatus>[0] }) {
  const status = browseStatus(post);
  return <Badge variant="outline" className={`whitespace-nowrap text-[10px] font-bold ${colors[status]}`}>{status}</Badge>;
}

export function OpportunityStatusFilter({ value, onChange }: {
  value: BrowseStatus;
  onChange: (next: BrowseStatus) => void;
}) {
  return (
    <div role="group" aria-label="Opportunity status" className="flex flex-wrap items-center gap-2">
      <span className="mr-1 text-xs font-semibold text-slate-600">Status</span>
      {browseStatuses.map(status => (
        <button key={status} type="button" aria-pressed={value === status}
          onClick={() => onChange(status)}
          className={`inline-flex min-h-9 items-center gap-2 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:ring-2 focus-visible:ring-orange-500 ${
            value === status ? "border-slate-900 bg-slate-900 text-white" : "border-slate-200 bg-white text-slate-600 hover:border-slate-400"
          }`}>
          {status !== "All" && <span aria-hidden className={`size-2 rounded-full ${
            status === "Open" ? "bg-emerald-500" : status === "Closed" ? "bg-slate-400" : "bg-amber-500"
          }`} />}
          {status}
        </button>
      ))}
    </div>
  );
}
