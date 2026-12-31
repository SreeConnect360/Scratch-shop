import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";
import { AccountShell } from "@/components/account/AccountShell";
import { OrderCard } from "@/components/account/OrderCard";
import { OrderDetails } from "@/components/account/OrderDetails";
import { ReturnCard } from "@/components/account/ReturnCard";
import { ReviewDialog } from "@/components/account/ReviewDialog";
import { PRIMARY, SECONDARY } from "@/components/account/styles";
import { ArrowLeft, Package, RotateCcw } from "@/components/icons";
import { SignInGate } from "@/components/shop/SignInGate";
import { useMyOrders } from "@/hooks/use-my-orders";
import type { MyPurchase } from "@/lib/my-orders";
import { usePortal } from "@/lib/portal-state";

const searchSchema = z.object({
  tab: z.enum(["history", "returns"]).optional().catch(undefined),
  order: z.string().optional().catch(undefined),
});

export const Route = createFileRoute("/_shop/orders")({
  validateSearch: (search) => searchSchema.parse(search),
  head: () => ({ meta: [{ title: "My orders — ReeVibes" }] }),
  component: OrdersPage,
});

function OrdersPage() {
  const { state } = usePortal();
  const { tab, order: openId } = Route.useSearch();
  const { data, error, reload, putOrder, putReturn } = useMyOrders(state.user?.id);
  const [reviewing, setReviewing] = useState<{ purchase: MyPurchase; stars?: number } | null>(null);

  if (!state.user) {
    return (
      <SignInGate
        icon={Package}
        title="Track your orders"
        text="Sign in to see where your orders are and to start a return."
        benefits={["Live delivery updates", "Invoices to download", "Returns within 7 days of delivery"]}
      />
    );
  }

  const showsReturns = tab === "returns";
  const open = openId ? data?.orders.find(({ id }) => id === openId) : undefined;
  const page = () => {
    if (!data) return error ? <Problem text={error} onRetry={() => void reload()} /> : <Loading />;
    if (open) {
      return <OrderDetails order={open} returns={data.returns} purchases={data.purchases} onReview={(purchase) => setReviewing({ purchase })} onOrder={putOrder} onChanged={() => void reload()} />;
    }
    if (openId) return <Empty text="This order is not in your account." />;
    if (showsReturns) {
      return data.returns.length === 0 ? <Empty text="You have no returns. Open a delivered order to send something back within 7 days." /> : (
        <ul className="motion-stagger space-y-4">
          {data.returns.map((entry) => (
            <ReturnCard key={entry.id} entry={entry} onReturn={putReturn} image={data.orders.flatMap(({ lines }) => lines).find(({ productId }) => productId === entry.productId)?.image} />
          ))}
        </ul>
      );
    }
    return data.orders.length === 0 ? <Empty text="You have no orders yet." /> : (
      <ul className="motion-stagger space-y-4">
        {data.orders.map((order) => (
          <OrderCard key={order.id} order={order} unrated={data.purchases.find(({ orderId, review }) => orderId === order.id && !review)} onRate={(purchase, stars) => setReviewing({ purchase, stars })} />
        ))}
      </ul>
    );
  };

  return (
    <AccountShell
      active="orders"
      title={openId ? "Your order" : showsReturns ? "Your returns" : "Your orders"}
      aside={openId ? undefined : (
        <Link to="/orders" search={{ tab: showsReturns ? "history" : "returns" }} className={SECONDARY}>
          {showsReturns ? <ArrowLeft className="h-4 w-4" /> : <RotateCcw className="h-4 w-4" />} {showsReturns ? "Orders" : "Returns"}
        </Link>
      )}
    >
      {page()}
      {reviewing && <ReviewDialog purchase={reviewing.purchase} startWith={reviewing.stars} onClose={() => setReviewing(null)} onSaved={() => void reload()} />}
    </AccountShell>
  );
}

function Loading() {
  return (
    <div role="status" className="space-y-4">
      <span className="sr-only">Loading your orders</span>
      {[0, 1, 2].map((row) => <div key={row} className="skeleton h-28 rounded-2xl" />)}
    </div>
  );
}

function Empty({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-start gap-5 rounded-2xl border border-foreground/10 p-6 sm:p-8">
      <p className="max-w-prose text-base leading-relaxed text-foreground">{text}</p>
      <Link to="/categories" className={PRIMARY}>Start shopping</Link>
    </div>
  );
}

function Problem({ text, onRetry }: { text: string; onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-start gap-5 rounded-2xl border border-rose-500/30 p-6">
      <p className="text-base text-foreground">{text}</p>
      <button type="button" onClick={onRetry} className={SECONDARY}>Try again</button>
    </div>
  );
}
