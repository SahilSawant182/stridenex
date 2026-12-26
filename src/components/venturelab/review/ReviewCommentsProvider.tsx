"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { buildThreads, ventureReviewService, type CommentEntity, type CommentThread, type ReviewComment } from "@/services/ventureReview.services";

interface ReviewCommentsValue {
  /** Threads on one item, oldest first. */
  threadsFor: (type: CommentEntity, id: string) => CommentThread[];
  /** Viewers read only. */
  canWrite: boolean;
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
  add: (type: CommentEntity, id: string, text: string, parent?: string) => Promise<void>;
  resolve: (comment: string, resolved: boolean) => Promise<void>;
}

const ReviewCommentsContext = createContext<ReviewCommentsValue | null>(null);
/** Null where comments don't apply (e.g. an old canvas version); threads then render nothing. */
export const useReviewComments = () => useContext(ReviewCommentsContext);

const keyOf = (type: string, id: string) => `${type}\n${id}`;

/**
 * Loads a venture's review comments once and hands them to every thread below it, so a
 * page with hundreds of tasks doesn't make a request per item.
 */
export function ReviewCommentsProvider({
  ventureId,
  canWrite,
  booking,
  offering,
  initial,
  children,
}: {
  ventureId: string;
  canWrite: boolean;
  /** The mentor's booking; their comments are filed under it. */
  booking?: string;
  offering?: string;
  /** Comments that came with the page's own payload (skips the first request). */
  initial?: ReviewComment[];
  children: React.ReactNode;
}) {
  const [comments, setComments] = useState<ReviewComment[]>(initial ?? []);
  const [loading, setLoading] = useState(!initial);
  const [error, setError] = useState<string | null>(null);
  /** Only the latest read may land, so a slow older one can't hide a new comment. */
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const next = await ventureReviewService.getComments(ventureId);
      if (id !== latest.current) return;
      setComments(next);
      setError(null);
    } catch (e) {
      if (id === latest.current) setError(e instanceof Error && e.message ? e.message : "Comments didn’t load.");
    } finally {
      if (id === latest.current) setLoading(false);
    }
  }, [ventureId]);

  const preloaded = !!initial;
  useEffect(() => {
    if (preloaded) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is set only after the request answers
    void reload();
  }, [preloaded, reload]);

  const value = useMemo<ReviewCommentsValue>(() => {
    const byItem = new Map<string, ReviewComment[]>();
    for (const c of comments) {
      const k = keyOf(c.entity_type, c.entity_id);
      byItem.set(k, [...(byItem.get(k) ?? []), c]);
    }
    return {
      threadsFor: (type, id) => buildThreads(byItem.get(keyOf(type, id)) ?? []),
      canWrite,
      loading,
      error,
      reload,
      add: async (entity_type, entity_id, comment_text, parent_comment) => {
        await ventureReviewService.addComment({ venture: ventureId, entity_type, entity_id, comment_text, parent_comment, booking, offering });
        await reload();
      },
      resolve: async (comment, resolved) => {
        await ventureReviewService.resolveComment(comment, resolved);
        await reload();
      },
    };
  }, [comments, canWrite, loading, error, reload, ventureId, booking, offering]);

  return <ReviewCommentsContext.Provider value={value}>{children}</ReviewCommentsContext.Provider>;
}

/** Hides comments from everything below it without remounting the page. */
export function ReviewCommentsVisibility({ hidden, children }: { hidden: boolean; children: React.ReactNode }) {
  const value = useReviewComments();
  return <ReviewCommentsContext.Provider value={hidden ? null : value}>{children}</ReviewCommentsContext.Provider>;
}
