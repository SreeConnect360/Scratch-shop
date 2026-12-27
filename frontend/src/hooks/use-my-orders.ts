import { useCallback, useEffect, useRef, useState } from "react";
import { fetchMyOrders, fetchMyPurchases, fetchMyReturns, type MyOrder, type MyPurchase, type MyReturn } from "@/lib/my-orders";

const CHECK_EVERY_MS = 30_000;

export interface MyOrdersData {
  orders: MyOrder[];
  returns: MyReturn[];
  purchases: MyPurchase[];
}

/** The customer's orders, returns and reviews, kept current while the page is in view. */
export function useMyOrders(userId: string | undefined) {
  const [data, setData] = useState<MyOrdersData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const latest = useRef(0);

  const reload = useCallback(async () => {
    if (!userId) return;
    const request = ++latest.current;
    try {
      const [orders, returns, purchases] = await Promise.all([fetchMyOrders(), fetchMyReturns(), fetchMyPurchases()]);
      if (request !== latest.current) return;
      setData({ orders, returns, purchases });
      setError(null);
    } catch (reason) {
      if (request === latest.current) setError(reason instanceof Error ? reason.message : "Your orders could not be loaded.");
    }
  }, [userId]);

  useEffect(() => {
    setData(null);
    void reload();
    const check = () => {
      if (!document.hidden) void reload();
    };
    const timer = setInterval(check, CHECK_EVERY_MS);
    document.addEventListener("visibilitychange", check);
    return () => {
      latest.current += 1;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", check);
    };
  }, [reload]);

  const putOrder = useCallback((order: MyOrder) => setData((known) => known && { ...known, orders: known.orders.map((other) => (other.id === order.id ? order : other)) }), []);
  const putReturn = useCallback((entry: MyReturn) => setData((known) => known && { ...known, returns: known.returns.map((other) => (other.id === entry.id ? entry : other)) }), []);

  return { data, error, reload, putOrder, putReturn };
}
