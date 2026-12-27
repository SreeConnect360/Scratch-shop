import { Link } from "@tanstack/react-router";
import { ChevronRight, Package } from "@/components/icons";
import { formatDay, formatMoney, headlineOf, isCancelled, isDelivered, todayInIndia, type MyOrder, type MyPurchase } from "@/lib/my-orders";
import { cn } from "@/lib/utils";
import { StarPicker } from "./StarPicker";
import { CARD } from "./styles";

const PICTURES = 3;

interface OrderCardProps {
  order: MyOrder;
  /** The first piece of this order that still has no review. */
  unrated: MyPurchase | undefined;
  onRate: (purchase: MyPurchase, stars: number) => void;
}

export function OrderCard({ order, unrated, onRate }: OrderCardProps) {
  const [first, ...others] = order.lines;
  return (
    <li className={cn(CARD, "motion-lift overflow-hidden")}>
      <Link to="/orders" search={{ order: order.id } as never} className="flex items-center gap-4 p-4 transition-colors hover:bg-foreground/[0.03] sm:p-5">
        <span className="flex shrink-0 -space-x-8">
          {order.lines.slice(0, PICTURES).map((line, index) => (
            <span key={`${line.productId}-${index}`} style={{ zIndex: PICTURES - index }} className="relative block h-20 w-16 overflow-hidden rounded-xl border-2 border-background bg-foreground/10">
              {line.image ? <img src={line.image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <Package className="m-auto mt-6 h-6 w-6 text-muted-foreground" />}
            </span>
          ))}
        </span>
        <span className="min-w-0 flex-1">
          <span className={cn("block font-semibold", isDelivered(order) ? "text-emerald-600 dark:text-emerald-400" : isCancelled(order) ? "text-rose-600 dark:text-rose-400" : "text-foreground")}>
            {headlineOf(order, todayInIndia())}
          </span>
          <span className="mt-0.5 block truncate text-sm text-foreground">
            {first?.name ?? "Your order"}{others.length > 0 && ` and ${others.length} more`}
          </span>
          <span className="mt-1 block text-[13px] text-muted-foreground">
            {[formatDay(order.placedAt), formatMoney(order.total)].filter(Boolean).join(" · ")}
          </span>
        </span>
        <ChevronRight aria-hidden="true" className="h-5 w-5 shrink-0 text-muted-foreground" />
      </Link>
      {unrated && (
        <div className="flex flex-wrap items-center justify-between gap-x-4 border-t border-foreground/10 px-4 py-2 sm:px-5">
          <p className="min-w-0 truncate text-sm text-muted-foreground">Rate {unrated.name}</p>
          <StarPicker size="sm" value={0} label={`Rate ${unrated.name}`} onChange={(stars) => onRate(unrated, stars)} />
        </div>
      )}
    </li>
  );
}
