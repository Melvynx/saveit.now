import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";

// Pin the destination. Neither provider credentials nor prompts may follow redirects.
const gateway =
  "https://gateway.ai.cloudflare.com/v1/3eb3623a08be565da5444463c39199c4/saveit";

function gatewayOptions(path: string) {
  const token = process.env.SAVEIT_AI_GATEWAY_TOKEN;
  if (!token) throw new Error("Missing SAVEIT_AI_GATEWAY_TOKEN");
  return {
    baseURL: gateway + path,
    headers: {
      "cf-aig-authorization": `Bearer ${token}`,
      "cf-aig-skip-cache": "true",
      "cf-aig-collect-log": "false",
    },
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      fetch(input, { ...init, redirect: "error" }),
  };
}

export function gatewayGoogle() {
  return createGoogleGenerativeAI(gatewayOptions("/google-ai-studio/v1beta"));
}

// Chat Completions keeps history in Convex and supports tools and JSON schemas.
export function textModel() {
  return createOpenAI(gatewayOptions("/openai")).chat("gpt-4.1-mini");
}
