import { capacity } from "@/utils/opportunity";

export function ProjectCapacity({ project }: { project: Parameters<typeof capacity>[0] }) {
  const { total, filled, remaining } = capacity(project);
  if (total == null && filled == null && remaining == null) return null;

  const counts = [
    { label: "Positions", value: total },
    { label: "Filled", value: filled },
    { label: "Remaining", value: remaining },
  ];

  return (
    <dl className="grid w-full max-w-sm grid-cols-3 divide-x divide-slate-200 rounded-xl border border-slate-100 bg-slate-50 py-2 text-center">
      {counts.map(({ label, value }) => (
        <div key={label}>
          <dt className="text-[10px] font-semibold text-slate-500">{label}</dt>
          <dd className="text-sm font-bold tabular-nums text-slate-800">{value ?? "—"}</dd>
        </div>
      ))}
    </dl>
  );
}
