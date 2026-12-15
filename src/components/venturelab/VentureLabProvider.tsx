"use client";

// Global VentureLab state. The venture list (name, sector, stage, tagline,
// status, progress, and the student's permission on each venture) is owned by
// the backend. The canvas cache is a local extra keyed by the venture's
// document id and persisted to localStorage; the Execution Hub and the Team tab
// read and write the backend directly.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useAuth } from "@/context/AuthContext";
import {
  VENTURE_DEFAULT_STAGE,
  VENTURE_STATUS_ACTIVE,
  VENTURE_STATUS_ARCHIVED,
  ventureService,
  type ApiVenture,
} from "@/services/venture.services";
import { teamService, toPermission, type PendingInvitation, type VenturePermission } from "@/services/team.services";
import { executionService } from "@/services/execution.services";
import type { CanvasBlocks, RoadmapSummary, Venture, VentureNotification } from "@/types/venturelab";
import { createBlankVenture } from "@/lib/venturelab/mockData";
import { ventureStore, type PersistedState } from "@/lib/venturelab/store";
import { cloneBlocks, sameRoadmap, summarizeRoadmap } from "@/lib/venturelab/utils";

export interface VentureLabContextValue {
  ready: boolean;
  /** True while the venture list is being fetched from the backend. */
  loading: boolean;
  /** Set when the list could not be loaded. */
  loadError: string | null;
  /** Re-fetch the venture list. */
  refresh: () => Promise<void>;
  ventures: Venture[];
  activeVenture: Venture | null;
  notifications: VentureNotification[];

  // Access to the active venture ("Owner" when there is none).
  myPermission: VenturePermission;
  /** Owner only: invite / change / remove members, delete the venture. */
  isOwner: boolean;
  /** Owner or Editor: create and edit content. */
  canEdit: boolean;
  /** Viewer: read only. */
  isReadOnly: boolean;

  // Ventures
  setActiveVenture: (id: string) => void;
  /** Resolves with the new venture's id; rejects with the backend's message. */
  createVenture: (input: VentureInput) => Promise<string>;
  editVenture: (id: string, input: VentureInput) => Promise<void>;
  setArchived: (id: string, archived: boolean) => Promise<void>;
  duplicateVenture: (id: string) => Promise<void>;
  deleteVenture: (id: string) => Promise<void>;
  /** Fetch one venture's latest details from the backend. */
  syncVenture: (id: string) => Promise<void>;
  // Canvas (active venture) — the server owns the canvas (see canvas/useCanvas.ts);
  // this local copy is only a cache for Overview progress and header search.
  /** Replace the cached canvas with the server's latest. */
  replaceCanvasBlocks: (blocks: CanvasBlocks) => void;

  // Execution
  /** Record a venture's live roadmap totals (the Execution Hub calls this on every change). */
  setRoadmap: (id: string, roadmap: RoadmapSummary) => void;

  // Team
  /** Record how many accepted collaborators a venture has (from the Team tab). */
  setCollaboratorCount: (id: string, count: number) => void;
  /** Invitations waiting for the signed-in student (shared by the sidebar badge, banner and cards). */
  invitations: PendingInvitation[];
  /**
   * Accept or decline an invitation. Accepting re-fetches the venture list and makes the
   * joined venture active. Rejects with the backend's message.
   */
  respondInvitation: (inv: PendingInvitation, response: "Accepted" | "Declined") => Promise<void>;

  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;

}

/** Fields of the Create / Edit venture forms. `archetype` is the solution type id ("" = not chosen). */
export interface VentureInput {
  name: string;
  sector: string;
  description: string;
  archetype?: string;
}

const VentureLabContext = createContext<VentureLabContextValue | null>(null);

const EMPTY_STATE: PersistedState = { ventures: [], activeVentureId: null, notifications: [] };

/** Active venture, falling back to the first non-archived one. */
function resolveActive(s: PersistedState): Venture | null {
  return s.ventures.find((v) => v.id === s.activeVentureId) ?? s.ventures.find((v) => !v.archived) ?? null;
}

const touch = (v: Venture) => {
  v.updatedAt = new Date().toISOString();
};

const SECTOR_FALLBACK = ""; // venture has no sector yet

/** Fold a backend row into a local venture, keeping local canvas/roadmap extras. */
function applyApi(local: Venture, api: ApiVenture): Venture {
  return {
    ...local,
    // Older responses may not carry the access fields; a venture you can see without them is yours.
    myPermission: toPermission(api.my_permission) ?? local.myPermission ?? "Owner",
    isShared: api.is_shared !== undefined && api.is_shared !== null ? !!Number(api.is_shared) : (local.isShared ?? false),
    name: api.venture_name,
    sector: api.industry_sector || SECTOR_FALLBACK,
    // Older responses may not carry the field yet; keep what we know then.
    archetype: api.archetype !== undefined ? api.archetype || null : (local.archetype ?? null),
    stage: api.stage || VENTURE_DEFAULT_STAGE,
    description: api.tagline ?? "",
    archived: api.status === VENTURE_STATUS_ARCHIVED,
    overallProgress: typeof api.overall_progress === "number" ? api.overall_progress : local.overallProgress,
    createdAt: api.creation ? api.creation.replace(" ", "T") : local.createdAt,
    updatedAt: api.modified ? api.modified.replace(" ", "T") : local.updatedAt,
  };
}

const errorMessage = (e: unknown) => (e instanceof Error && e.message ? e.message : "Something went wrong. Please try again.");

export function VentureLabProvider({ children }: { children: React.ReactNode }) {
  // Server render and first hydration pass see `null` (not ready); the client then reads storage.
  const snapshot = useSyncExternalStore(ventureStore.subscribe, ventureStore.getSnapshot, ventureStore.getServerSnapshot);
  const ready = snapshot !== null;
  const state = snapshot ?? EMPTY_STATE;
  const setState = ventureStore.update;

  const { currentUser } = useAuth();
  const [sync, setSync] = useState<{ loading: boolean; error: string | null }>({ loading: true, error: null });

  /** Create the local scaffold for a backend row. */
  const scaffold = useCallback(
    (api: ApiVenture): Venture =>
      applyApi(createBlankVenture({ id: api.name, name: api.venture_name, sector: SECTOR_FALLBACK, stage: VENTURE_DEFAULT_STAGE, description: "" }), api),
    [],
  );

  /** Replace the venture list with the backend's, keeping local extras for ids we already know. */
  const reload = useCallback(() => {
    return ventureService.list().then(
      (rows) => {
        setState((s) => {
          const byId = new Map(s.ventures.map((v) => [v.id, v]));
          const ventures = rows.map((r) => {
            const known = byId.get(r.name);
            return known ? applyApi(known, r) : scaffold(r);
          });
          const activeVentureId = ventures.some((v) => v.id === s.activeVentureId) ? s.activeVentureId : null;
          return { ...s, ventures, activeVentureId };
        });
        setSync({ loading: false, error: null });
      },
      (e: unknown) => setSync({ loading: false, error: errorMessage(e) }),
    );
  }, [scaffold, setState]);

  useEffect(() => {
    void reload();
  }, [reload]);

  /* Pending invitations: an extra, so a failed fetch just shows none. */
  const [invitations, setInvitations] = useState<PendingInvitation[]>([]);
  const loadInvitations = useCallback(
    () =>
      teamService.getMyInvitations().then(
        (list) => setInvitations(list),
        () => undefined,
      ),
    [],
  );
  useEffect(() => {
    if (currentUser) void loadInvitations();
  }, [currentUser, loadInvitations]);

  const refresh = useCallback(() => {
    setSync({ loading: true, error: null });
    void loadInvitations();
    return reload();
  }, [reload, loadInvitations]);

  /** Upsert one backend row into the store. */
  const upsertApi = useCallback(
    (api: ApiVenture, makeActive = false) =>
      setState((s) => {
        const exists = s.ventures.some((v) => v.id === api.name);
        const ventures = exists
          ? s.ventures.map((v) => (v.id === api.name ? applyApi(v, api) : v))
          : [scaffold(api), ...s.ventures];
        return { ...s, ventures, activeVentureId: makeActive ? api.name : s.activeVentureId };
      }),
    [scaffold, setState],
  );

  /** Immutable update of one venture via a mutable draft clone. */
  const mutate = useCallback((pickId: (s: PersistedState) => string | null, fn: (draft: Venture) => void) => {
    setState((s) => {
      const id = pickId(s);
      if (!id) return s;
      return {
        ...s,
        ventures: s.ventures.map((v) => {
          if (v.id !== id) return v;
          const draft = structuredClone(v);
          fn(draft);
          touch(draft);
          return draft;
        }),
      };
    });
  }, [setState]);

  const mutateActive = (fn: (draft: Venture) => void) => mutate((s) => resolveActive(s)?.id ?? null, fn);

  const setCollaboratorCount = useCallback(
    (id: string, count: number) =>
      setState((s) =>
        s.ventures.some((v) => v.id === id && v.collaborators !== count)
          ? { ...s, ventures: s.ventures.map((v) => (v.id === id ? { ...v, collaborators: count } : v)) }
          : s,
      ),
    [setState],
  );

  /** Re-read one venture (stage, overall_progress…) after an action the backend may have advanced it on. */
  const syncVenture = useCallback(
    async (id: string) => {
      try {
        const api = await ventureService.details(id);
        if (api?.name) upsertApi(api);
      } catch {
        /* the list data is still good enough to show the venture */
      }
    },
    [upsertApi],
  );

  const setRoadmap = useCallback(
    (id: string, roadmap: RoadmapSummary) =>
      setState((s) =>
        s.ventures.some((v) => v.id === id && !sameRoadmap(v.roadmap, roadmap))
          ? { ...s, ventures: s.ventures.map((v) => (v.id === id ? { ...v, roadmap } : v)) }
          : s,
      ),
    [setState],
  );

  /*
   * Live roadmap totals + team size for Overview / cards: fetched once per venture per session
   * (after that the Execution Hub keeps the open venture current). Failures leave the
   * venture without totals, which shows as 0 / "No roadmap yet".
   */
  const roadmapLoaded = useRef(new Set<string>());
  const ventureIds = state.ventures.filter((v) => !v.archived).map((v) => v.id).join(",");
  useEffect(() => {
    if (sync.loading || sync.error || !ventureIds) return;
    for (const id of ventureIds.split(",")) {
      if (roadmapLoaded.current.has(id)) continue;
      roadmapLoaded.current.add(id);
      Promise.all([executionService.getMilestones(id), executionService.getTasks({ venture: id })]).then(
        ([milestones, { tasks }]) => setRoadmap(id, summarizeRoadmap(milestones, tasks)),
        () => roadmapLoaded.current.delete(id),
      );
      // Accepted collaborators, for the journey's Team step (also kept current by the Team tab).
      teamService.getTeamMembers(id).then(
        (team) => setCollaboratorCount(id, team.data.filter((m) => m.invitation_status === "Accepted").length),
        () => undefined,
      );
    }
  }, [ventureIds, sync.loading, sync.error, setRoadmap, setCollaboratorCount]);

  const activeVenture = useMemo(() => resolveActive(state), [state]);
  const myPermission: VenturePermission = activeVenture?.myPermission ?? "Owner";
  /** Current backend-shaped view of a venture, used to fill gaps in partial update responses. */
  const ventureFromStore = (id: string): ApiVenture | null => {
    const v = state.ventures.find((x) => x.id === id);
    return v
      ? {
          name: v.id,
          venture_name: v.name,
          tagline: v.description || null,
          student_owner: currentUser,
          stage: v.stage,
          status: v.archived ? VENTURE_STATUS_ARCHIVED : VENTURE_STATUS_ACTIVE,
          industry_sector: v.sector || null,
          archetype: v.archetype ?? null,
          overall_progress: v.overallProgress ?? null,
        }
      : null;
  };

  const value: VentureLabContextValue = {
    ready,
    loading: sync.loading,
    loadError: sync.error,
    refresh,
    ventures: state.ventures,
    activeVenture,
    notifications: state.notifications,

    myPermission,
    isOwner: myPermission === "Owner",
    canEdit: myPermission !== "Viewer",
    isReadOnly: myPermission === "Viewer",

    /* ---------------- Ventures ---------------- */
    setActiveVenture: (id) => setState((s) => ({ ...s, activeVentureId: id })),

    createVenture: async (input) => {
      const created = await ventureService.create({
        venture_name: input.name,
        tagline: input.description || null,
        student_owner: currentUser,
        stage: VENTURE_DEFAULT_STAGE,
        status: VENTURE_STATUS_ACTIVE,
        industry_sector: input.sector || null,
        archetype: input.archetype || null,
      });
      if (!created.name) throw new Error("The venture was created but the server did not return its id. Refresh to see it.");
      // Fill anything the response left out with what we sent.
      const row: ApiVenture = {
        student_owner: currentUser,
        stage: VENTURE_DEFAULT_STAGE,
        status: VENTURE_STATUS_ACTIVE,
        tagline: input.description || null,
        industry_sector: input.sector || null,
        archetype: input.archetype || null,
        venture_name: input.name,
        ...created,
        name: created.name,
      };
      upsertApi(row, true);
      return row.name;
    },

    editVenture: async (id, input) => {
      const updated = await ventureService.update({
        name: id,
        venture_name: input.name,
        tagline: input.description || null,
        industry_sector: input.sector || null,
        archetype: input.archetype || null,
      });
      upsertApi({
        ...(ventureFromStore(id) ?? ({} as ApiVenture)),
        name: id,
        venture_name: input.name,
        tagline: input.description || null,
        industry_sector: input.sector || null,
        archetype: input.archetype || null,
        ...updated,
      });
    },

    setArchived: async (id, archived) => {
      const status = archived ? VENTURE_STATUS_ARCHIVED : VENTURE_STATUS_ACTIVE;
      await ventureService.update({ name: id, status });
      setState((s) => {
        const ventures = s.ventures.map((v) => (v.id === id ? { ...v, archived, updatedAt: new Date().toISOString() } : v));
        // If the active venture is archived, hop to the next live one.
        const activeVentureId =
          archived && s.activeVentureId === id ? ventures.find((v) => !v.archived)?.id ?? null : s.activeVentureId;
        return { ...s, ventures, activeVentureId };
      });
    },

    duplicateVenture: async (id) => {
      const src = state.ventures.find((v) => v.id === id);
      if (!src) return;
      const created = await ventureService.create({
        venture_name: `${src.name} (Copy)`,
        tagline: src.description || null,
        student_owner: currentUser,
        stage: src.stage,
        status: VENTURE_STATUS_ACTIVE,
        industry_sector: src.sector || null,
        archetype: src.archetype || null,
      });
      if (!created?.name) throw new Error("The copy was created but the server did not return its id. Refresh to see it.");
      upsertApi({
        student_owner: currentUser,
        stage: src.stage,
        status: VENTURE_STATUS_ACTIVE,
        tagline: src.description || null,
        industry_sector: src.sector || null,
        archetype: src.archetype || null,
        venture_name: `${src.name} (Copy)`,
        ...created,
        name: created.name,
      });
    },

    deleteVenture: async (id) => {
      await ventureService.remove(id);
      setState((s) => {
        const ventures = s.ventures.filter((v) => v.id !== id);
        const activeVentureId = s.activeVentureId === id ? ventures.find((v) => !v.archived)?.id ?? null : s.activeVentureId;
        return { ...s, ventures, activeVentureId };
      });
    },                                                                                                                                                                                                                                                                                                                

    syncVenture,

    /* ---------------- Canvas (cache) ---------------- */
    replaceCanvasBlocks: (blocks) =>
      mutateActive((v) => {
        v.canvas.blocks = cloneBlocks(blocks);
        v.canvas.dirty = false;
      }),

    /* ---------------- Execution ---------------- */
    setRoadmap,

    /* ---------------- Team ---------------- */
    setCollaboratorCount,
    invitations,
    respondInvitation: async (inv, response) => {
      await teamService.respondInvitation(inv.name, response);
      setInvitations((xs) => xs.filter((x) => x.name !== inv.name));
      if (response !== "Accepted") return;
      await reload();
      // Open the venture they just joined.
      setState((s) => (s.ventures.some((v) => v.id === inv.venture) ? { ...s, activeVentureId: inv.venture } : s));
    },

    /* ---------------- Notifications ---------------- */
    markNotificationRead: (id) =>
      setState((s) => ({ ...s, notifications: s.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)) })),
    markAllNotificationsRead: () =>
      setState((s) => ({ ...s, notifications: s.notifications.map((n) => ({ ...n, read: true })) })),

  };

  return <VentureLabContext.Provider value={value}>{children}</VentureLabContext.Provider>;
}

export function useVentureLab(): VentureLabContextValue {
  const ctx = useContext(VentureLabContext);
  if (!ctx) throw new Error("useVentureLab must be used inside <VentureLabProvider>");
  return ctx;
}

/** Convenience for pages that require an active venture. */
export function useActiveVenture(): Venture | null {
  return useVentureLab().activeVenture;
}
