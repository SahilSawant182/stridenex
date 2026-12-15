"use client";

import { Lock, Pencil, Trash2 } from "lucide-react";
import type { AssignableMember, InvitationStatus, TeamMemberRecord } from "@/services/team.services";
import { Avatar, Badge, IconButton } from "../shared/primitives";
import PermissionBadge from "../shared/PermissionBadge";

const STATUS_TONE: Record<InvitationStatus | "Active", string> = {
  Active: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  Accepted: "bg-emerald-50 text-emerald-800 ring-emerald-200",
  Invited: "bg-amber-50 text-amber-800 ring-amber-200",
  Declined: "bg-slate-100 text-slate-600 ring-slate-200",
};

function StatusBadge({ status }: { status: InvitationStatus | "Active" }) {
  return <Badge className={STATUS_TONE[status]}>{status}</Badge>;
}

function RoleBadge({ role }: { role: string }) {
  return role ? <Badge className="bg-white text-slate-700 ring-slate-200">{role}</Badge> : <span className="text-xs text-slate-400">—</span>;
}

function Identity({ name, email, you }: { name: string; email: string; you?: boolean }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={name} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
          <span className="truncate">{name}</span>
          {you && <span className="shrink-0 text-[11px] font-semibold text-slate-500">(you)</span>}
        </p>
        <p className="truncate text-xs text-slate-500">{email}</p>
      </div>
    </div>
  );
}

export interface TeamTableProps {
  owner: AssignableMember | null;
  members: TeamMemberRecord[];
  /** Only the Owner sees Edit / Remove. */
  isOwner: boolean;
  /** Signed-in student's email, to mark "(you)". */
  me?: string | null;
  onEdit: (m: TeamMemberRecord) => void;
  onRemove: (m: TeamMemberRecord) => void;
}

function Actions({ m, onEdit, onRemove }: { m: TeamMemberRecord } & Pick<TeamTableProps, "onEdit" | "onRemove">) {
  return (
    <span className="inline-flex">
      <IconButton label={`Edit role or permission for ${m.student_name}`} onClick={() => onEdit(m)}>
        <Pencil className="h-4 w-4" />
      </IconButton>
      <IconButton label={`Remove ${m.student_name}`} tone="danger" onClick={() => onRemove(m)}>
        <Trash2 className="h-4 w-4" />
      </IconButton>
    </span>
  );
}

export default function TeamMemberTable({ owner, members, isOwner, me, onEdit, onRemove }: TeamTableProps) {
  const isMe = (email: string) => !!me && email.toLowerCase() === me.toLowerCase();

  return (
    <>
      {/* Tablet & desktop */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full min-w-[760px] text-left text-sm">
          <caption className="sr-only">Venture owner and collaborators</caption>
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold uppercase tracking-wider text-slate-600">
              <th scope="col" className="px-5 py-3">Member</th>
              <th scope="col" className="px-3 py-3">Role</th>
              <th scope="col" className="px-3 py-3">Status</th>
              <th scope="col" className="px-3 py-3">Permission</th>
              <th scope="col" className="px-3 py-3 text-right">
                <span className="sr-only">Actions</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {owner && (
              <tr data-member="owner" className="bg-orange-50/30">
                <td className="max-w-[320px] px-5 py-3">
                  <Identity name={owner.student_name} email={owner.student_email} you={isMe(owner.student_email)} />
                </td>
                <td className="px-3 py-3">
                  <RoleBadge role="Owner" />
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status="Active" />
                </td>
                <td className="px-3 py-3">
                  <PermissionBadge level="Owner" />
                </td>
                <td className="px-3 py-3 text-right">
                  <span className="inline-flex h-11 w-11 items-center justify-center text-slate-300" title="The owner’s access can’t be changed">
                    <Lock className="h-4 w-4" aria-label="Locked" />
                  </span>
                </td>
              </tr>
            )}
            {members.map((m) => (
              <tr key={m.name} data-member={m.name} className="hover:bg-slate-50/60">
                <td className="max-w-[320px] px-5 py-3">
                  <Identity name={m.student_name} email={m.student_email} you={isMe(m.student_email)} />
                </td>
                <td className="px-3 py-3">
                  <RoleBadge role={m.role_title} />
                </td>
                <td className="px-3 py-3">
                  <StatusBadge status={m.invitation_status} />
                </td>
                <td className="px-3 py-3">
                  <PermissionBadge level={m.permission_level} />
                </td>
                <td className="px-3 py-2 text-right">{isOwner && <Actions m={m} onEdit={onEdit} onRemove={onRemove} />}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Phones */}
      <ul className="divide-y divide-slate-100 md:hidden">
        {owner && (
          <li data-member="owner" className="space-y-2 bg-orange-50/30 p-4">
            <div className="flex items-start justify-between gap-2">
              <Identity name={owner.student_name} email={owner.student_email} you={isMe(owner.student_email)} />
              <Lock className="mt-1 h-4 w-4 shrink-0 text-slate-300" aria-label="Locked" />
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <RoleBadge role="Owner" />
              <StatusBadge status="Active" />
              <PermissionBadge level="Owner" />
            </div>
          </li>
        )}
        {members.map((m) => (
          <li key={m.name} data-member={m.name} className="space-y-2 p-4">
            <div className="flex items-start justify-between gap-2">
              <Identity name={m.student_name} email={m.student_email} you={isMe(m.student_email)} />
              {isOwner && (
                <span className="-mr-2 -mt-2 shrink-0">
                  <Actions m={m} onEdit={onEdit} onRemove={onRemove} />
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <RoleBadge role={m.role_title} />
              <StatusBadge status={m.invitation_status} />
              <PermissionBadge level={m.permission_level} />
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
