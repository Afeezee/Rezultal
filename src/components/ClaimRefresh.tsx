"use client";

import { useAuth } from "@clerk/nextjs";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/**
 * After the server changes a user's role in Clerk publicMetadata, the session
 * token (and its `role` claim) can lag up to 60s. This component forces a
 * fresh token, then sends the user to their destination.
 */
export function ClaimRefresh({ to }: { to: string }) {
  const { getToken } = useAuth();
  const router = useRouter();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        await getToken({ skipCache: true });
      } catch {
        // fall through — the redirect target re-checks the role anyway
      }
      if (!cancelled) {
        router.replace(to);
        router.refresh();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [getToken, router, to]);

  return null;
}
