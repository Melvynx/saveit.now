/* global describe, expect, test, beforeEach */

import {
  captureIncomingSharePath,
  getPendingShare,
  resetPendingShareForTests,
  rewriteIncomingSharePath,
} from "./pending-share";

describe("pending share capture", () => {
  beforeEach(() => {
    resetPendingShareForTests();
  });

  test("stashes the http URL before Expo Router can drop dataUrl=", () => {
    const rewritten = rewriteIncomingSharePath(
      "saveit://dataUrl=saveitShareKey?u=https%3A%2F%2Fexample.com%2Ffrom-share#weburl",
    );

    expect(rewritten).toBe("/share-handler");
    expect(getPendingShare()).toEqual({
      rawUrl:
        "saveit://dataUrl=saveitShareKey?u=https%3A%2F%2Fexample.com%2Ffrom-share#weburl",
      httpUrl: "https://example.com/from-share",
    });
  });

  test("leaves ordinary routes alone", () => {
    expect(rewriteIncomingSharePath("saveit://(tabs)")).toBe("saveit://(tabs)");
    expect(getPendingShare()).toBe(null);
  });

  test("captures a dataUrl path even when the query is missing", () => {
    expect(
      captureIncomingSharePath("saveit://dataUrl=saveitShareKey#weburl"),
    ).toEqual({
      rawUrl: "saveit://dataUrl=saveitShareKey#weburl",
      httpUrl: null,
    });
  });
});
