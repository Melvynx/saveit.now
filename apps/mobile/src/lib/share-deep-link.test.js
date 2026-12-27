/* global describe, expect, test */

import {
  getShareUnderlayRoute,
  getSharedHttpUrlFromLink,
  isShareDataUrl,
  shareIntentUrlsToTry,
} from "./share-deep-link";

describe("share deep link helpers", () => {
  test("recognizes the extension payload URL and ignores normal routes", () => {
    expect(isShareDataUrl("saveit://dataUrl=saveitShareKey#weburl")).toBe(true);
    expect(isShareDataUrl("saveit://(tabs)")).toBe(false);
    expect(isShareDataUrl(null)).toBe(false);
  });

  test("pulls the shared http URL out of the extension deep link", () => {
    expect(
      getSharedHttpUrlFromLink(
        "saveit://dataUrl=saveitShareKey?u=https%3A%2F%2Fexample.com%2Fpost#weburl",
      ),
    ).toBe("https://example.com/post");
    expect(getSharedHttpUrlFromLink("saveit://dataUrl=saveitShareKey#weburl")).toBe(
      null,
    );
  });

  test("keeps a typed fragment and expands a stripped hash into every encoding", () => {
    expect(
      shareIntentUrlsToTry("saveit://dataUrl=saveitShareKey#weburl"),
    ).toEqual(["saveit://dataUrl=saveitShareKey#weburl"]);

    expect(shareIntentUrlsToTry("saveit://dataUrl=saveitShareKey")).toEqual([
      "saveit://dataUrl=saveitShareKey#weburl",
      "saveit://dataUrl=saveitShareKey#text",
    ]);
  });

  test("maps auth state to the real underlay instead of a share route", () => {
    expect(
      getShareUnderlayRoute({ hasUser: true, onboarding: true }),
    ).toBe("/(tabs)");
    expect(
      getShareUnderlayRoute({ hasUser: true, onboarding: false }),
    ).toBe("/welcome");
    expect(
      getShareUnderlayRoute({ hasUser: false, onboarding: undefined }),
    ).toBe("/");
  });
});
