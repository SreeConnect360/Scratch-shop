import { getOrderStage } from "@/components/admin/fulfillment/fulfillment-view";

/** Adds up orders, returns and customers for the figures on the admin Overview page. */


export type TimeframeFilter = "today" | "7days" | "30days" | "all_time";

export interface TopProductMetric {
  id: string;
  name: string;
  house: string;
  image: string;
  unitsSold: number;
  revenue: number;
  stockLeft: number;
  inStock: boolean;
}

export interface OverviewMetrics {
  id: string;
  timeframe: TimeframeFilter;
  newUsersCount: number;
  totalOrdersCount: number;
  turnoverAmount: number;
  netRevenueAmount: number;
  deliveredOrdersCount: number;
  inShippingCount: number;
  pendingApprovalCount: number;
  declinedOrdersCount: number;
  totalReturnsCount: number;
  pendingRefundAmount: number;
  pendingRefundCount: number;
  settledRefundAmount: number;
  razorpayPaymentsAmount: number;
  walletPaymentsAmount: number;
  codPaymentsAmount: number;
  topProducts: TopProductMetric[];
  lastCalculatedAt: string;
}

/**
 * Checks if a given timestamp string falls within the selected timeframe
 */
export function isWithinTimeframe(dateStr: string | undefined | null, timeframe: TimeframeFilter): boolean {
  if (!dateStr) return timeframe === "all_time";
  if (timeframe === "all_time") return true;

  const date = new Date(dateStr);
  if (isNaN(date.getTime())) return false;

  const now = new Date();
  if (timeframe === "today") {
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
    return date.getTime() >= startOfToday.getTime();
  }

  if (timeframe === "7days") {
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    return date.getTime() >= sevenDaysAgo.getTime();
  }

  if (timeframe === "30days") {
    const thirtyDaysAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    return date.getTime() >= thirtyDaysAgo.getTime();
  }

  return true;
}

const CLOSED_UNSOLD = ["cancelled", "declined", "rejected"];

/**
 * Computes live metrics across orders, returns, users, and catalog products
 */
export function computeOverviewMetrics(
  timeframe: TimeframeFilter,
  ordersList: any[],
  returnsList: any[],
  usersList: any[],
  productsList: any[]
): OverviewMetrics {
  // 1. Filter Orders by Timeframe
  const scopedOrders = ordersList.filter(o => isWithinTimeframe(o.date || o.orderDate || o.created_at, timeframe));

  // 2. Filter Returns by Timeframe
  const scopedReturns = returnsList.filter(r => isWithinTimeframe(r.refundDate || r.createdAt || r.created_at, timeframe));

  // 3. Filter New Users by Timeframe
  const scopedUsers = usersList.filter(u => isWithinTimeframe(u.registeredAt || u.created_at, timeframe));

  // 4. Financial Calculations. Cancelled orders are not sales.
  const soldOrders = scopedOrders.filter(o => !CLOSED_UNSOLD.includes((o.status || "").toLowerCase()));
  const totalOrdersCount = soldOrders.length;
  const turnoverAmount = soldOrders.reduce((sum, o) => sum + (Number(o.total) || 0), 0);

  // Payment Breakdown
  let razorpayPaymentsAmount = 0;
  let walletPaymentsAmount = 0;
  let codPaymentsAmount = 0;

  soldOrders.forEach(o => {
    const total = Number(o.total) || 0;
    const isCod = (o.paymentMethod || "").toLowerCase().includes("cash") || (o.paymentMethod || "").toLowerCase().includes("cod");
    const rzpPaid = o.razorpayAmountPaid !== undefined ? Number(o.razorpayAmountPaid) : 0;
    const wltUsed = o.walletAmountUsed !== undefined ? Number(o.walletAmountUsed) : 0;

    if (rzpPaid > 0 && wltUsed > 0) {
      razorpayPaymentsAmount += rzpPaid;
      walletPaymentsAmount += wltUsed;
    } else if (isCod) {
      codPaymentsAmount += total;
    } else if ((o.paymentMethod || "").toLowerCase().includes("wallet")) {
      walletPaymentsAmount += total;
    } else {
      razorpayPaymentsAmount += total;
    }
  });

  // 5. Order Funnel Statuses
  let pendingApprovalCount = 0;
  let inShippingCount = 0;
  let deliveredOrdersCount = 0;
  let declinedOrdersCount = 0;

  // Work that is still waiting counts whatever its age; finished work counts within the chosen period.
  ordersList.forEach(o => {
    const stage = getOrderStage(o);
    if (stage === "confirm") pendingApprovalCount++;
    else if (stage === "book" || stage === "moving") inShippingCount++;
  });
  scopedOrders.forEach(o => {
    const stage = getOrderStage(o);
    if (stage === "delivered") deliveredOrdersCount++;
    else if (stage === "closed") declinedOrdersCount++;
  });

  // 6. Returns & Refunds Calculations
  const totalReturnsCount = scopedReturns.length;
  let pendingRefundAmount = 0;
  let pendingRefundCount = 0;
  let settledRefundAmount = 0;

  // We check all active returns in the system for pending refund liabilities,
  // while checking settled returns specifically in the timeframe window
  returnsList.forEach(r => {
    const refAmt = Number(r.refundAmount) || 0;
    if (r.status === "Item Received" || r.status === "Ready for Refund") {
      pendingRefundAmount += refAmt;
      pendingRefundCount++;
    }
  });

  scopedReturns.forEach(r => {
    const refAmt = Number(r.refundAmount) || 0;
    if (r.status === "Refund Completed") {
      settledRefundAmount += refAmt;
    }
  });

  // Net Revenue = Turnover minus settled refunds in period
  const netRevenueAmount = Math.max(0, turnoverAmount - settledRefundAmount);

  // 7. Top Selling Products Leaderboard
  const productSalesMap = new Map<string, { unitsSold: number; revenue: number; item: any }>();

  soldOrders.forEach(o => {
    let items: any[] = [];
    if (Array.isArray(o.items) && o.items.length > 0) {
      items = o.items;
    } else if (o.itemsJson) {
      try {
        const parsed = typeof o.itemsJson === "string" ? JSON.parse(o.itemsJson) : o.itemsJson;
        if (Array.isArray(parsed)) items = parsed;
      } catch {}
    }

    items.forEach(item => {
      if (!item) return;
      const prodId = String(item.productId || item.id || item.name).trim();
      const qty = Number(item.qty) || 1;
      const price = Number(String(item.price ?? "").replace(/[^0-9.]/g, "")) || (Number(o.total) / Math.max(1, items.length));
      const rev = price * qty;

      if (productSalesMap.has(prodId)) {
        const curr = productSalesMap.get(prodId)!;
        productSalesMap.set(prodId, {
          unitsSold: curr.unitsSold + qty,
          revenue: curr.revenue + rev,
          item: curr.item || item
        });
      } else {
        productSalesMap.set(prodId, { unitsSold: qty, revenue: rev, item });
      }
    });
  });

  // Map to catalog products
  const topProducts: TopProductMetric[] = Array.from(productSalesMap.entries())
    .map(([prodId, sales]) => {
      const catalogProd = productsList.find(p => String(p.id).trim() === prodId || p.name === sales.item.name) || {};
      const stock = catalogProd.stockQuantity ?? catalogProd.units ?? 50;
      return {
        id: prodId,
        name: catalogProd.name || sales.item.name || "Luxury Piece",
        house: catalogProd.house || sales.item.house || "Maison ReeVibes",
        image: catalogProd.image || sales.item.image || "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?auto=format&fit=crop&w=400&q=80",
        unitsSold: sales.unitsSold,
        revenue: sales.revenue,
        stockLeft: stock,
        inStock: stock > 0
      };
    })
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, 5);

  return {
    id: `metric_${timeframe}`,
    timeframe,
    newUsersCount: scopedUsers.length,
    totalOrdersCount,
    turnoverAmount,
    netRevenueAmount,
    deliveredOrdersCount,
    inShippingCount,
    pendingApprovalCount,
    declinedOrdersCount,
    totalReturnsCount,
    pendingRefundAmount,
    pendingRefundCount,
    settledRefundAmount,
    razorpayPaymentsAmount,
    walletPaymentsAmount,
    codPaymentsAmount,
    topProducts,
    lastCalculatedAt: new Date().toISOString()
  };
}
