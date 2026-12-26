import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useTheme } from "@/hooks/use-theme";
import { cn } from "@/lib/utils";
import { GarmentPanel, type GarmentSide } from "./GarmentPanel";
import { createRailController } from "./rail-controller";
import { ALL_COLLECTIONS, selectRailProducts, type RailProduct } from "./rail-products";
import { moveFocusAlongRow, useRailInput } from "./use-rail-input";

// three.js is only fetched on this view, in the browser.
const RailScene = lazy(() => import("./RailScene"));

const FULL_TURN = Math.PI * 2;

interface ShowroomCollection {
  id: string;
  name: string;
  productIds?: string[];
}

interface CollectionsShowroomProps {
  collections: ShowroomCollection[];
  products: any[];
  /** Shown instead of the rail when the browser cannot draw 3D. */
  renderFallback: (productIds: string[]) => ReactNode;
}

class SceneBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[collections] 3D rail failed:", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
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

/** Nearest rotation to `from` that shows the wanted side, so it never spins the long way round. */
function spinTo(side: GarmentSide, from: number): number {
  const base = side === "front" ? 0 : Math.PI;
  return base + Math.round((from - base) / FULL_TURN) * FULL_TURN;
}

export function CollectionsShowroom({
  collections,
  products,
  renderFallback,
}: CollectionsShowroomProps) {
  const { theme } = useTheme();
  const reducedMotion = usePrefersReducedMotion();
  const [collectionId, setCollectionId] = useState(ALL_COLLECTIONS);
  const [support, setSupport] = useState<"unknown" | "ready" | "unavailable">("unknown");
  const [active, setActive] = useState(true);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [side, setSide] = useState<GarmentSide>("front");
  const [controller] = useState(createRailController);
  const stage = useRef<HTMLDivElement>(null);
  const pieceButtons = useRef<HTMLDivElement>(null);

  const railProducts = useMemo(
    () => selectRailProducts(collections, products, collectionId),
    [collections, products, collectionId],
  );
  const found = railProducts.findIndex((p) => p.id === selectedId);
  const selected = found === -1 ? null : found;
  const opened: RailProduct | null = selected === null ? null : railProducts[selected];
  const pointed = hovered === null ? null : (railProducts[hovered] ?? null);

  useEffect(() => setSupport(supportsWebGL() ? "ready" : "unavailable"), []);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const observer = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    observer.observe(element);
    return () => observer.disconnect();
  }, [support]);
  useEffect(() => {
    if (active) controller.wake();
  }, [active, controller]);

  const hover = (index: number | null) => {
    if (controller.hovered === index) return;
    controller.hovered = index;
    controller.wake();
    setHovered(index);
  };

  const open = (index: number) => {
    hover(null);
    controller.spin = 0;
    setSide("front");
    setSelectedId(railProducts[index].id);
  };

  const close = () => {
    const returning = selected;
    setSelectedId(null);
    if (returning === null) return;
    requestAnimationFrame(() => {
      pieceButtons.current
        ?.querySelectorAll<HTMLButtonElement>("button")
        [returning]?.focus({ preventScroll: true });
    });
  };

  const step = (direction: -1 | 1) => {
    if (selected === null) return;
    open((selected + direction + railProducts.length) % railProducts.length);
  };

  const showSide = (next: GarmentSide) => {
    setSide(next);
    controller.spin = spinTo(next, controller.spin);
    controller.wake();
  };

  const { handlers, reveal } = useRailInput({
    controller,
    count: railProducts.length,
    selected,
    onHover: hover,
    onSelect: open,
    onSpin: (radians) => setSide(Math.cos(radians) >= 0 ? "front" : "reverse"),
  });

  useEffect(() => {
    if (!opened) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const chooseCollection = (id: string) => {
    hover(null);
    setSelectedId(null);
    controller.targetOffset = 0;
    setCollectionId(id);
  };

  const heading =
    collections.length === 1
      ? collections[0].name
      : (collections.find((c) => c.id === collectionId)?.name ?? "All pieces");

  return (
    <section aria-label="Collections" className="relative">
      <header className="px-6 pt-10 text-center">
        <h1 className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-serif text-xl font-bold text-foreground sm:text-2xl">
          <span>Collections</span>
          <span aria-hidden className="h-5 w-px bg-accent" />
          <span className="text-[var(--accent-rose)]">{heading}</span>
        </h1>
        {collections.length > 1 && (
          <div
            className="mt-5 flex flex-wrap justify-center gap-2"
            role="group"
            aria-label="Choose a collection"
          >
            {[{ id: ALL_COLLECTIONS, name: "All" }, ...collections].map((c) => (
              <button
                key={c.id}
                type="button"
                aria-pressed={collectionId === c.id}
                onClick={() => chooseCollection(c.id)}
                className={cn(
                  "min-h-10 rounded-full border px-4 text-xs font-semibold transition-colors duration-200 cursor-pointer",
                  collectionId === c.id
                    ? "border-accent bg-accent text-accent-foreground"
                    : "border-border text-muted-foreground hover:text-foreground",
                )}
              >
                {c.name}
              </button>
            ))}
          </div>
        )}
      </header>

      {railProducts.length === 0 ? (
        <p className="px-6 py-24 text-center text-sm text-muted-foreground">
          No pieces are published in this collection yet.
        </p>
      ) : support === "unavailable" ? (
        renderFallback(railProducts.map((p) => p.id))
      ) : (
        <div
          className="relative lg:min-h-[34rem]"
          style={{
            background:
              "radial-gradient(ellipse 60% 46% at 50% 48%, color-mix(in oklab, var(--surface-2) 90%, transparent), transparent)",
          }}
        >
          <div
            ref={stage}
            {...handlers}
            className={cn(
              "relative h-[52svh] min-h-[22rem] select-none lg:h-[70svh] lg:max-h-[52rem] lg:min-h-[34rem]",
              "cursor-grab touch-pan-y active:cursor-grabbing",
            )}
          >
            {support === "ready" && (
              <SceneBoundary onError={() => setSupport("unavailable")}>
                <Suspense fallback={null}>
                  <RailScene
                    products={railProducts}
                    selected={selected}
                    controller={controller}
                    dark={theme === "dark"}
                    reducedMotion={reducedMotion}
                    active={active}
                    onContextLost={() => setSupport("unavailable")}
                  />
                </Suspense>
              </SceneBoundary>
            )}
          </div>

          {opened && selected !== null ? (
            <div className="px-6 pb-8 pt-2 lg:absolute lg:inset-y-0 lg:right-[max(4vw,2rem)] lg:flex lg:w-[24rem] lg:items-center lg:p-0">
              <GarmentPanel
                key={opened.id}
                product={opened}
                position={selected + 1}
                total={railProducts.length}
                side={side}
                onSideChange={showSide}
                onStep={step}
                onClose={close}
              />
            </div>
          ) : (
            <div className="px-6 pb-6 lg:px-16">
              <div
                ref={pieceButtons}
                role="group"
                aria-label="Pieces on the rail"
                onKeyDown={moveFocusAlongRow}
                className="mx-auto flex max-w-3xl"
              >
                {railProducts.map((p, index) => (
                  <button
                    key={p.id}
                    type="button"
                    aria-label={`${p.name}, ${p.price}`}
                    onMouseEnter={() => hover(index)}
                    onMouseLeave={() => hover(null)}
                    onFocus={() => {
                      reveal(index);
                      hover(index);
                    }}
                    onBlur={() => hover(null)}
                    onClick={() => open(index)}
                    className="group h-8 flex-1 cursor-pointer focus-visible:outline-2 focus-visible:outline-accent"
                  >
                    <span
                      className={cn(
                        "block h-0.5 transition-colors duration-200",
                        hovered === index ? "bg-accent" : "bg-border",
                      )}
                    />
                  </button>
                ))}
              </div>
              <div className="mt-2 min-h-11 text-center text-sm">
                <p className="text-foreground" aria-live="polite">
                  {pointed ? (
                    <>
                      <span className="font-semibold">{pointed.name}</span>
                      <span className="ml-3 tabular-nums text-muted-foreground">
                        {pointed.price}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted-foreground">
                      Drag the rail, or select a piece to look closer.
                    </span>
                  )}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
