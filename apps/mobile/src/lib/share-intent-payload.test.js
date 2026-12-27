/* global describe, expect, test */

import { getShareIntentPayload } from "./share-intent-payload";

describe("getShareIntentPayload", () => {
  test("prefers the shared webpage URL over surrounding text", () => {
    const result = getShareIntentPayload({
      webUrl: "https://x.com/saveit/status/123",
      text: "Check this out https://x.com/saveit/status/123",
      type: "weburl",
      meta: { title: "A shared post" },
      files: null,
    });

    expect(result).toMatchObject({
      ok: true,
      payload: {
        url: "https://x.com/saveit/status/123",
        title: "A shared post",
      },
    });
  });

  test("extracts an http URL from tweet-style text when webUrl is missing", () => {
    const result = getShareIntentPayload({
      webUrl: null,
      text: "Hello world https://example.com/article?id=1.",
      type: "text",
      meta: {},
      files: null,
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.payload.url).toBe("https://example.com/article?id=1");
    }
  });

  test("rejects bare text that Hermes would resolve against the bundle URL", () => {
    const result = getShareIntentPayload({
      webUrl: "not-a-link",
      text: "not-a-link",
      type: "weburl",
      meta: {},
      files: null,
    });

    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toMatch(/empty|unsupported-text|invalid-url/);
    }
  });

  test("rejects file-only shares instead of treating a local path as a URL", () => {
    const result = getShareIntentPayload({
      webUrl: null,
      text: null,
      type: "media",
      meta: {},
      files: [{ mimeType: "image/jpeg", path: "file:///tmp/photo.jpg" }],
    });

    expect(result).toMatchObject({
      ok: false,
      error: { code: "unsupported-file" },
    });
  });
});
