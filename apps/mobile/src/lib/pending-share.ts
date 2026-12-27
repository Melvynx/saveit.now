import { useSyncExternalStore } from "react";

import { getSharedHttpUrlFromLink, isShareDataUrl } from "./share-deep-link";

export type PendingShare = {
  rawUrl: string;
  httpUrl: string | null;
};

let pendingShare: PendingShare | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) {
    listener();
  }
}

export function getPendingShare() {
  return pendingShare;
}

export function subscribePendingShare(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function clearPendingShare() {
  if (pendingShare == null) return;
  pendingShare = null;
  emit();
}

export function resetPendingShareForTests() {
  pendingShare = null;
  listeners.clear();
}

export function captureIncomingSharePath(
  path: string | null | undefined,
): PendingShare | null {
  if (!path || !isShareDataUrl(path)) return null;

  const next: PendingShare = {
    rawUrl: path,
    httpUrl: getSharedHttpUrlFromLink(path),
  };
  pendingShare = next;
  emit();
  return next;
}

export function rewriteIncomingSharePath(path: string) {
  try {
    if (captureIncomingSharePath(path)) {
      return "/share-handler";
    }
    return path;
  } catch {
    return path;
  }
}

export function usePendingShare() {
  return useSyncExternalStore(
    subscribePendingShare,
    getPendingShare,
    getPendingShare,
  );
}
