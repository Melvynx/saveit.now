import { embed, generateObject, generateText, streamText } from "ai";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { z } from "zod";
import { optOutOfGeminiLogging, withGeminiFallback } from "./gemini_provider";

const MODEL = "gemini-test-model";
const DIRECT_KEY = "test-direct-key";
const APIYI_KEY = "test-apiyi-key";
const APIYI_BASE = "https://apiyi.test/v1beta";

type Call = { url: string; init: RequestInit | undefined };

function jsonResponse(text: string): Response {
  return new Response(
    JSON.stringify({
      candidates: [
        { content: { role: "model", parts: [{ text }] }, finishReason: "STOP" },
      ],
      usageMetadata: {
        promptTokenCount: 1,
        candidatesTokenCount: 1,
        totalTokenCount: 2,
      },
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

function sseResponse(chunks: string[]): Response {
  const body = chunks
    .map(
      (text, index) =>
        `data: ${JSON.stringify({
          candidates: [
            {
              content: { role: "model", parts: [{ text }] },
              ...(index === chunks.length - 1 ? { finishReason: "STOP" } : {}),
            },
          ],
        })}\n\n`,
    )
    .join("");
  return new Response(body, {
    status: 200,
    headers: { "content-type": "text/event-stream" },
  });
}

function mockTransport(respond: (call: Call) => Response) {
  const calls: Call[] = [];
  const fetchMock = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const call = { url: input.toString(), init };
      calls.push(call);
      return respond(call);
    },
  );
  vi.stubGlobal("fetch", fetchMock);
  return calls;
}

function bodyOf(call: Call): Record<string, unknown> {
  return JSON.parse(call.init?.body as string);
}

function headersOf(call: Call): Headers {
  return new Headers(call.init?.headers);
}

beforeEach(() => {
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", DIRECT_KEY);
  vi.stubEnv("APIYI_API_KEY", "");
  vi.stubEnv("APIYI_BASE_URL", APIYI_BASE);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("direct Gemini (no APIYi)", () => {
  test("generateText sends store:false and keeps method, headers, signal", async () => {
    const calls = mockTransport(() => jsonResponse("hello"));
    const controller = new AbortController();

    const result = await withGeminiFallback((google) =>
      generateText({
        model: google(MODEL),
        prompt: "hi",
        abortSignal: controller.signal,
      }),
    );

    expect(result.text).toBe("hello");
    expect(calls).toHaveLength(1);
    const [call] = calls;
    expect(call!.url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
    );
    expect(call!.init?.method).toBe("POST");
    expect(headersOf(call!).get("x-goog-api-key")).toBe(DIRECT_KEY);
    expect(headersOf(call!).get("content-type")).toBe("application/json");
    expect(call!.init?.signal).toBeDefined();
    const body = bodyOf(call!);
    expect(body.store).toBe(false);
    expect(body.contents).toEqual([{ role: "user", parts: [{ text: "hi" }] }]);
  });

  test("generateObject sends store:false", async () => {
    const calls = mockTransport(() => jsonResponse('{"tag":"news"}'));

    const { object } = await withGeminiFallback((google) =>
      generateObject({
        model: google(MODEL),
        schema: z.object({ tag: z.string() }),
        prompt: "classify",
      }),
    );

    expect(object).toEqual({ tag: "news" });
    const body = bodyOf(calls[0]!);
    expect(body.store).toBe(false);
    expect(body.generationConfig).toMatchObject({
      responseMimeType: "application/json",
    });
  });

  test("streamText sends store:false and keeps SSE query string", async () => {
    const calls = mockTransport(() => sseResponse(["Hel", "lo"]));

    const text = await withGeminiFallback(async (google) => {
      const result = streamText({ model: google(MODEL), prompt: "hi" });
      let out = "";
      for await (const delta of result.textStream) out += delta;
      return out;
    });

    expect(text).toBe("Hello");
    expect(calls[0]!.url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`,
    );
    expect(bodyOf(calls[0]!).store).toBe(false);
  });

  test("embeddings are left unchanged", async () => {
    const calls = mockTransport(
      () =>
        new Response(JSON.stringify({ embedding: { values: [0.1, 0.2] } }), {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    );

    await withGeminiFallback((google) =>
      embed({ model: google.embedding("gemini-embedding-test"), value: "x" }),
    );

    expect(calls[0]!.url).toContain(":embedContent");
    expect(bodyOf(calls[0]!)).not.toHaveProperty("store");
  });
});

describe("APIYi routing", () => {
  beforeEach(() => {
    vi.stubEnv("APIYI_API_KEY", APIYI_KEY);
  });

  test("APIYi primary request is unchanged", async () => {
    const calls = mockTransport(() => jsonResponse("from apiyi"));

    const result = await withGeminiFallback((google) =>
      generateText({ model: google(MODEL), prompt: "hi" }),
    );

    expect(result.text).toBe("from apiyi");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.url).toBe(`${APIYI_BASE}/models/${MODEL}:generateContent`);
    expect(headersOf(calls[0]!).get("x-goog-api-key")).toBe(APIYI_KEY);
    expect(bodyOf(calls[0]!)).not.toHaveProperty("store");
  });

  test("low-level replay to direct Gemini sends store:false", async () => {
    const calls = mockTransport((call) =>
      call.url.startsWith(APIYI_BASE)
        ? new Response("boom", { status: 503, statusText: "Unavailable" })
        : sseResponse(["ok"]),
    );

    const text = await withGeminiFallback(async (google) => {
      const result = streamText({ model: google(MODEL), prompt: "hi" });
      let out = "";
      for await (const delta of result.textStream) out += delta;
      return out;
    });

    expect(text).toBe("ok");
    expect(calls).toHaveLength(2);
    expect(bodyOf(calls[0]!)).not.toHaveProperty("store");
    const replay = calls[1]!;
    expect(replay.url).toBe(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:streamGenerateContent?alt=sse`,
    );
    expect(replay.init?.method).toBe("POST");
    expect(headersOf(replay).get("x-goog-api-key")).toBe(DIRECT_KEY);
    const { store, ...rest } = bodyOf(replay);
    expect(store).toBe(false);
    expect(rest).toEqual(bodyOf(calls[0]!));
  });

  test("SDK-level fallback to direct provider sends store:false", async () => {
    let directCalls = 0;
    const calls = mockTransport((call) => {
      if (call.url.startsWith(APIYI_BASE)) {
        return new Response("boom", { status: 503, statusText: "Unavailable" });
      }
      directCalls += 1;
      // First direct hit is the low-level replay; failing it makes the SDK
      // call throw so withGeminiFallback retries with the direct provider.
      return directCalls === 1
        ? new Response("bad", { status: 400, statusText: "Bad Request" })
        : jsonResponse("direct");
    });

    const result = await withGeminiFallback((google) =>
      generateText({ model: google(MODEL), prompt: "hi", maxRetries: 0 }),
    );

    expect(result.text).toBe("direct");
    expect(calls).toHaveLength(3);
    expect(bodyOf(calls[0]!)).not.toHaveProperty("store");
    for (const call of calls.slice(1)) {
      expect(call.url).toContain("generativelanguage.googleapis.com");
      expect(bodyOf(call).store).toBe(false);
    }
  });
});

describe("optOutOfGeminiLogging", () => {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`;

  test("overwrites explicit store:true", () => {
    const init = {
      method: "POST",
      body: JSON.stringify({ store: true, a: 1 }),
    };
    expect(
      JSON.parse(optOutOfGeminiLogging(url, init)!.body as string),
    ).toEqual({ store: false, a: 1 });
  });

  test("leaves store:false and non-generation requests untouched", () => {
    const falseInit = { body: JSON.stringify({ store: false }) };
    expect(optOutOfGeminiLogging(url, falseInit)).toBe(falseInit);
    const embedInit = { body: JSON.stringify({ a: 1 }) };
    expect(
      optOutOfGeminiLogging(
        url.replace("generateContent", "embedContent"),
        embedInit,
      ),
    ).toBe(embedInit);
  });
});
