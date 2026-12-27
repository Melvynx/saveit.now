import { useLocalSearchParams, useRouter } from "expo-router";
import { useEffect } from "react";

import { useAuth } from "../src/contexts/AuthContext";
import { captureIncomingSharePath } from "../src/lib/pending-share";
import { getShareUnderlayRoute } from "../src/lib/share-deep-link";

export default function ShareHandler() {
  const router = useRouter();
  const params = useLocalSearchParams<{ u?: string | string[] }>();
  const { user, isLoading } = useAuth();
  const sharedUrl = Array.isArray(params.u) ? params.u[0] : params.u;

  useEffect(() => {
    if (typeof sharedUrl === "string" && sharedUrl.length > 0) {
      captureIncomingSharePath(
        `saveit://dataUrl=saveitShareKey?u=${encodeURIComponent(sharedUrl)}#weburl`,
      );
    }
  }, [sharedUrl]);

  useEffect(() => {
    if (isLoading) return;
    router.replace(
      getShareUnderlayRoute({
        hasUser: Boolean(user),
        onboarding: user?.onboarding,
      }),
    );
  }, [isLoading, router, user]);

  return null;
}
