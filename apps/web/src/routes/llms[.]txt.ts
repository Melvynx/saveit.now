import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/llms.txt")({
  server: {
    handlers: {
      GET: async () => {
        const [{ getAllPosts }, { getAllDocs }, { createLlmsTxt }] =
          await Promise.all([
            import("@/lib/mdx/posts-manager"),
            import("@/lib/mdx/docs-manager"),
            import("@/lib/seo/llms-txt"),
          ]);
        const [posts, docs] = await Promise.all([getAllPosts(), getAllDocs()]);

        return new Response(createLlmsTxt({ posts, docs }), {
          headers: {
            "content-type": "text/plain; charset=utf-8",
            "cache-control": "public, max-age=300, s-maxage=3600",
          },
        });
      },
    },
  },
});
