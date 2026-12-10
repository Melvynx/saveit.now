import type { JSX } from "react";

import { AUTH_LIMITS } from "@/lib/auth-limits";

export const SITE_URL = "https://saveit.now";

export const SITE_DESCRIPTION =
  "One tap to save any link. An AI agent reads it, files it, and finds it back the moment you ask. Zero folders, zero tags, zero organizing.";

/**
 * Public prices, mirrored from the pricing cards and the upgrade page
 * (src/features/upgrade/upgrade-page.tsx). Update both together.
 */
export const PUBLIC_PRICING = {
  proMonthlyUsd: 9,
  proYearlyUsd: 60,
} as const;

const ORGANIZATION_ID = `${SITE_URL}/#organization`;

function billingPeriod(price: number, unitCode: "MON" | "ANN") {
  return {
    "@type": "UnitPriceSpecification",
    price: String(price),
    priceCurrency: "USD",
    unitCode,
    referenceQuantity: { "@type": "QuantitativeValue", value: 1, unitCode },
  };
}

/** schema.org graph for the home and pricing pages. */
export const SITE_JSON_LD = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": ORGANIZATION_ID,
      name: "SaveIt.now",
      url: SITE_URL,
      logo: `${SITE_URL}/icon.png`,
      description: SITE_DESCRIPTION,
      sameAs: ["https://twitter.com/saveitnow"],
      parentOrganization: {
        "@type": "Organization",
        name: "Codelynx, LLC",
        url: "https://codelynx.dev",
      },
    },
    {
      "@type": "WebSite",
      "@id": `${SITE_URL}/#website`,
      name: "SaveIt.now",
      url: SITE_URL,
      description: SITE_DESCRIPTION,
      inLanguage: "en",
      publisher: { "@id": ORGANIZATION_ID },
    },
    {
      "@type": "SoftwareApplication",
      name: "SaveIt.now",
      url: SITE_URL,
      description:
        "AI bookmark manager: save any link from the web app, the Chrome and Firefox extensions or the iOS app, and an AI agent reads it, files it and finds it back when you ask.",
      applicationCategory: "ProductivityApplication",
      operatingSystem: "Web, iOS",
      publisher: { "@id": ORGANIZATION_ID },
      offers: [
        {
          "@type": "Offer",
          name: "Free",
          price: "0",
          priceCurrency: "USD",
          description: `${AUTH_LIMITS.free.bookmarks} bookmarks, no credit card required.`,
          url: `${SITE_URL}/pricing`,
        },
        {
          "@type": "Offer",
          name: "Pro (yearly)",
          price: String(PUBLIC_PRICING.proYearlyUsd),
          priceCurrency: "USD",
          description: `Up to ${AUTH_LIMITS.pro.bookmarks.toLocaleString("en-US")} bookmarks, API access, CSV export, priority support. $${PUBLIC_PRICING.proYearlyUsd}/year ($${PUBLIC_PRICING.proYearlyUsd / 12}/month).`,
          url: `${SITE_URL}/pricing`,
          priceSpecification: billingPeriod(PUBLIC_PRICING.proYearlyUsd, "ANN"),
        },
        {
          "@type": "Offer",
          name: "Pro (monthly)",
          price: String(PUBLIC_PRICING.proMonthlyUsd),
          priceCurrency: "USD",
          description: `Up to ${AUTH_LIMITS.pro.bookmarks.toLocaleString("en-US")} bookmarks, API access, CSV export, priority support, billed monthly.`,
          url: `${SITE_URL}/pricing`,
          priceSpecification: billingPeriod(PUBLIC_PRICING.proMonthlyUsd, "MON"),
        },
      ],
    },
  ],
};

/**
 * TanStack head meta entry that renders the graph as a JSON-LD script.
 * TanStack supports the `script:ld+json` key at runtime but types `meta`
 * as plain `<meta>` props, hence the cast.
 */
export const SITE_JSON_LD_META = {
  "script:ld+json": SITE_JSON_LD,
} as unknown as JSX.IntrinsicElements["meta"];
