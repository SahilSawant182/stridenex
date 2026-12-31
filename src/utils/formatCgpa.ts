export function formatCgpa(value: number | string | null | undefined): string {
  const cgpa = Number(value ?? 0);
  return Number.isFinite(cgpa) ? cgpa.toFixed(2) : "—";
}
