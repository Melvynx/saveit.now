import { embed, generateText } from "ai";
import { afterEach, expect, it, vi } from "vitest";
import { gatewayGoogle, textModel } from "./ai_gateway";
import {
  EMBEDDING_MODEL,
  EMBEDDING_PROVIDER_OPTIONS,
} from "../processing/embedding_format";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("fails before sending data without a gateway token", () => {
  vi.stubEnv("SAVEIT_AI_GATEWAY_TOKEN", undefined);
  expect(textModel).toThrow("SAVEIT_AI_GATEWAY_TOKEN");
  expect(gatewayGoogle).toThrow("SAVEIT_AI_GATEWAY_TOKEN");
});

it("keeps generation and embeddings on the authenticated gateway even on failure", async () => {
  vi.stubEnv("SAVEIT_AI_GATEWAY_TOKEN", "test-gateway");
  vi.stubEnv("OPENAI_API_KEY", "test-openai");
  vi.stubEnv("GOOGLE_GENERATIVE_AI_API_KEY", "test-google");
  const request = vi.fn(
    async (_url: RequestInfo | URL, _init?: RequestInit) =>
      new Response("Unauthorized", { status: 401 }),
  );
  vi.stubGlobal("fetch", request);
  for (const model of [textModel(), gatewayGoogle()("gemini-3.8-flash")]) {
    await expect(
      generateText({ model, prompt: "test", maxRetries: 0 }),
    ).rejects.toThrow();
  }
  await expect(
    embed({
      model: gatewayGoogle().embeddingModel(EMBEDDING_MODEL),
      value: "test",
      providerOptions: EMBEDDING_PROVIDER_OPTIONS,
      maxRetries: 0,
    }),
  ).rejects.toThrow();
  expect(request).toHaveBeenCalledTimes(3);
  for (const [url, init] of request.mock.calls) {
    const target = new URL(String(url));
    expect(target.origin).toBe("https://gateway.ai.cloudflare.com");
    expect(target.pathname).toMatch(
      /^\/v1\/[a-f0-9]+\/saveit\/(openai|google-ai-studio)\//,
    );
    expect(target.search).toBe("");
    expect(init?.redirect).toBe("error");
    const headers = new Headers(init?.headers);
    expect(headers.get("cf-aig-authorization")).toBe("Bearer test-gateway");
    expect(headers.get("cf-aig-skip-cache")).toBe("true");
    expect(headers.get("cf-aig-collect-log")).toBe("false");
  }
});
