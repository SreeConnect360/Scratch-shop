import { cn } from "@/lib/utils";

const Block = ({ className }: { className: string }) => <div className={cn("skeleton rounded-xl", className)} />;
const COLUMN = "mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8";

function CardSkeleton({ className }: { className?: string }) {
  return (
    <div className={cn("space-y-3", className)}>
      <Block className="aspect-[4/5] rounded-2xl md:aspect-[3/4] md:rounded-3xl" />
      <Block className="h-3 w-1/3" />
      <Block className="h-4 w-4/5" />
      <Block className="h-4 w-1/2" />
    </div>
  );
}

export function ProductGridSkeleton({ count = 9 }: { count?: number }) {
  return (
    <div role="status" aria-label="Loading products" className="grid grid-cols-3 gap-2 sm:gap-5 lg:grid-cols-4">
      {Array.from({ length: count }, (_, index) => <CardSkeleton key={index} />)}
    </div>
  );
}

/** Same shape as the homepage, so nothing jumps when the real one replaces it. */
export function HomeSkeleton() {
  return (
    <div role="status" aria-label="Loading the shop" className="space-y-8 pb-16 md:space-y-14">
      <Block className="aspect-[16/9] w-full rounded-none md:aspect-[21/9] md:max-h-[min(72svh,620px)]" />
      <div className={COLUMN}>
        <Block className="mx-auto mb-8 h-8 w-56" />
        <div className="grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, index) => <Block key={index} className="aspect-square rounded-2xl md:aspect-[3/4]" />)}
        </div>
      </div>
      <div className={cn(COLUMN, "overflow-hidden")}>
        <Block className="mb-6 h-8 w-48" />
        <div className="flex gap-3 sm:gap-5">
          {Array.from({ length: 5 }, (_, index) => <CardSkeleton key={index} className="w-[36vw] max-w-[210px] shrink-0" />)}
        </div>
      </div>
    </div>
  );
}

/** Shown when a page's code is still on its way. */
export function PageSkeleton() {
  return (
    <div className={cn(COLUMN, "space-y-6 py-8")}>
      <Block className="h-9 w-52" />
      <ProductGridSkeleton />
    </div>
  );
}

/** Photo on one side, name, price and sizes on the other. */
export function ProductSkeleton() {
  return (
    <div role="status" aria-label="Loading the product" className={cn(COLUMN, "grid gap-8 py-6 lg:grid-cols-2 lg:gap-14 lg:py-12")}>
      <Block className="aspect-[3/4] max-h-[75svh] w-full rounded-3xl" />
      <div className="space-y-5 lg:pt-6">
        <Block className="h-4 w-28" />
        <Block className="h-10 w-4/5" />
        <Block className="h-7 w-36" />
        <div className="flex gap-3">
          {Array.from({ length: 4 }, (_, index) => <Block key={index} className="h-12 w-14" />)}
        </div>
        <Block className="h-14 w-full rounded-full" />
        <Block className="h-24 w-full" />
      </div>
    </div>
  );
}
