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
import { ThemeProvider } from "@/hooks/use-theme";
import { PortalProvider } from "@/lib/portal-state";
import { loadStorefront } from "@/lib/storefront";
import { SUPABASE_URL } from "@/lib/supabase-catalog";
import { PressEffects } from "@/components/motion/PressEffects";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <p className="editorial-label text-accent">Error 404</p>
        <h1 className="mt-6 font-serif text-7xl">Lost in transit.</h1>
        <p className="mt-4 text-sm text-muted-foreground">
          The page you're searching for has stepped off the runway.
        </p>
        <Link
          to="/"
          className="mt-10 inline-flex items-center justify-center border border-foreground/40 px-8 py-3 editorial-label hover:bg-foreground hover:text-background transition-colors"
        >
          Return Home
        </Link>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-6">
      <div className="max-w-md text-center">
        <p className="editorial-label text-accent">Something Interrupted</p>
        <h1 className="mt-6 font-serif text-5xl">The frame didn't load.</h1>
        <p className="mt-4 text-sm text-muted-foreground">{error.message}</p>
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
  head: () => ({
    meta: [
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
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/8cd86e9d-e25a-451a-a79f-f4fbd87e82e1/id-preview-283b10d1--15bfd4a3-bd5c-4a0c-8a13-a093490e4357.lovable.app-1779169156629.png",
      },
      {
        name: "twitter:image",
        content:
          "https://pub-bb2e103a32db4e198524a2e9ed8f35b4.r2.dev/8cd86e9d-e25a-451a-a79f-f4fbd87e82e1/id-preview-283b10d1--15bfd4a3-bd5c-4a0c-8a13-a093490e4357.lovable.app-1779169156629.png",
      },
    ],
    links: [
      { rel: "icon", type: "image/png", href: "/favicon.png" },
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://images.unsplash.com" },
      { rel: "preconnect", href: SUPABASE_URL, crossOrigin: "anonymous" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `
              (function() {
                try {
                  var stored = localStorage.getItem('reevibes-theme') || 'dark';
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

