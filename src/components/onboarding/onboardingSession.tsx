"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { useAuth } from "@/context/AuthContext";

type SessionState = "checking" | "ready" | "expired";

const hasStoredEmail = () =>
  ["currentUser", "userEmail"].some(key => {
    const email = localStorage.getItem(key)?.trim();
    return !!email && email !== "undefined" && email !== "null";
  });

/**
 * Onboarding verifies the email kept from signup or login. Once that is gone (after "Skip for now", or
 * when the browser data was cleared) nothing can be verified, so the user is sent to sign in again.
 */
export function useOnboardingSession(loginUrl = "/login"): SessionState {
  const { isInitialized, apiKey, getCurrentUser, logout } = useAuth();
  const router = useRouter();
  const [session, setSession] = useState<SessionState>("checking");

  useEffect(() => {
    if (!isInitialized) return;
    let active = true;
    const target = `${loginUrl}?message=session_expired`;

    const check = async () => {
      if (hasStoredEmail()) {
        setSession("ready");
        return;
      }
      // Signed in, but the email isn't known yet
      const user = apiKey ? await getCurrentUser() : null;
      if (!active) return;
      if (user) {
        setSession("ready");
        return;
      }
      setSession("expired");
      // Keys that no longer work have to go too, or the login page would send the user straight back here
      if (apiKey) logout(target);
      else if (target.startsWith("/")) router.replace(target);
      else window.location.replace(target);
    };
    check();

    // Going back can restore the page as it was before the browser data was cleared
    const handlePageShow = (event: PageTransitionEvent) => {
      if (event.persisted && !hasStoredEmail()) window.location.reload();
    };
    window.addEventListener("pageshow", handlePageShow);
    return () => {
      active = false;
      window.removeEventListener("pageshow", handlePageShow);
    };
    // Only once: signing out or finishing registration clears the session on purpose and has its own redirect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isInitialized]);

  return session;
}

/** Shown instead of the form until the session is known to be there. */
export const SessionCheck = ({ session }: { session: SessionState }) => (
  <div role="status" className="flex min-h-screen w-full items-center justify-center gap-2 bg-white px-4 text-sm text-slate-500">
    <Loader2 className="h-4 w-4 shrink-0 animate-spin text-accent" aria-hidden />
    {session === "expired" ? "Redirecting to sign in..." : "Loading..."}
  </div>
);
