import { useRouter, useLocalSearchParams } from "expo-router";
import { useEffect, useRef } from "react";
import { useShareIntentContext } from "expo-share-intent";
import { View, ActivityIndicator } from "react-native";

import { useAuth } from "../src/contexts/AuthContext";
import { captureIncomingSharePath } from "../src/lib/pending-share";
import { getShareUnderlayRoute, isShareDataUrl } from "../src/lib/share-deep-link";

export default function CatchAllPage() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { hasShareIntent, isReady } = useShareIntentContext();
  const { user, isLoading } = useAuth();
  const hasNavigated = useRef(false);

  useEffect(() => {
    if (hasNavigated.current) return;

    const slug = params.slug;
    const slugString = Array.isArray(slug)
      ? slug.join("/")
      : slug?.toString() || "";
    const queryUrl = Array.isArray(params.u)
      ? params.u[0]
      : typeof params.u === "string"
        ? params.u
        : undefined;
    const incomingShareUrl = slugString.includes("dataUrl")
      ? `saveit://${slugString}${
          queryUrl ? `?u=${encodeURIComponent(queryUrl)}` : ""
        }`
      : slugString;
    captureIncomingSharePath(incomingShareUrl);

    const hasShareDeepLink =
      hasShareIntent ||
      slugString.includes("dataUrl") ||
      isShareDataUrl(slugString) ||
      isShareDataUrl(incomingShareUrl);

    if (hasShareDeepLink) {
      if (isLoading) return;
      hasNavigated.current = true;
      router.replace(
        getShareUnderlayRoute({
          hasUser: Boolean(user),
          onboarding: user?.onboarding,
        }),
      );
      return;
    }

    if (isReady) {
      hasNavigated.current = true;
      router.replace("/");
    }
  }, [hasShareIntent, isLoading, isReady, params.slug, params.u, router, user]);

  return (
    <View style={{ flex: 1, justifyContent: "center", alignItems: "center" }}>
      <ActivityIndicator size="large" />
    </View>
  );
}
