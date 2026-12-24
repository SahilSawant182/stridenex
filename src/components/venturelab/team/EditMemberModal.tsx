"use client";

import { useState } from "react";
import { Loader2, Save } from "lucide-react";
import type { CollaboratorPermission, TeamMemberRecord } from "@/services/team.services";
import { Modal, VLButton } from "../shared/primitives";
import { PermissionCards, RoleField } from "./InviteMemberModal";

/** Owner-only: change a collaborator's role title or Editor / Viewer access. Mount keyed by member. */
export default function EditMemberModal({
  member,
  onClose,
  onSave,
}: {
  member: TeamMemberRecord;
  onClose: () => void;
  onSave: (patch: { role_title?: string; permission_level?: CollaboratorPermission }) => Promise<void>;
}) {
  const [role, setRole] = useState(member.role_title);
  const [permission, setPermission] = useState<CollaboratorPermission>(member.permission_level);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const patch = {
    ...(role.trim() !== member.role_title ? { role_title: role.trim() } : {}),
    ...(permission !== member.permission_level ? { permission_level: permission } : {}),
  };
  const changed = Object.keys(patch).length > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!role.trim()) return setError("The role title can’t be empty.");
    if (!changed) return onClose();
    setBusy(true);
    setError(null);
    try {
      await onSave(patch);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : "Couldn’t save the changes.");
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onOpenChange={(o) => !o && !busy && onClose()}
      title={`Edit ${member.student_name}`}
      description={member.student_email || undefined}
      footer={
        <>
          <VLButton variant="outline" onClick={onClose} disabled={busy}>
            Cancel
          </VLButton>
          <VLButton type="submit" form="vl-edit-member" disabled={busy || !changed}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Save className="h-4 w-4" aria-hidden />} {busy ? "Saving…" : "Save changes"}
          </VLButton>
        </>
      }
    >
      <form id="vl-edit-member" onSubmit={submit} noValidate className="space-y-5">
        <RoleField id="vl-edit-role" value={role} onChange={setRole} />
        <PermissionCards name="vl-edit-permission" value={permission} onChange={setPermission} />
        {permission === "Viewer" && member.permission_level === "Editor" && (
          <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
            As a Viewer they can no longer be assigned tasks or make changes.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}
