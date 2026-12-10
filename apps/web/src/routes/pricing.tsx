import { createFileRoute } from "@tanstack/react-router";

import { LandingPricing } from "@/features/marketing/landing-pricing";
import { Footer } from "@/features/page/footer";
import { Header } from "@/features/page/header";
import { AUTH_LIMITS } from "@/lib/auth-limits";
import { PUBLIC_PRICING, SITE_JSON_LD_META } from "@/lib/seo/structured-data";

const PRICING_DESCRIPTION = `Start free with ${AUTH_LIMITS.free.bookmarks} bookmarks. SaveIt.now Pro is $${PUBLIC_PRICING.proYearlyUsd}/year or $${PUBLIC_PRICING.proMonthlyUsd}/month for up to ${AUTH_LIMITS.pro.bookmarks.toLocaleString("en-US")} bookmarks, API access and CSV export.`;

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing | SaveIt.now" },
      { name: "description", content: PRICING_DESCRIPTION },
      SITE_JSON_LD_META,
    ],
    links: [{ rel: "canonical", href: "https://saveit.now/pricing" }],
  }),
  component: PricingPage,
});

function PricingPage() {
  return (
    <div>
      <Header />
      <LandingPricing />
      <Footer />
    </div>
  );
}
