import { useCallback, useEffect, useState, type ReactNode } from "react";
import { useTheme } from "@/hooks/use-theme";
import { getCollectionSlug } from "@/lib/slug";
import { CollectionRail, type WebGLSupport } from "./CollectionRail";
import type { RailCollection } from "./rail-products";

interface CollectionsShowroomProps {
  collections: RailCollection[];
  products: any[];
  renderFallback: (productIds: string[]) => ReactNode;
}

function supportsWebGL(): boolean {
  try {
    const context = document.createElement("canvas").getContext("webgl2");
    context?.getExtension("WEBGL_lose_context")?.loseContext();
    return !!context;
  } catch {
    return false;
  }
}

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/** Every published collection, one rail under another, in the admin's order. */
export function CollectionsShowroom({
  collections,
  products,
  renderFallback,
}: CollectionsShowroomProps) {
  const { theme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const [support, setSupport] = useState<WebGLSupport>("unknown");

  useEffect(() => {
    if (supportsWebGL()) {
      setSupport("ready");
      return;
    }
    // A busy graphics card can refuse once, so ask again before settling for flat cards.
    const retry = setTimeout(() => setSupport(supportsWebGL() ? "ready" : "unavailable"), 800);
    return () => clearTimeout(retry);
  }, []);
  const giveUpOn3D = useCallback(() => setSupport("unavailable"), []);

  return (
    <div>
      <h1 className="px-6 pt-10 text-center font-serif text-4xl font-bold text-foreground sm:text-5xl">
        Collections
      </h1>
      {collections.map((collection) => (
        <CollectionRail
          key={collection.id}
          collection={collection}
          slug={getCollectionSlug(collection, collections)}
          products={products}
          dark={theme === "dark"}
          reducedMotion={reducedMotion}
          support={support}
          onUnsupported={giveUpOn3D}
          renderFallback={renderFallback}
        />
      ))}
    </div>
  );
}
