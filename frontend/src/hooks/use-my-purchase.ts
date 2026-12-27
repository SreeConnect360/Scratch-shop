import { useCallback, useEffect, useState } from "react";
import { fetchMyPurchases, type MyPurchase } from "@/lib/my-orders";

/** The signed-in customer's delivered purchase of this product, or undefined when there is none. */
export function useMyPurchase(userId: string | undefined, productId: string | undefined) {
  const [purchase, setPurchase] = useState<MyPurchase>();

  const reload = useCallback(() => {
    if (!userId || !productId) {
      setPurchase(undefined);
      return;
    }
    fetchMyPurchases()
      .then((all) => setPurchase(all.find((entry) => entry.productId === productId)))
      .catch((error) => console.warn("Purchases could not be loaded:", error));
  }, [userId, productId]);

  useEffect(reload, [reload]);
  return { purchase, reload };
}
