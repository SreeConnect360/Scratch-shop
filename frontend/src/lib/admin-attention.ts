import { getOnlineRefundDue, getOrderStage, getReturnStage } from "@/components/admin/fulfillment/fulfillment-view";
import type { AdminOrder } from "./fulfillment";
import type { ReturnRequest } from "./portal-state";
import { getStockLevel, isOnSale, type StockProduct } from "./stock-table";

export interface AttentionItem {
  id: string;
  count: number;
  label: string;
  hint: string;
  action: string;
  /** Where the work is done: an admin section, opened on the right list. */
  search: { tab: string; show?: string };
}

interface ShopWork {
  products: StockProduct[];
  orders: AdminOrder[];
  returns: ReturnRequest[];
  lowStockLimit: number;
}

const pluralize = (count: number, one: string, many: string) => (count === 1 ? one : many);

/** Everything waiting for the owner, most urgent first. Sections with nothing to do are left out. */
export function getAttentionItems({ products, orders, returns, lowStockLimit }: ShopWork): AttentionItem[] {
  const onSale = products.filter(isOnSale);
  const count = <T,>(list: T[], test: (item: T) => boolean) => list.filter(test).length;

  const toConfirm = count(orders, (order) => getOrderStage(order) === "confirm");
  const cancelledDue = count(orders, (order) => getOnlineRefundDue(order) > 0);
  const toReview = count(returns, (request) => getReturnStage(request) === "review");
  const toRefund = count(returns, (request) => getReturnStage(request) === "refund");
  const soldOut = count(onSale, (product) => getStockLevel(product, lowStockLimit) === "out");
  const low = count(onSale, (product) => getStockLevel(product, lowStockLimit) === "low");

  const items: AttentionItem[] = [
    { id: "confirm", count: toConfirm, label: pluralize(toConfirm, "order to confirm", "orders to confirm"), hint: "Paid and waiting to go to Shiprocket", action: "Confirm orders", search: { tab: "orders" } },
    { id: "cancelled", count: cancelledDue, label: pluralize(cancelledDue, "cancelled order to refund", "cancelled orders to refund"), hint: "The customer has not had their money back", action: "Open cancelled", search: { tab: "orders", show: "closed" } },
    { id: "refund", count: toRefund, label: pluralize(toRefund, "return to refund", "returns to refund"), hint: "The item is back with you", action: "Send refunds", search: { tab: "returns", show: "refund" } },
    { id: "review", count: toReview, label: pluralize(toReview, "return to review", "returns to review"), hint: "The customer is waiting for an answer", action: "Review returns", search: { tab: "returns" } },
    { id: "out", count: soldOut, label: pluralize(soldOut, "product with no stock", "products with no stock"), hint: "On the website, but nobody can buy it", action: "Add stock", search: { tab: "stock", show: "out" } },
    { id: "low", count: low, label: pluralize(low, "product running low", "products running low"), hint: `A size has ${lowStockLimit} or fewer left`, action: "Check stock", search: { tab: "stock", show: "low" } },
  ];
  return items.filter((item) => item.count > 0);
}
