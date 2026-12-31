"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ventureReviewService, type ReviewBooking } from "@/services/ventureReview.services";

export interface ReviewHistory {
  bookings: ReviewBooking[];
  loading: boolean;
  error: string | null;
  reload: () => Promise<void>;
}

/** Every gate review booking of a venture, across gates and mentors. */
export function useReviewHistory(ventureId: string): ReviewHistory {
  const [state, setState] = useState<Omit<ReviewHistory, "reload">>({ bookings: [], loading: true, error: null });
  const latest = useRef(0);

  const reload = useCallback(async () => {
    const id = ++latest.current;
    try {
      const bookings = await ventureReviewService.getHistory(ventureId);
      if (id === latest.current) setState({ bookings, loading: false, error: null });
    } catch (e) {
      if (id === latest.current) setState((p) => ({ ...p, loading: false, error: e instanceof Error && e.message ? e.message : "Review history didn’t load." }));
    }
  }, [ventureId]);

  useEffect(() => {
    void reload();
  }, [reload]);

  return { ...state, reload };
}
