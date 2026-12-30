import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

export default createServerEntry({
  async fetch(request, opts) {
    const response = await handler.fetch(request, opts);
    // A different replica may already serve this chunk during a rollout.
    if (
      response.status !== 404 ||
      (request.method !== "GET" && request.method !== "HEAD") ||
      !new URL(request.url).pathname.startsWith("/assets/")
    ) {
      return response;
    }

    const headers = new Headers(response.headers);
    headers.set("Cache-Control", "no-store");
    headers.set("Cloudflare-CDN-Cache-Control", "no-store");
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  },
});
