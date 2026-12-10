import { AUTH_LIMITS } from "@/lib/auth-limits";
import type { Doc } from "@/lib/mdx/docs-manager";
import type { Post } from "@/lib/mdx/posts-manager";

import { PUBLIC_PRICING, SITE_URL } from "./structured-data";

type Page = { path: string; title: string; note: string };

const MAIN_PAGES: Page[] = [
  {
    path: "/",
    title: "Home",
    note: "What SaveIt.now is: save any link in one tap, an AI agent reads it, files it and finds it back when you ask.",
  },
  {
    path: "/pricing",
    title: "Pricing",
    note: "Free plan and Pro plan.",
  },
  {
    path: "/extensions",
    title: "Browser extensions",
    note: "Chrome and Firefox extensions to save any page, video, thread or PDF in one click.",
  },
  {
    path: "/ios",
    title: "iOS app",
    note: "Save from any app with the iOS share sheet.",
  },
  {
    path: "/docs",
    title: "Documentation",
    note: "Ways of saving links, import, privacy, REST API, SDK and CLI.",
  },
  {
    path: "/posts",
    title: "Blog",
    note: "Guides, comparisons and migration tutorials.",
  },
  {
    path: "/changelog",
    title: "Changelog",
    note: "Product updates and new features.",
  },
];

const FREE_TOOLS: Page[] = [
  {
    path: "/tools",
    title: "Free tools",
    note: "Free web tools to extract content, metadata, favicons, Open Graph images and YouTube metadata from any URL.",
  },
  {
    path: "/tools/extract-content",
    title: "Content extractor",
    note: "Extract the readable content of any web page.",
  },
  {
    path: "/tools/extract-metadata",
    title: "Metadata extractor",
    note: "Read the SEO and social metadata tags of any URL.",
  },
  {
    path: "/tools/extract-favicons",
    title: "Favicon extractor",
    note: "Find every favicon and app icon a website declares.",
  },
  {
    path: "/tools/og-images",
    title: "Open Graph image extractor",
    note: "Get the Open Graph and Twitter images of any URL.",
  },
  {
    path: "/tools/youtube-metadata",
    title: "YouTube metadata extractor",
    note: "Get the title, description and thumbnails of a YouTube video.",
  },
];

const OPTIONAL_PAGES: Page[] = [
  { path: "/about", title: "About", note: "About SaveIt.now." },
  { path: "/help", title: "Help", note: "Help and support options." },
  { path: "/contact", title: "Contact", note: "Reach the SaveIt.now team." },
  { path: "/privacy", title: "Privacy Policy", note: "How data is handled." },
  { path: "/terms", title: "Terms of Service", note: "Terms of use." },
  {
    path: "/sitemap.xml",
    title: "Sitemap",
    note: "Every public URL of saveit.now.",
  },
];

function listItem(title: string, path: string, note?: string) {
  const cleanNote = note?.replace(/\s+/g, " ").trim();
  const url = `${SITE_URL}${path === "/" ? "" : path}`;
  return cleanNote ? `- [${title}](${url}): ${cleanNote}` : `- [${title}](${url})`;
}

function pageItems(pages: Page[]) {
  return pages.map((page) => listItem(page.title, page.path, page.note));
}

function postItem(post: Post) {
  return listItem(
    post.frontmatter.title,
    `/posts/${post.slug}`,
    post.frontmatter.description,
  );
}

function isComparisonPost(post: Post) {
  return /(^|-)vs(-|$)|alternative|migrating/.test(post.slug);
}

export function createLlmsTxt({ posts, docs }: { posts: Post[]; docs: Doc[] }) {
  const comparisons = posts.filter(isComparisonPost);
  const articles = posts.filter((post) => !isComparisonPost(post));
  const proBookmarks = AUTH_LIMITS.pro.bookmarks.toLocaleString("en-US");

  const lines = [
    "# SaveIt.now",
    "",
    "> SaveIt.now is an AI bookmark manager for developers, creators and anyone who saves a lot of links. Save any link in one tap from the web app, the Chrome and Firefox extensions or the iOS app: an AI agent reads the page, files it and finds it back when you ask in plain language. No folders, no manual tags. It also offers a REST API, an SDK, a CLI and an integration for AI assistants.",
    "",
    "## Main pages",
    ...pageItems(MAIN_PAGES),
    "",
    "## Pricing",
    `- Free: $0, ${AUTH_LIMITS.free.bookmarks} bookmarks, no credit card required.`,
    `- Pro: $${PUBLIC_PRICING.proYearlyUsd}/year ($${PUBLIC_PRICING.proYearlyUsd / 12}/month billed annually) or $${PUBLIC_PRICING.proMonthlyUsd}/month billed monthly. Up to ${proBookmarks} bookmarks, API access, CSV export, priority support.`,
    "",
  ];

  if (docs.length > 0) {
    lines.push(
      "## Docs",
      ...docs.map((doc) =>
        listItem(
          doc.frontmatter.title,
          doc.slug === "index" ? "/docs" : `/docs/${doc.slug}`,
          doc.frontmatter.description,
        ),
      ),
      "",
    );
  }

  if (comparisons.length > 0) {
    lines.push("## Comparisons and migrations", ...comparisons.map(postItem), "");
  }

  if (articles.length > 0) {
    lines.push("## Blog", ...articles.map(postItem), "");
  }

  lines.push(
    "## Free tools",
    ...pageItems(FREE_TOOLS),
    "",
    "## Optional",
    ...pageItems(OPTIONAL_PAGES),
    "",
  );

  return lines.join("\n");
}
