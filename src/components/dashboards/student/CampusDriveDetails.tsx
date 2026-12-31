import { useState } from "react";
import { FileText } from "lucide-react";
import { apiService, BASE_DOMAIN } from "@/services/api.services";
import { useToast } from "@/context/ToastContext";

export function driveDate(value?: string) {
  if (!value) return "";
  const date = new Date(value.replace(" ", "T"));
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
    ...(value.includes(":") ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
}

export function driveSkills(value: unknown) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value.map(skill => typeof skill === "string" ? skill : skill?.skill || skill?.skill_name)
    .filter(Boolean).join(", ");
}

export function CampusOfferLetter({ path }: { path: string }) {
  const [busy, setBusy] = useState(false);
  const { showToast } = useToast();

  async function openLetter() {
    setBusy(true);
    try {
      const base = new URL(BASE_DOMAIN || "/", window.location.origin);
      const file = new URL(path, base);
      // Never forward the API credentials to a third-party attachment.
      if (file.origin !== base.origin || !/^\/(private\/)?files\//.test(file.pathname)) {
        throw new Error("Invalid attachment");
      }
      const blob: Blob = await apiService.get(file.href, { responseType: "blob" });
      if (!blob.size || /html|json/i.test(blob.type)) throw new Error("Invalid response");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      if (blob.type === "application/pdf") {
        link.target = "_blank";
        link.rel = "noopener noreferrer";
      } else {
        link.download = file.pathname.split("/").pop() || "Offer letter";
      }
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch {
      showToast("Could not open the offer letter. Please try again.", "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button type="button" disabled={busy} onClick={openLetter}
      className="inline-flex min-h-10 items-center gap-2 rounded-xl bg-orange-600 px-4 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60">
      <FileText size={16} /> {busy ? "Opening…" : "View Offer Letter"}
    </button>
  );
}
