import { createFileRoute } from "@tanstack/react-router";
import { Badge } from "@workspace/ui/components/badge";
import { Button } from "@workspace/ui/components/button";
import { Typography } from "@workspace/ui/components/typography";
import { ArrowLeft, Calendar, Clock, User } from "lucide-react";
import { marked, Renderer, type Tokens } from "marked";

import {
  LANDING_HEAD_LINKS,
  LandingStyle,
} from "@/features/marketing/landing/theme";
import { LandingHeader } from "@/features/marketing/landing/header";
import { Footer } from "@/features/page/footer";
import { getPostBySlug } from "@/lib/mdx/posts-manager";

class PostRenderer extends Renderer {
  override table(token: Tokens.Table) {
    return `<div class="max-w-full overflow-x-auto [&_code]:whitespace-nowrap" role="region" aria-label="Scrollable table" tabindex="0">${super.table(token)}</div>`;
  }
}

async function getPostData(data: { slug: string }) {
  const post = await getPostBySlug(data.slug);
  return { post, html: post ? marked.parse(post.content, { renderer: new PostRenderer() }) : "" };
}

export const Route = createFileRoute("/posts/$slug")({
  loader: ({ params }) => getPostData(params),
  head: ({ loaderData, params }) => {
    const post = loaderData?.post;
    if (!post) {
      return { links: LANDING_HEAD_LINKS };
    }

    const canonicalUrl = `https://saveit.now/posts/${params.slug}`;
    const bannerUrl = post.frontmatter.banner.startsWith("http")
      ? post.frontmatter.banner
      : `https://saveit.now${post.frontmatter.banner}`;

    return {
      meta: [
        { title: `${post.frontmatter.title} | SaveIt.now` },
        { name: "description", content: post.frontmatter.description },
        {
          name: "keywords",
          content: post.frontmatter.tags?.join(", ") ?? "AI bookmark manager",
        },
        { name: "robots", content: "index, follow, max-image-preview:large" },
        { property: "og:type", content: "article" },
        { property: "og:title", content: post.frontmatter.title },
        {
          property: "og:description",
          content: post.frontmatter.description,
        },
        { property: "og:url", content: canonicalUrl },
        { property: "og:image", content: bannerUrl },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:title", content: post.frontmatter.title },
        {
          name: "twitter:description",
          content: post.frontmatter.description,
        },
        { name: "twitter:image", content: bannerUrl },
      ],
      links: [
        ...LANDING_HEAD_LINKS,
        { rel: "canonical", href: canonicalUrl },
      ],
    };
  },
  component: BlogPostPage,
});

function BlogPostPage() {
  const { post, html } = Route.useLoaderData();

  if (!post) {
    return (
      <div className="landing-page landing-dusk min-w-0 dark bg-[#120a10] text-[#f7ede8]">
        <LandingStyle />
        <LandingHeader />
        <div className="mx-auto max-w-6xl px-6 pt-24 pb-24 sm:pt-28">
          <Typography variant="h1">Post Not Found</Typography>
        </div>
        <Footer />
      </div>
    );
  }

  const canonicalUrl = `https://saveit.now/posts/${post.slug}`;
  const bannerUrl = post.frontmatter.banner.startsWith("http")
    ? post.frontmatter.banner
    : `https://saveit.now${post.frontmatter.banner}`;
  const structuredData = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "BlogPosting",
        headline: post.frontmatter.title,
        description: post.frontmatter.description,
        image: bannerUrl,
        datePublished: new Date(post.frontmatter.date).toISOString(),
        dateModified: new Date(post.frontmatter.date).toISOString(),
        inLanguage: "en",
        mainEntityOfPage: canonicalUrl,
        author: {
          "@type": "Person",
          name: post.frontmatter.author,
        },
        publisher: {
          "@type": "Organization",
          name: "SaveIt.now",
          url: "https://saveit.now",
        },
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          {
            "@type": "ListItem",
            position: 1,
            name: "SaveIt Blog",
            item: "https://saveit.now/posts",
          },
          {
            "@type": "ListItem",
            position: 2,
            name: post.frontmatter.title,
            item: canonicalUrl,
          },
        ],
      },
    ],
  };

  return (
    <div className="landing-page landing-dusk min-w-0 dark bg-[#120a10] text-[#f7ede8]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(structuredData).replaceAll("<", "\\u003c"),
        }}
      />
      <LandingStyle />
      <LandingHeader />
      <div className="mx-auto max-w-6xl px-6 pt-24 pb-24 sm:pt-28">
        <div className="flex flex-col gap-8">
          <div>
            <Button
              variant="ghost"
              asChild
              className="gap-2 text-[#a89099] hover:text-[#f7ede8]"
            >
              <a href="/posts">
                <ArrowLeft className="size-4" />
                Back to Blog
              </a>
            </Button>
          </div>

          <article className="max-w-4xl mx-auto w-full">
            <header className="space-y-6 pb-8 border-b border-white/[0.08]">
              <div className="flex items-center gap-2 flex-wrap">
                <Badge variant="secondary">{post.frontmatter.category}</Badge>
                {post.frontmatter.featured && (
                  <Badge className="border-[#ff8f70]/20 bg-[#ff8f70]/10 text-[#ff8f70]">
                    Featured
                  </Badge>
                )}
              </div>

              <h1 className="landing-display text-balance text-4xl tracking-tight text-[#f7ede8] md:text-5xl">
                {post.frontmatter.title}
              </h1>

              <Typography variant="lead" className="text-[#a89099]">
                {post.frontmatter.description}
              </Typography>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#a89099]">
                <div className="flex items-center gap-2">
                  <User className="size-4" />
                  {post.frontmatter.author}
                </div>
                <div className="flex items-center gap-2">
                  <Calendar className="size-4" />
                  {new Date(post.frontmatter.date).toLocaleDateString("en-US", {
                    year: "numeric",
                    month: "long",
                    day: "numeric",
                  })}
                </div>
                <div className="flex items-center gap-2">
                  <Clock className="size-4" />
                  {post.readingTime.text}
                </div>
              </div>

              {post.frontmatter.tags && post.frontmatter.tags.length > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {post.frontmatter.tags.map((tag) => (
                    <Badge
                      key={tag}
                      variant="outline"
                      className="border-white/[0.08] text-xs text-[#e8cfc4]"
                    >
                      {tag}
                    </Badge>
                  ))}
                </div>
              )}
            </header>

            <div
              className="prose prose-lg dark:prose-invert max-w-none py-8"
              dangerouslySetInnerHTML={{ __html: html }}
            />
          </article>
        </div>
      </div>
      <Footer />
    </div>
  );
}
