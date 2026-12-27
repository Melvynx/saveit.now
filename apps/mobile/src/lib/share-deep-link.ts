import { normalizeHttpUrl } from "./share-intent-payload";

const SHARE_PAYLOAD_TYPES = ["weburl", "text"] as const;

export type ShareUnderlayRoute = "/" | "/welcome" | "/(tabs)";

export function isShareDataUrl(url: string | null | undefined): url is string {
  return typeof url === "string" && url.includes("dataUrl=");
}

export function getSharedHttpUrlFromLink(
  url: string | null | undefined,
): string | null {
  if (!isShareDataUrl(url)) return null;

  const queryStart = url.indexOf("?");
  if (queryStart < 0) return null;

  const hashStart = url.indexOf("#");
  const query = url.slice(
    queryStart + 1,
    hashStart > queryStart ? hashStart : undefined,
  );
  const params = new URLSearchParams(query);

  return normalizeHttpUrl(params.get("u") ?? params.get("url"));
}

export function shareIntentUrlsToTry(url: string) {
  const hashIndex = url.indexOf("#");
  const base = hashIndex >= 0 ? url.slice(0, hashIndex) : url;
  const fragment = hashIndex >= 0 ? url.slice(hashIndex + 1) : "";

  if ((SHARE_PAYLOAD_TYPES as readonly string[]).includes(fragment)) {
    return [url];
  }

  return SHARE_PAYLOAD_TYPES.map((type) => `${base}#${type}`);
}

export function getShareUnderlayRoute({
  hasUser,
  onboarding,
}: {
  hasUser: boolean;
  onboarding: boolean | null | undefined;
}): ShareUnderlayRoute {
  if (!hasUser) return "/";
  if (onboarding === false) return "/welcome";
  return "/(tabs)";
}
