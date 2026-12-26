import { QueryClient } from "@tanstack/react-query";
import { createRouter } from "@tanstack/react-router";
import { cleanUrlRewrite } from "./lib/clean-urls";
import { routeTree } from "./routeTree.gen";

export const getRouter = () => {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 1000 * 60 * 5, // 5 minutes cache stale time
        gcTime: 1000 * 60 * 30, // 30 minutes garbage collection time
        refetchOnWindowFocus: false,
        retry: 1,
      },
    },
  });

  const router = createRouter({
    routeTree,
    rewrite: cleanUrlRewrite,
    context: { queryClient },
    scrollRestoration: true,
    // Fades between pages. Filters and typing change only the search, so they stay instant.
    defaultViewTransition: { types: ({ pathChanged }) => (pathChanged ? ["page"] : false) },
    defaultPreloadStaleTime: 1000 * 60 * 5,
  });

  return router;
};
