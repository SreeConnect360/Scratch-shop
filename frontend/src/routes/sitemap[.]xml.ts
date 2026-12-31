import { createFileRoute } from "@tanstack/react-router";
import type {} from "@tanstack/react-start";
import { writeSitemap } from "@/lib/seo";
import { getCollectionSlug } from "@/lib/slug";
import { loadStorefront } from "@/lib/storefront";

const HEADERS = { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" };

/** Written from the catalogue as it is now, so a new product is found without anyone editing a file. */
export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async () => {
        const shop = await loadStorefront();
        // Without the catalogue an incomplete list would tell search engines that the products are gone.
        if (!shop) return new Response("The catalogue is not available right now.", { status: 503, headers: { "Retry-After": "300" } });
        const collections = shop.buckets.map((bucket) => ({ slug: getCollectionSlug(bucket, shop.buckets), hidden: bucket.hidden }));
        return new Response(writeSitemap(shop.products, collections), { headers: HEADERS });
      },
    },
  },
});
