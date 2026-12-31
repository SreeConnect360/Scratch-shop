import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";

import appCss from "../styles.css?url";
import { DEFAULT_THEME, THEME_CHOICE_KEY, ThemeProvider } from "@/hooks/use-theme";
import { PortalProvider } from "@/lib/portal-state";
import { pageAddress } from "@/lib/seo";
import { loadStorefront } from "@/lib/storefront";
import { SUPABASE_URL } from "@/lib/supabase-catalog";
import { NoticePage } from "@/components/shop/NoticePage";
import { BrandLogo } from "@/components/theme/ThemeToggle";
import { PressEffects } from "@/components/motion/PressEffects";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background">
      <Link to="/" aria-label="ReeVibes homepage"><BrandLogo className="h-auto w-32" /></Link>
      <NoticePage
        label="Page not found"
        title="This page doesn't exist"
        links={
          <>
            Looking for something else? <Link to="/orders" className="underline hover:text-accent">Your orders</Link>,{" "}
            <Link to="/search" className="underline hover:text-accent">search</Link> or{" "}
            <Link to="/contact" className="underline hover:text-accent">contact us</Link>.
          </>
        }
      >
        The address may have a typing mistake, or the page has been moved or removed. Please check it, or carry on from here.
      </NoticePage>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: unknown; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <p className="editorial-label text-accent">Something Interrupted</p>
        <h1 className="mt-6 font-serif text-5xl">The frame didn't load.</h1>
        <p className="mt-4 text-sm text-muted-foreground">Please try again in a moment.</p>
        <button
          onClick={() => {
            router.invalidate();
            reset();
          }}
          className="mt-10 border border-foreground/40 px-8 py-3 editorial-label hover:bg-foreground hover:text-background transition-colors"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}

/**
 * Pages hold nothing personal: accounts and bags are read by the browser afterwards. So Netlify keeps a
 * copy near each visitor, hands it out at once, and refreshes it in the background after a minute.
 */
const SHARED_PAGE_HEADERS = {
  "Cache-Control": "public, max-age=0, must-revalidate",
  "Netlify-CDN-Cache-Control": "public, durable, s-maxage=60, stale-while-revalidate=86400",
};

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // Only the server needs it: the browser keeps itself up to date after the first drawing.
  loader: () => (import.meta.env.SSR ? loadStorefront() : null),
  staleTime: Infinity,
  headers: ({ loaderData, matches }) => {
    const isAdmin = matches.some(({ pathname }) => pathname.startsWith("/admin"));
    return loaderData && !isAdmin ? SHARED_PAGE_HEADERS : { "Cache-Control": "no-store" };
  },
  head: ({ matches }) => {
    const page = matches[matches.length - 1];
    const { url, isListed } = pageAddress(page?.pathname ?? "/", (page?.search ?? {}) as Record<string, unknown>);
    return {
    meta: [
      { name: "robots", content: isListed ? "index, follow, max-image-preview:large" : "noindex, follow" },
      { property: "og:url", content: url },
      { property: "og:site_name", content: "ReeVibes" },
      { property: "og:locale", content: "en_IN" },
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { title: "ReeVibes — Indian Fashion, Curated" },
      {
        name: "description",
        content:
          "Shop curated Indian fashion at ReeVibes: new arrivals, best sellers and limited pieces, delivered across India.",
      },
      { name: "author", content: "ReeVibes" },
      { property: "og:title", content: "ReeVibes — Indian Fashion, Curated" },
      {
        property: "og:description",
        content:
          "Shop curated Indian fashion at ReeVibes: new arrivals, best sellers and limited pieces, delivered across India.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: "ReeVibes — Indian Fashion, Curated" },
      {
        name: "twitter:description",
        content:
          "Shop curated Indian fashion at ReeVibes: new arrivals, best sellers and limited pieces, delivered across India.",
      },
      {
        property: "og:image",
        content:
          "https://reevibes.com/share-image.png",
      },
      {
        name: "twitter:image",
        content:
          "https://reevibes.com/share-image.png",
      },
    ],
    links: [
      { rel: "canonical", href: url },
      { rel: "icon", type: "image/png", href: "/favicon.png?v=2" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://images.unsplash.com" },
      { rel: "preconnect", href: SUPABASE_URL, crossOrigin: "anonymous" },
    ],
    };
  },
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ADMIN_ADDRESS_SCRIPT }} />
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('${THEME_CHOICE_KEY}') === 'dark' ? 'dark' : '${DEFAULT_THEME}';
                  document.documentElement.classList.remove('light', 'dark');
                  document.documentElement.classList.add(stored);
                  document.documentElement.setAttribute('data-theme', stored);
                } catch (e) {}
              })();
            `,
          }}
        />
      </head>
      <body suppressHydrationWarning>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

import { useEffect } from "react";
import { ADMIN_ADDRESS_SCRIPT } from "@/lib/admin-script";
import { startRenderKeepAlive } from "@/lib/render-keep-alive";
import { MotionConfig } from "framer-motion";
import { Toaster } from "@/components/ui/sonner";
import { springs } from "@/lib/motion";

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  const storefront = Route.useLoaderData();

  useEffect(() => {
    // Keep Render free backend active every 9-10 minutes to eliminate 50s cold start delay
    startRenderKeepAlive();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <PortalProvider storefront={storefront}>
          {/* Moves nothing for people who asked their device for less motion; fades stay. */}
          <MotionConfig reducedMotion="user" transition={springs.smooth}>
            <Outlet />
          </MotionConfig>
          <PressEffects />
          <Toaster duration={2000} position="top-right" closeButton />
        </PortalProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

