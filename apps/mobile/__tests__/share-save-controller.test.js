/* global beforeEach, describe, expect, jest, require, test */
/* eslint-disable @typescript-eslint/no-require-imports */

let mockAuth;
let mockCreateBookmark;
let mockDialogProps;
let mockShareContext;
let mockShareIntentModule;
let mockLinkingUrl;

jest.mock(
  "@convex/_generated/api",
  () => ({ api: { bookmarks: { mutations: { create: "create" } } } }),
  { virtual: true },
);
jest.mock("convex/react", () => ({
  useMutation: () => mockCreateBookmark,
}));
jest.mock("expo-linking", () => ({
  useLinkingURL: () => mockLinkingUrl,
}));
jest.mock("expo-share-intent", () => ({
  useShareIntentContext: () => mockShareContext,
  ShareIntentModule: {
    getShareIntent: (...args) => mockShareIntentModule.getShareIntent(...args),
  },
}));
jest.mock("../src/contexts/AuthContext", () => ({
  useAuth: () => mockAuth,
}));
jest.mock("../src/lib/haptics", () => ({
  hapticSuccess: jest.fn(),
  hapticWarning: jest.fn(),
}));
jest.mock("../src/components/share/share-save-dialog", () => ({
  ShareSaveDialog: (props) => {
    mockDialogProps = props;
    return null;
  },
}));

const React = require("react");
const { captureIncomingSharePath, resetPendingShareForTests } = require("../src/lib/pending-share");
const TestRenderer = require("react-test-renderer");
const { ShareSaveController } =
  require("../src/components/share/share-save-controller");
const { act } = TestRenderer;

function renderController() {
  let renderer;
  act(() => {
    renderer = TestRenderer.create(
      React.createElement(ShareSaveController, { useNativeModal: false }),
    );
  });
  return renderer;
}

describe("ShareSaveController save lifecycle", () => {
  afterEach(() => {
    jest.useRealTimers();
    resetPendingShareForTests();
  });

  beforeEach(() => {
    resetPendingShareForTests();
    mockDialogProps = null;
    mockLinkingUrl = "saveit://dataUrl=saveitShareKey#weburl";
    mockCreateBookmark = jest.fn(() => Promise.resolve());
    mockShareIntentModule = {
      getShareIntent: jest.fn().mockResolvedValue(undefined),
    };
    mockShareContext = {
      isReady: true,
      hasShareIntent: true,
      shareIntent: {
        webUrl: "https://x.com/saveit/status/123",
        text: "",
        type: "weburl",
        meta: { title: "A shared post" },
      },
      resetShareIntent: jest.fn(),
      error: null,
    };
    mockAuth = {
      user: { id: "user_1", email: "verify@playwright.dev", onboarding: true },
      isLoading: false,
      isAuthenticated: true,
    };
  });

  test("saves without a presented=1 route flag", () => {
    mockCreateBookmark.mockResolvedValue(undefined);
    const renderer = renderController();

    expect(mockCreateBookmark).toHaveBeenCalledTimes(1);
    expect(mockCreateBookmark).toHaveBeenCalledWith({
      url: "https://x.com/saveit/status/123",
      metadata: expect.objectContaining({
        source: "ios-share-extension",
      }),
    });
    act(() => {
      renderer.unmount();
    });
  });

  test("saves a URL stuffed in the deep link even when App Group is empty", () => {
    mockLinkingUrl =
      "saveit://dataUrl=saveitShareKey?u=https%3A%2F%2Fexample.com%2Fshared#weburl";
    mockShareContext.hasShareIntent = false;
    mockShareContext.shareIntent = {
      webUrl: null,
      text: null,
      type: null,
      meta: {},
    };
    const renderer = renderController();

    expect(mockCreateBookmark).toHaveBeenCalledTimes(1);
    expect(mockCreateBookmark).toHaveBeenCalledWith({
      url: "https://example.com/shared",
      metadata: expect.objectContaining({
        source: "ios-share-extension",
      }),
    });
    act(() => {
      renderer.unmount();
    });
  });

  test("saves from the pending share even after Expo Router dropped dataUrl=", () => {
    mockLinkingUrl = "saveit://(tabs)";
    mockShareContext.hasShareIntent = false;
    mockShareContext.shareIntent = {
      webUrl: null,
      text: null,
      type: null,
      meta: {},
    };
    captureIncomingSharePath(
      "saveit://dataUrl=saveitShareKey?u=https%3A%2F%2Fexample.com%2Ffrom-router#weburl",
    );
    const renderer = renderController();

    expect(mockCreateBookmark).toHaveBeenCalledTimes(1);
    expect(mockCreateBookmark).toHaveBeenCalledWith({
      url: "https://example.com/from-router",
      metadata: expect.objectContaining({
        source: "ios-share-extension",
      }),
    });
    act(() => {
      renderer.unmount();
    });
  });

  test("does not call create in a loop across extra renders", () => {
    const renderer = renderController();

    act(() => {
      renderer.update(
        React.createElement(ShareSaveController, { useNativeModal: false }),
      );
    });
    act(() => {
      renderer.update(
        React.createElement(ShareSaveController, { useNativeModal: false }),
      );
    });

    expect(mockCreateBookmark).toHaveBeenCalledTimes(1);
    act(() => {
      renderer.unmount();
    });
  });

  test("shows an error when a leftover dataUrl has no App Group payload", async () => {
    mockLinkingUrl = "saveit://dataUrl=saveitShareKey";
    mockShareContext.hasShareIntent = false;
    mockShareContext.shareIntent = {
      webUrl: null,
      text: null,
      type: null,
      meta: {},
    };
    mockShareIntentModule.getShareIntent.mockResolvedValue("empty");
    const renderer = renderController();

    await act(async () => {
      await Promise.resolve();
      await Promise.resolve();
    });

    expect(mockCreateBookmark).not.toHaveBeenCalled();
    expect(mockDialogProps?.title).toBe("Could not read this share");
    act(() => {
      renderer.unmount();
    });
  });

  test("recovers a stripped hash by asking the native module for each encoding", async () => {
    mockLinkingUrl = "saveit://dataUrl=saveitShareKey";
    mockShareContext.hasShareIntent = false;
    mockShareContext.shareIntent = {
      webUrl: null,
      text: null,
      type: null,
      meta: {},
    };
    const renderer = await renderController();

    expect(mockShareIntentModule.getShareIntent).toHaveBeenCalledWith(
      "saveit://dataUrl=saveitShareKey#weburl",
    );
    expect(mockCreateBookmark).not.toHaveBeenCalled();
    act(() => {
      renderer.unmount();
    });
  });

  test("surfaces an authenticated mutation rejection without closing", async () => {
    mockCreateBookmark.mockRejectedValue(new Error("UNAUTHORIZED"));
    const renderer = await renderController();

    await act(async () => {
      await Promise.resolve();
    });

    expect(mockDialogProps.title).toBe("Sign in again");
    expect(mockShareContext.resetShareIntent).not.toHaveBeenCalled();
    act(() => {
      renderer.unmount();
    });
  });

  test("stops waiting and offers retry after the save timeout", () => {
    jest.useFakeTimers();
    mockCreateBookmark.mockReturnValue(new Promise(() => {}));
    const renderer = renderController();

    act(() => {
      jest.advanceTimersByTime(30000);
    });
    expect(mockDialogProps.title).toBe("Something went wrong");
    expect(mockDialogProps.saveError.retryable).toBe(true);
    act(() => {
      renderer.unmount();
    });
  });
});
