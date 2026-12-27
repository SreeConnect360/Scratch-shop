import { Link } from "@tanstack/react-router";
import {
  Component,
  Suspense,
  lazy,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn } from "@/lib/utils";
import { GarmentPanel, type GarmentSide } from "./GarmentPanel";
import { createRailController } from "./rail-controller";
import { selectRailProducts, type RailCollection, type RailProduct } from "./rail-products";
import { isPhoneView, moveFocusAlongRow, useRailInput } from "./use-rail-input";

// three.js is only fetched on this view, in the browser. The server build must not contain it at all:
// Netlify's packer turns it into a require() that crashes every page. `npm run check:server` tests this.
const RailScene = lazy(async (): Promise<typeof import("./RailScene")> => {
  if (import.meta.env.SSR) throw new Error("The 3D rail is only drawn in the browser.");
  return import("./RailScene");
});

/** The same rail for browsers without working graphics acceleration. */
const RailCanvas = lazy(() => import("./RailCanvas"));

/** A graphics driver reset or waking from sleep drops the 3D view; it is rebuilt this many times. */
const MAX_REBUILDS = 3;
const STAGE_HEIGHT = "h-[52svh] min-h-[22rem] lg:h-[70svh] lg:max-h-[52rem] lg:min-h-[34rem]";
const FULL_TURN = Math.PI * 2;

export type WebGLSupport = "unknown" | "ready" | "unavailable";

export interface CollectionRailProps {
  collection: RailCollection;
  /** Name used in the collection's own page address. */
  slug: string;
  products: any[];
  dark: boolean;
  reducedMotion: boolean;
  support: WebGLSupport;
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

/** Nearest rotation to `from` that shows the wanted side, so it never spins the long way round. */
function spinTo(side: GarmentSide, from: number): number {
  const base = side === "front" ? 0 : Math.PI;
  return base + Math.round((from - base) / FULL_TURN) * FULL_TURN;
}

/** One admin collection: its name and its own 3D clothes rail. */
export function CollectionRail({
  collection,
  slug,
  products,
  dark,
  reducedMotion,
  support,
}: CollectionRailProps) {
  const headingId = useId();
  const [active, setActive] = useState(false);
  const [near, setNear] = useState(false);
  const [rebuilds, setRebuilds] = useState(0);
  const [hasFailed, setHasFailed] = useState(false);
  const [hovered, setHovered] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [side, setSide] = useState<GarmentSide>("front");
  const [controller] = useState(createRailController);
  const stage = useRef<HTMLDivElement>(null);
  const pieceButtons = useRef<HTMLDivElement>(null);

  const railProducts = useMemo(
    () => selectRailProducts(collection, products),
    [collection, products],
  );
  const isFlat = support === "unavailable" || hasFailed;
  const found = railProducts.findIndex((p) => p.id === selectedId);
  const selected = found === -1 ? null : found;
  const opened: RailProduct | null = selected === null ? null : railProducts[selected];
  const pointed = hovered === null ? null : (railProducts[hovered] ?? null);

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const visible = new IntersectionObserver(([entry]) => setActive(entry.isIntersecting));
    // Browsers allow only a few 3D views at once, so distant rails give theirs up.
    const nearby = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), {
      rootMargin: "100% 0px",
    });
    visible.observe(element);
    nearby.observe(element);
    return () => {
      visible.disconnect();
      nearby.disconnect();
    };
  }, [support, railProducts.length]);
  useEffect(() => {
    if (active) controller.wake();
  }, [active, controller]);

  const rebuildScene = () => {
    console.warn(`[collections] 3D view lost for "${collection.name}", rebuilding`);
    if (rebuilds < MAX_REBUILDS) setRebuilds(rebuilds + 1);
    else setHasFailed(true);
  };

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

  // Phones: a tap anywhere outside the rail also turns the middle garment back. A scroll is not a tap.
  useEffect(() => {
    if (hovered === null) return;
    const collapse = (event: MouseEvent) => {
      const target = event.target as Node;
      if (!isPhoneView() || stage.current?.contains(target) || pieceButtons.current?.contains(target)) return;
      controller.hovered = null;
      controller.wake();
      setHovered(null);
    };
    document.addEventListener("click", collapse);
    return () => document.removeEventListener("click", collapse);
  }, [hovered, controller]);

  useEffect(() => {
    if (!opened) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  return (
    <section aria-labelledby={headingId} className="relative">
      <header className="flex items-baseline justify-between gap-6 px-6 pt-8 lg:px-16">
        <h2
          id={headingId}
          className="font-serif text-2xl font-bold text-foreground text-balance sm:text-3xl"
        >
          {collection.name}
        </h2>
        <Link
          to="/categories"
          search={{ bucketId: slug } as any}
          className="shrink-0 py-2 text-sm text-muted-foreground underline-offset-4 transition-colors hover:text-foreground hover:underline"
        >
          View all
        </Link>
      </header>

      {railProducts.length === 0 ? (
        <p className="px-6 py-24 text-center text-sm text-muted-foreground">
          Pieces for this collection are on their way.
        </p>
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
              "relative select-none",
              STAGE_HEIGHT,
              "cursor-grab touch-pan-y active:cursor-grabbing",
            )}
          >
            {isFlat && near && (
              <Suspense fallback={null}>
                <RailCanvas
                  products={railProducts}
                  selected={selected}
                  controller={controller}
                  reducedMotion={reducedMotion}
                  active={active}
                />
              </Suspense>
            )}
            {support === "ready" && !hasFailed && near && (
              <SceneBoundary onError={() => setHasFailed(true)}>
                <Suspense fallback={null}>
                  <RailScene
                    key={rebuilds}
                    products={railProducts}
                    selected={selected}
                    controller={controller}
                    dark={dark}
                    reducedMotion={reducedMotion}
                    active={active}
                    onContextLost={rebuildScene}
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
                aria-label={`Pieces in ${collection.name}`}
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
                      Swipe the rail, or tap a piece to look closer.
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
