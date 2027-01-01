import { convexTest } from "convex-test";
import { getTweet, TwitterApiError } from "react-tweet/api";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { internal } from "../_generated/api";
import schema from "../schema";
import { analyzeScreenshot } from "./screenshot";
import { embedDocument } from "./embeddings";
import { generateSummary } from "./gemini";

vi.mock("react-tweet/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("react-tweet/api")>()),
  getTweet: vi.fn(),
}));
vi.mock("./gemini", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./gemini")>()),
  generateSummary: vi.fn(async () => "summary"),
}));
vi.mock("./screenshot", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./screenshot")>()),
  analyzeScreenshot: vi.fn(async () => ({ isInvalid: true })),
}));
vi.mock("./embeddings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./embeddings")>()),
  embedDocument: vi.fn(async () => [0.1]),
}));

// Root-relative: see subscriptions/paidPeriod.test.ts.
const modules = import.meta.glob("/convex/**/*.*s");

const USER = "user_tweet";
const URL = "https://x.com/someone/status/1870000000000000000";

async function setup() {
  const t = convexTest(schema, modules);
  const bookmarkId = await t.run((ctx) =>
    ctx.db.insert("bookmarks", {
      userId: USER,
      url: URL,
      status: "PROCESSING",
      starred: false,
      read: false,
      createdAt: 0,
      updatedAt: 0,
    } as any),
  );
  const run = () =>
    t.action(internal.processing.steps.processTweet, {
      bookmarkId,
      userId: USER,
    });
  const get = () => t.run((ctx) => ctx.db.get(bookmarkId));
  return { run, get };
}

function rejectWith(status: number, message: string) {
  vi.mocked(getTweet).mockRejectedValueOnce(
    new TwitterApiError({ message, status, data: { error: message } }),
  );
}

describe("processTweet when the syndication API refuses the tweet", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("returns the forbidden signal without AI calls or persisted content", async () => {
    const { run, get } = await setup();
    const before = await get();
    rejectWith(403, "Forbidden");

    await expect(run()).resolves.toBe(false);

    expect(generateSummary).not.toHaveBeenCalled();
    expect(analyzeScreenshot).not.toHaveBeenCalled();
    expect(embedDocument).not.toHaveBeenCalled();
    expect(await get()).toEqual(before);
    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("processTweet"),
      expect.objectContaining({ status: 403 }),
    );
  });

  it.each([
    [429, "Too Many Requests"],
    [500, "Internal Server Error"],
  ])(
    "still throws on status %i so the step is retried",
    async (status, msg) => {
      const { run } = await setup();
      rejectWith(status, msg);
      await expect(run()).rejects.toThrow(msg);
    },
  );

  it("still throws on a generic network error", async () => {
    const { run } = await setup();
    vi.mocked(getTweet).mockRejectedValueOnce(new TypeError("fetch failed"));
    await expect(run()).rejects.toThrow("fetch failed");
  });

  it("still throws when the tweet is not found", async () => {
    const { run } = await setup();
    vi.mocked(getTweet).mockResolvedValueOnce(undefined);
    await expect(run()).rejects.toThrow("Tweet not found");
  });
});

describe("markFetchFailed after a forbidden tweet", () => {
  it("leaves a READY fallback page and keeps the original url", async () => {
    const t = convexTest(schema, modules);
    const bookmarkId = await t.run((ctx) =>
      ctx.db.insert("bookmarks", {
        userId: USER,
        url: URL,
        status: "PROCESSING",
        starred: false,
        read: false,
        createdAt: 0,
        updatedAt: 0,
      } as any),
    );
    await t.mutation(internal.processing.runs.markFetchFailed, { bookmarkId });
    const doc = await t.run((ctx) => ctx.db.get(bookmarkId));
    expect(doc).toMatchObject({
      status: "READY",
      type: "PAGE",
      url: URL,
      title: "x.com/someone/status/1870000000000000000",
      metadata: {
        fetchFailed: true,
        fetchError: "Could not retrieve content from URL",
      },
    });
    expect(doc?.embeddingModel).toBeUndefined();
  });
});
