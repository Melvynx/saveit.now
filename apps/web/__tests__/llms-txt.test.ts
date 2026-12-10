import { describe, expect, it } from "vitest";

import { getAllDocs } from "@/lib/mdx/docs-manager";
import { getAllPosts } from "@/lib/mdx/posts-manager";
import { createLlmsTxt } from "@/lib/seo/llms-txt";
import { SITE_JSON_LD } from "@/lib/seo/structured-data";

describe("AI crawler documents", () => {
  it("builds llms.txt from the real posts and docs", async () => {
    const [posts, docs] = await Promise.all([getAllPosts(), getAllDocs()]);
    const llms = createLlmsTxt({ posts, docs });

    expect(llms.startsWith("# SaveIt.now\n\n> ")).toBe(true);
    expect(llms).toContain("- [Pricing](https://saveit.now/pricing)");
    expect(llms).toContain("- Pro: $60/year ($5/month billed annually) or $9/month");
    for (const post of posts) {
      expect(llms).toContain(`https://saveit.now/posts/${post.slug})`);
    }
    expect(llms).toContain("https://saveit.now/docs/api-overview)");
    expect(llms).toContain("## Comparisons and migrations\n");
  });

  it("ships a valid Organization, WebSite and SoftwareApplication graph", () => {
    const graph = JSON.parse(JSON.stringify(SITE_JSON_LD))["@graph"] as {
      "@type": string;
      offers?: { name: string; price: string }[];
    }[];

    expect(graph.map((node) => node["@type"])).toEqual([
      "Organization",
      "WebSite",
      "SoftwareApplication",
    ]);
    expect(graph[2]?.offers?.map((offer) => [offer.name, offer.price])).toEqual([
      ["Free", "0"],
      ["Pro (yearly)", "60"],
      ["Pro (monthly)", "9"],
    ]);
  });
});
