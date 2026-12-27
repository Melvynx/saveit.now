import { api } from "@convex/_generated/api";
import { useMutation } from "convex/react";
import { useLinkingURL } from "expo-linking";
import { ShareIntentModule, useShareIntentContext } from "expo-share-intent";
import { useCallback, useEffect, useRef, useState } from "react";
import { Modal } from "react-native";

import { useAuth } from "../../contexts/AuthContext";
import { hapticSuccess, hapticWarning } from "../../lib/haptics";
import {
  clearPendingShare,
  usePendingShare,
} from "../../lib/pending-share";
import {
  getSharedHttpUrlFromLink,
  isShareDataUrl,
  shareIntentUrlsToTry,
} from "../../lib/share-deep-link";
import {
  getShareIntentPayload,
  type ShareIntentPayload,
  type ShareIntentPayloadError,
} from "../../lib/share-intent-payload";
import { deriveShareSaveState } from "../../lib/share-save-state";
import type { SignInStep } from "../../screens/SignInScreen";
import {
  ShareSaveDialog,
  type ShareSaveError,
} from "./share-save-dialog";

const SAVE_TIMEOUT_MS = 30000;
const SAVE_SUCCESS_VISIBLE_MS = 1400;

function getMutationErrorMessage(error: unknown) {
  const data =
    typeof error === "object" && error !== null && "data" in error
      ? (error as { data?: unknown }).data
      : null;

  const dataMessage =
    typeof data === "string"
      ? data
      : typeof data === "object" &&
          data !== null &&
          "message" in data &&
          typeof data.message === "string"
        ? data.message
        : null;

  const rawMessage =
    dataMessage ??
    (error instanceof Error ? error.message : String(error ?? "Unknown error"));

  return rawMessage
    .replace(/^Error:\s*/i, "")
    .replace(/^Uncaught ConvexError:\s*/i, "")
    .replace(/^ConvexError:\s*/i, "")
    .trim();
}

function mutationErrorToCopy(error: unknown): ShareSaveError {
  const message = getMutationErrorMessage(error);

  if (/already exists|duplicate/i.test(message)) {
    return {
      title: "Already saved",
      message: "This link is already in your SaveIt library.",
      retryable: false,
    };
  }

  if (/unauthorized|not authenticated|not logged in/i.test(message)) {
    return {
      title: "Sign in again",
      message:
        "Your session was not ready. Sign in again, then retry the save.",
      retryable: true,
    };
  }

  if (/limit|maximum/i.test(message)) {
    return {
      title: "Limit reached",
      message,
      retryable: false,
    };
  }

  if (/invalid url|only http|https urls|url host/i.test(message)) {
    return {
      title: "Unsupported link",
      message:
        "SaveIt can only save public HTTP or HTTPS links from the share sheet.",
      retryable: false,
    };
  }

  return {
    title: "Could not save",
    message: "Something went wrong while saving this link. Please try again.",
    retryable: true,
  };
}

function getShareIntentSignature(
  shareIntent: Parameters<typeof getShareIntentPayload>[0],
) {
  const fileSignature =
    shareIntent.files?.map((file) => file.mimeType ?? "").join("|") ?? "";

  return [
    shareIntent.webUrl ?? "",
    shareIntent.text ?? "",
    shareIntent.type ?? "",
    shareIntent.meta?.title ?? "",
    fileSignature,
  ].join("::");
}

function payloadFromUrl(url: string, title: string | null = null): ShareIntentPayload {
  return {
    url,
    title,
    metadata: {
      source: "ios-share-extension",
      shareType: "weburl",
      ...(title ? { title } : {}),
    },
  };
}

export function ShareSaveController({
  readyToPresent = true,
  useNativeModal = true,
}: {
  readyToPresent?: boolean;
  useNativeModal?: boolean;
}) {
  const linkingUrl = useLinkingURL();
  const pendingShare = usePendingShare();
  const shareRawUrl =
    pendingShare?.rawUrl ?? (isShareDataUrl(linkingUrl) ? linkingUrl : null);
  const linkedShareUrl =
    pendingShare?.httpUrl ?? getSharedHttpUrlFromLink(linkingUrl);
  const {
    isReady,
    hasShareIntent,
    shareIntent,
    resetShareIntent,
    error: shareIntentError,
  } = useShareIntentContext();
  const { user, isLoading: isAuthLoading, isAuthenticated } = useAuth();
  const createBookmark = useMutation(api.bookmarks.mutations.create);

  const [payload, setPayload] = useState<ShareIntentPayload | null>(null);
  const [payloadError, setPayloadError] =
    useState<ShareIntentPayloadError | null>(null);
  const [hasStartedCreate, setHasStartedCreate] = useState(false);
  const [saveError, setSaveError] = useState<ShareSaveError | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [signInStep, setSignInStep] = useState<SignInStep>("email");
  const [ignoreStaleShareLink, setIgnoreStaleShareLink] = useState(false);
  const [didSave, setDidSave] = useState(false);
  const saveTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastProcessedShareIntentRef = useRef<string | null>(null);
  const lastLinkedUrlRef = useRef<string | null>(null);
  const recoveredUrlRef = useRef<string | null>(null);
  const activeSaveAttemptRef = useRef(0);
  const isMountedRef = useRef(true);
  const resetShareIntentRef = useRef(resetShareIntent);
  const shareIntentRef = useRef(shareIntent);
  resetShareIntentRef.current = resetShareIntent;
  shareIntentRef.current = shareIntent;

  const shareIntentSignature = getShareIntentSignature(shareIntent);

  useEffect(() => {
    return () => {
      isMountedRef.current = false;
      activeSaveAttemptRef.current += 1;
    };
  }, []);

  const leaveShareFlow = useCallback(() => {
    activeSaveAttemptRef.current += 1;
    lastProcessedShareIntentRef.current = null;
    lastLinkedUrlRef.current = null;
    recoveredUrlRef.current = null;
    clearPendingShare();
    setIgnoreStaleShareLink(true);
    setPayload(null);
    setPayloadError(null);
    setHasStartedCreate(false);
    setSaveError(null);
    setDidSave(false);
    resetShareIntentRef.current();
  }, []);

  useEffect(() => {
    if (didSave) return;

    if (isReady && hasShareIntent) {
      if (lastProcessedShareIntentRef.current === shareIntentSignature) {
        return;
      }
      lastProcessedShareIntentRef.current = shareIntentSignature;
      setIgnoreStaleShareLink(false);

      const result = getShareIntentPayload(shareIntentRef.current);
      if (result.ok) {
        setPayload(result.payload);
        setPayloadError(null);
        setHasStartedCreate(false);
        setSaveError(null);
        return;
      }
      if (linkedShareUrl) {
        setPayload(payloadFromUrl(linkedShareUrl));
        setPayloadError(null);
        return;
      }
      setPayload(null);
      setPayloadError(result.error);
      hapticWarning();
      return;
    }

    if (ignoreStaleShareLink) return;
    if (!linkedShareUrl) return;
    if (lastLinkedUrlRef.current === linkedShareUrl) return;

    lastLinkedUrlRef.current = linkedShareUrl;
    setPayload((current) =>
      current?.url === linkedShareUrl
        ? current
        : payloadFromUrl(linkedShareUrl, current?.title ?? null),
    );
    setPayloadError(null);
  }, [
    didSave,
    hasShareIntent,
    ignoreStaleShareLink,
    isReady,
    linkedShareUrl,
    shareIntentSignature,
  ]);

  useEffect(() => {
    if (
      !shareRawUrl ||
      hasShareIntent ||
      Boolean(linkedShareUrl) ||
      ignoreStaleShareLink ||
      !ShareIntentModule
    ) {
      return;
    }

    const urlsToTry = shareIntentUrlsToTry(shareRawUrl);
    const recoveryKey = urlsToTry.join("|");
    if (recoveredUrlRef.current === recoveryKey) return;
    recoveredUrlRef.current = recoveryKey;

    void (async () => {
      let recovered = false;
      for (const candidate of urlsToTry) {
        try {
          const json = await ShareIntentModule.getShareIntent(candidate);
          if (typeof json === "string" && json !== "empty" && json !== "error") {
            recovered = true;
            break;
          }
        } catch {
          // Try the next encoding.
        }
      }
      if (!recovered && isMountedRef.current && !linkedShareUrl) {
        setPayloadError({
          code: "empty",
          title: "Could not read this share",
          message:
            "SaveIt opened but did not receive the link. Close this and share the page again.",
        });
      }
    })();
  }, [hasShareIntent, ignoreStaleShareLink, linkedShareUrl, shareRawUrl]);

  const shareSaveState = deriveShareSaveState({
    hasPayload: Boolean(payload),
    hasBlockingError: Boolean(payloadError || shareIntentError || saveError),
    isAuthLoading,
    hasUser: Boolean(user),
    isAuthenticated,
    hasStartedCreate,
  });
  const { needsAuth, isWaitingForAuth, isSaveAttemptInFlight, canStartCreate } =
    shareSaveState;

  useEffect(() => {
    if (!didSave) return;

    const timer = setTimeout(() => {
      leaveShareFlow();
    }, SAVE_SUCCESS_VISIBLE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [didSave, leaveShareFlow]);

  useEffect(() => {
    if (!isSaveAttemptInFlight) {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
      return;
    }

    saveTimeoutRef.current = setTimeout(() => {
      activeSaveAttemptRef.current += 1;
      hapticWarning();
      setSaveError({
        title: "Something went wrong",
        message: "Something went wrong. Try again.",
        retryable: true,
      });
    }, SAVE_TIMEOUT_MS);

    return () => {
      if (saveTimeoutRef.current) {
        clearTimeout(saveTimeoutRef.current);
        saveTimeoutRef.current = null;
      }
    };
  }, [isSaveAttemptInFlight]);

  useEffect(() => {
    if (!payload || !canStartCreate || didSave) return;

    const attemptId = activeSaveAttemptRef.current + 1;
    activeSaveAttemptRef.current = attemptId;
    setHasStartedCreate(true);

    void Promise.resolve(
      createBookmark({
        url: payload.url,
        metadata: payload.metadata,
      }),
    )
      .then(() => {
        if (
          !isMountedRef.current ||
          activeSaveAttemptRef.current !== attemptId
        ) {
          return;
        }
        hapticSuccess();
        setDidSave(true);
      })
      .catch((err) => {
        if (
          !isMountedRef.current ||
          activeSaveAttemptRef.current !== attemptId
        ) {
          return;
        }
        const errorCopy = mutationErrorToCopy(err);
        if (errorCopy.title === "Already saved") {
          hapticSuccess();
          setDidSave(true);
          return;
        }
        hapticWarning();
        setSaveError(errorCopy);
      });
  }, [canStartCreate, createBookmark, didSave, payload]);

  const retrySave = () => {
    activeSaveAttemptRef.current += 1;
    lastProcessedShareIntentRef.current = null;
    lastLinkedUrlRef.current = null;
    setSaveError(null);
    setHasStartedCreate(false);
  };

  const activeError =
    didSave
      ? null
      : (payloadError ??
        (shareIntentError
          ? {
              code: "empty" as const,
              title: "Share error",
              message:
                "SaveIt could not read this share. Close this dialog and try sharing the link again.",
            }
          : null) ??
        saveError);

  const headerStatus = activeError
    ? "error"
    : didSave
      ? "success"
      : needsAuth
        ? "auth"
        : "loading";
  const title = activeError
    ? activeError.title
    : didSave
      ? "Saved"
      : needsAuth
        ? "Sign in to save"
        : isWaitingForAuth
          ? "Preparing SaveIt"
          : "Saving to SaveIt";
  const message = activeError
    ? activeError.message
    : didSave
      ? "This link is now in your SaveIt library."
      : needsAuth
        ? "Use your SaveIt account and this share will continue automatically."
        : isWaitingForAuth
          ? "Securing your session before saving this link."
          : "Adding the shared link to your library.";

  const isVisible =
    readyToPresent &&
    (hasShareIntent ||
      Boolean(payload) ||
      Boolean(payloadError) ||
      Boolean(shareIntentError) ||
      Boolean(saveError) ||
      didSave ||
      Boolean(pendingShare) ||
      (!ignoreStaleShareLink && isShareDataUrl(shareRawUrl)));

  const dialog = (
    <ShareSaveDialog
      title={title}
      message={message}
      headerStatus={headerStatus}
      payload={payload}
      activeError={activeError}
      needsAuth={needsAuth}
      email={email}
      otp={otp}
      signInStep={signInStep}
      onEmailChange={setEmail}
      onOtpChange={setOtp}
      onSignInStepChange={setSignInStep}
      saveError={saveError}
      onClose={leaveShareFlow}
      onRetry={retrySave}
    />
  );

  if (!useNativeModal) {
    return isVisible ? dialog : null;
  }

  return (
    <Modal
      visible={isVisible}
      transparent
      animationType="none"
      onRequestClose={leaveShareFlow}
    >
      {dialog}
    </Modal>
  );
}
