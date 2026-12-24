"use client";

import { Crown, Eye, PenLine } from "lucide-react";
import type { VenturePermission } from "@/services/team.services";
import { Badge } from "./primitives";

/** Owner (orange) · Editor (Read & Write, indigo) · Viewer (Read Only, slate). */
export default function PermissionBadge({ level }: { level: VenturePermission }) {
  if (level === "Owner") {
    return (
      <Badge data-permission-badge="Owner" className="bg-orange-50 text-orange-800 ring-orange-200">
        <Crown className="h-3 w-3" aria-hidden /> Owner
      </Badge>
    );
  }
  return level === "Editor" ? (
    <Badge data-permission-badge="Editor" className="bg-indigo-50 text-indigo-800 ring-indigo-200">
      <PenLine className="h-3 w-3" aria-hidden /> Editor (Read &amp; Write)
    </Badge>
  ) : (
    <Badge data-permission-badge="Viewer" className="bg-slate-100 text-slate-700 ring-slate-200">
      <Eye className="h-3 w-3" aria-hidden /> Viewer (Read Only)
    </Badge>
  );
}
