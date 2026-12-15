"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertTriangle, Crown, FolderOpen, Eye, Loader2, Lock, MailPlus, PenLine, Plus, UserCheck, Users } from "lucide-react";
import { teamService, type CollaboratorPermission, type TeamMemberRecord, type TeamMembersResponse } from "@/services/team.services";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useVentureLab } from "../VentureLabProvider";
import { Card, EmptyState, Modal, PageHeader, VLButton } from "../shared/primitives";
import MetricKpiCard from "../overview/MetricKpiCard";
import TeamMemberTable from "./TeamMemberTable";
import InviteMemberModal, { PERMISSION_COPY, type InviteInput } from "./InviteMemberModal";
import EditMemberModal from "./EditMemberModal";
import PendingInvitations from "../ventures/PendingInvitations";

const errMsg = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

export default function TeamView() {
  const { activeVenture } = useVentureLab();
  return (
    <div className="space-y-6">
      {/* Invitations come first, whether or not a venture is selected. */}
      <PendingInvitations title="Invitations for You" />
      {activeVenture ? (
        // Keyed so switching ventures loads that venture's own team.
        <TeamBody key={activeVenture.id} ventureId={activeVenture.id} ventureName={activeVenture.name} />
      ) : (
        <NoVenture />
      )}
    </div>
  );
}

/** No active venture yet (e.g. a student who has only been invited so far). */
function NoVenture() {
  const router = useRouter();
  const { loading, loadError, refresh, invitations } = useVentureLab();
  return (
    <div className="space-y-6">
      <PageHeader title="Team & Collaboration" subtitle="Build your venture with co-founders and teammates." />
      {loading ? (
        <div className="flex h-48 items-center justify-center text-slate-500" role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Loading your ventures…
        </div>
      ) : loadError ? (
        <EmptyState
          icon={<AlertTriangle className="h-7 w-7" />}
          title="Couldn’t load your ventures"
          body={loadError}
          action={
            <VLButton variant="accent" onClick={() => void refresh()}>
              Try again
            </VLButton>
          }
        />
      ) : (
        <EmptyState
          icon={<FolderOpen className="h-7 w-7" />}
          title="No venture selected"
          body={
            invitations.length > 0
              ? "Accept an invitation above to join that venture and see its team, or start a venture of your own."
              : "Create a venture to invite collaborators, or wait for a founder to invite you to theirs."
          }
          action={
            <VLButton variant="accent" onClick={() => router.push("/venturelab/ventures")}>
              Go to My Ventures
            </VLButton>
          }
        />
      )}
    </div>
  );
}

type Load = { status: "loading" } | { status: "error"; error: string } | { status: "ready"; team: TeamMembersResponse };

function TeamBody({ ventureId, ventureName }: { ventureId: string; ventureName: string }) {
  const { isOwner: ownerFromList, setCollaboratorCount } = useVentureLab();
  const { currentUser } = useAuth();
  const { showToast } = useToast();
  const [load, setLoad] = useState<Load>({ status: "loading" });
  const [inviteKey, setInviteKey] = useState<number | null>(null);
  const [editing, setEditing] = useState<TeamMemberRecord | null>(null);
  const [removing, setRemoving] = useState<TeamMemberRecord | null>(null);
  const [removeBusy, setRemoveBusy] = useState(false);

  const apply = useCallback(
    (team: TeamMembersResponse) => {
      setLoad({ status: "ready", team });
      setCollaboratorCount(ventureId, team.data.filter((m) => m.invitation_status === "Accepted").length);
    },
    [ventureId, setCollaboratorCount],
  );

  useEffect(() => {
    let live = true;
    teamService.getTeamMembers(ventureId).then(
      (team) => live && apply(team),
      (e) => live && setLoad({ status: "error", error: errMsg(e) }),
    );
    return () => {
      live = false;
    };
  }, [ventureId, apply]);

  const fetchTeam = () => teamService.getTeamMembers(ventureId).then(apply);

  const retry = () => {
    setLoad({ status: "loading" });
    fetchTeam().catch((e) => setLoad({ status: "error", error: errMsg(e) }));
  };

  /** Re-read the team after a change; a failed refresh keeps what's on screen. */
  const refreshQuietly = () => fetchTeam().catch(() => undefined);

  const team = load.status === "ready" ? load.team : null;
  // The team response is authoritative; fall back to the venture list while it loads.
  const isOwner = team ? team.my_permission === "Owner" : ownerFromList;

  const header = (
    <PageHeader
      title="Team & Collaboration"
      subtitle={`Invite collaborators to ${ventureName} as Editors (read & write) or Viewers (read only).`}
      actions={
        isOwner ? (
          <VLButton onClick={() => setInviteKey(Date.now())} disabled={!team}>
            <Plus className="h-4 w-4" aria-hidden /> Invite Collaborator
          </VLButton>
        ) : (
          <p className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs font-medium text-slate-600">
            <Lock className="h-3.5 w-3.5" aria-hidden /> Only the venture owner can invite members or change permissions.
          </p>
        )
      }
    />
  );

  if (load.status === "loading") {
    return (
      <div className="space-y-6">
        {header}
        <div className="flex h-48 items-center justify-center text-slate-500" role="status">
          <Loader2 className="mr-2 h-5 w-5 animate-spin" aria-hidden /> Loading the team…
        </div>
      </div>
    );
  }
  if (load.status === "error") {
    return (
      <div className="space-y-6">
        {header}
        <EmptyState
          icon={<AlertTriangle className="h-7 w-7" />}
          title="Couldn’t load the team"
          body={load.error}
          action={
            <VLButton variant="accent" onClick={retry}>
              Try again
            </VLButton>
          }
        />
      </div>
    );
  }

  const { owner, data: members } = load.team;
  const accepted = members.filter((m) => m.invitation_status === "Accepted");
  const pending = members.filter((m) => m.invitation_status === "Invited").length;
  const editors = accepted.filter((m) => m.permission_level === "Editor").length;
  // Anyone already invited or on the team can't be invited again (declined invitations can).
  const excluded = new Set(
    [
      owner?.student_email,
      owner?.student,
      ...members.filter((m) => m.invitation_status !== "Declined").flatMap((m) => [m.student_email, m.student]),
    ]
      .filter((x): x is string => !!x)
      .map((x) => x.toLowerCase()),
  );

  const invite = async (input: InviteInput) => {
    await teamService.inviteTeamMember({ venture: ventureId, student: input.student, role_title: input.role_title, permission_level: input.permission_level });
    setInviteKey(null);
    showToast(`Invitation sent to ${input.student_name}`, "success");
    await refreshQuietly();
  };

  const saveMember = async (m: TeamMemberRecord, patch: { role_title?: string; permission_level?: CollaboratorPermission }) => {
    await teamService.updateTeamMember({ name: m.name, ...patch });
    setEditing(null);
    showToast(
      patch.permission_level ? `${m.student_name} is now ${patch.permission_level === "Editor" ? "an Editor" : "a Viewer"}` : `${m.student_name}’s role updated`,
      "success",
    );
    await refreshQuietly();
  };

  const confirmRemove = async () => {
    if (!removing) return;
    setRemoveBusy(true);
    try {
      await teamService.removeTeamMember(removing.name);
      showToast(`${removing.student_name} removed from ${ventureName}`, "info");
      setRemoving(null);
      await refreshQuietly();
    } catch (e) {
      showToast(`Couldn’t remove ${removing.student_name}: ${errMsg(e)}`, "error");
    } finally {
      setRemoveBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      {header}

      <section aria-label="Team metrics" className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <MetricKpiCard label="Total Members" value={(owner ? 1 : 0) + accepted.length} hint="Owner + collaborators" icon={Users} tone="blue" />
        <MetricKpiCard label="Active Collaborators" value={accepted.length} hint="Accepted invitations" icon={UserCheck} tone="green" />
        <MetricKpiCard label="Pending Invites" value={pending} hint="Waiting for a reply" icon={MailPlus} tone="orange" />
        <MetricKpiCard label="Write Access" value={(owner ? 1 : 0) + editors} hint="Owner + editors" icon={PenLine} tone="violet" />
      </section>

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-bold text-slate-900">Members &amp; collaborators</h2>
          <p className="text-xs text-slate-500">{isOwner ? "You manage access as the owner" : "Only the owner can change access"}</p>
        </div>
        <TeamMemberTable owner={owner} members={members} isOwner={isOwner} me={currentUser} onEdit={setEditing} onRemove={setRemoving} />
        {members.length === 0 && (
          <p className="border-t border-slate-100 px-5 py-6 text-center text-sm text-slate-500">
            {isOwner ? "No collaborators yet. Invite a co-founder or teammate to build this venture with you." : "No other collaborators yet."}
          </p>
        )}
      </Card>

      <Card className="p-5">
        <h2 className="mb-3 text-base font-bold text-slate-900">Access levels</h2>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-orange-50 text-orange-700">
              <Crown className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-sm text-slate-700">
              <strong className="text-slate-900">Owner:</strong> full access, plus inviting members, changing permissions and deleting the venture.
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-700">
              <PenLine className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-sm text-slate-700">
              <strong className="text-slate-900">{PERMISSION_COPY.Editor.title}:</strong> {PERMISSION_COPY.Editor.body}
            </p>
          </div>
          <div className="flex gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-600">
              <Eye className="h-5 w-5" aria-hidden />
            </span>
            <p className="text-sm text-slate-700">
              <strong className="text-slate-900">{PERMISSION_COPY.Viewer.title}:</strong> {PERMISSION_COPY.Viewer.body}
            </p>
          </div>
        </div>
      </Card>

      {isOwner && inviteKey !== null && (
        <InviteMemberModal key={inviteKey} open onOpenChange={(o) => !o && setInviteKey(null)} excluded={excluded} onInvite={invite} />
      )}

      {isOwner && editing && <EditMemberModal key={editing.name} member={editing} onClose={() => setEditing(null)} onSave={(patch) => saveMember(editing, patch)} />}

      <Modal
        open={isOwner && removing !== null}
        onOpenChange={(o) => !o && !removeBusy && setRemoving(null)}
        size="sm"
        title={removing ? `Remove ${removing.student_name}?` : "Remove collaborator?"}
        description="Their access will be revoked and any assigned tasks will be unassigned."
        footer={
          <>
            <VLButton variant="outline" onClick={() => setRemoving(null)} disabled={removeBusy}>
              Cancel
            </VLButton>
            <VLButton variant="danger" onClick={() => void confirmRemove()} disabled={removeBusy}>
              {removeBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />} {removeBusy ? "Removing…" : "Remove"}
            </VLButton>
          </>
        }
      >
        <p className="text-sm text-slate-600">You can invite them again later.</p>
      </Modal>
    </div>
  );
}
