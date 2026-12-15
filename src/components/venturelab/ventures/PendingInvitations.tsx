"use client";

import { useId, useState } from "react";
import { Check, Loader2, MailOpen, X } from "lucide-react";
import type { PendingInvitation } from "@/services/team.services";
import { useToast } from "@/context/ToastContext";
import { useVentureLab } from "../VentureLabProvider";
import { initials } from "@/lib/venturelab/utils";
import { cn } from "@/lib/utils";
import { Badge, VLButton } from "../shared/primitives";
import PermissionBadge from "../shared/PermissionBadge";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

/**
 * Invitations waiting for the signed-in student (shared state from the provider, so
 * every place that shows them stays in sync). Accepting one refreshes the venture list
 * and opens the joined venture.
 */
export default function PendingInvitations({ title = "Pending invitations" }: { title?: string }) {
  const { showToast } = useToast();
  const { invitations: invites, respondInvitation } = useVentureLab();
  const [busy, setBusy] = useState<string | null>(null);
  const headingId = useId();

  if (invites.length === 0) return null;

  const respond = async (inv: PendingInvitation, response: "Accepted" | "Declined") => {
    setBusy(inv.name);
    const label = inv.venture_name || inv.venture;
    try {
      await respondInvitation(inv, response);
      if (response === "Accepted") {
        showToast(`You joined ${label} as ${inv.permission_level === "Editor" ? "an Editor" : "a Viewer"} — it’s now your active venture`, "success");
      } else {
        showToast(`Invitation to ${label} declined`, "info");
      }
    } catch (e) {
      showToast(`Couldn’t ${response === "Accepted" ? "accept" : "decline"} the invitation: ${errMsg(e)}`, "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <section aria-labelledby={headingId} data-invitations={invites.length} className="overflow-hidden rounded-2xl border border-indigo-200 bg-gradient-to-r from-indigo-50 via-white to-orange-50 shadow-sm">
      <div className="flex items-center gap-2 border-b border-indigo-100 px-4 py-3 sm:px-5">
        <MailOpen className="h-4 w-4 text-[#0f0fbd]" aria-hidden />
        <h2 id={headingId} className="text-sm font-extrabold text-slate-900">
          {title}
        </h2>
        <span className="rounded-full bg-[#0f0fbd] px-2 py-0.5 text-[11px] font-bold tabular-nums text-white">{invites.length}</span>
      </div>
      <ul className="divide-y divide-indigo-100/70">
        {invites.map((inv) => {
          const working = busy === inv.name;
          const title = inv.venture_name || inv.venture;
          return (
            <li key={inv.name} data-invite={inv.name} className={cn("flex flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:px-5", working && "opacity-70")}>
              <span className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#0f0fbd] to-[#2e2ed9] text-xs font-bold text-white shadow-sm sm:flex">
                {initials(title)}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-sm text-slate-700">
                  <strong className="text-slate-900">{inv.owner_name || inv.owner_email || "A founder"}</strong> invited you to join{" "}
                  <strong className="text-slate-900">{title}</strong>
                </p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  {inv.role_title && <Badge className="bg-white text-slate-700 ring-slate-200">{inv.role_title}</Badge>}
                  <PermissionBadge level={inv.permission_level} />
                  {inv.industry_sector && <span className="text-xs text-slate-500">{inv.industry_sector}</span>}
                </div>
                {inv.tagline && <p className="mt-1 line-clamp-1 text-xs text-slate-500">{inv.tagline}</p>}
              </div>
              <div className="flex shrink-0 gap-2">
                <VLButton size="sm" variant="outline" onClick={() => void respond(inv, "Declined")} disabled={!!busy} aria-label={`Decline invitation to ${title}`}>
                  <X className="h-4 w-4" aria-hidden /> Decline
                </VLButton>
                <VLButton size="sm" onClick={() => void respond(inv, "Accepted")} disabled={!!busy} aria-label={`Accept invitation to ${title}`}>
                  {working ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Check className="h-4 w-4" aria-hidden />} Accept
                </VLButton>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
