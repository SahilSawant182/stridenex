import { availability } from "@/utils/opportunity";

export function PostingStatus({ post }: { post: Parameters<typeof availability>[0] }) {
  const { industryStatus, label } = availability(post);
  const color = industryStatus === "Expired" ? "bg-amber-50 text-amber-800"
    : industryStatus === "Closed" ? "bg-red-50 text-red-700"
    : industryStatus === "Active" || industryStatus === "Open" ? "bg-emerald-50 text-emerald-700"
    : "bg-slate-50 text-slate-600";
  return (
    <span className={`rounded-lg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${color}`}>
      {industryStatus}{label === "Positions Filled" && " · Positions Filled"}
    </span>
  );
}
