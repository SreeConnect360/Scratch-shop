import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { usePortal } from "@/lib/portal-state";
import { sortCustomerAccountsById } from "@/lib/supabase-customers";
import { buildCustomerRecords } from "@/lib/customer-records";
import { toast } from "sonner";
import type { AdminOrder } from "@/lib/fulfillment";
import { OverviewPanel } from "@/components/admin/overview/OverviewPanel";
import { BucketsPanel } from "@/components/admin/buckets/BucketsPanel";
import { HomepagePanel } from "@/components/admin/homepage/HomepagePanel";
import { ProductsPanel } from "@/components/admin/products/ProductsPanel";
import { CouponsPanel } from "@/components/admin/coupons/CouponsPanel";
import { NotificationsPanel } from "@/components/admin/notifications/NotificationsPanel";
import { ReviewsPanel } from "@/components/admin/reviews/ReviewsPanel";
import { StockTable } from "@/components/admin/stock/StockTable";
import { CustomersPanel } from "@/components/admin/customers/CustomersPanel";
import { CustomerProfile } from "@/components/admin/customers/CustomerProfile";
import { PaymentsPanel } from "@/components/admin/payments/PaymentsPanel";
import { getAttentionItems } from "@/lib/admin-attention";
import { DEFAULT_LOW_STOCK } from "@/lib/stock-table";
import { OrdersPanel } from "@/components/admin/fulfillment/OrdersPanel";
import { ContactPanel } from "@/components/admin/contact/ContactPanel";
import { ReturnsPanel } from "@/components/admin/fulfillment/ReturnsPanel";

export function ShopAdminPortal({ tab, show }: { tab: string; show?: string }) {
  const { state, fetchBackendState, createProduct, updateProduct, deleteProduct, setOffer, setContact, applySavedOrder, applySavedReturn, applySavedStock, suspendCustomer, reactivateCustomer, addCoupon, updateCoupon, removeCoupon, toggleCouponActive, moderateReview, deleteReview, addWalletCredit, updateHomepageLayoutDraft, publishHomepageLayout, revertHomepageLayout, createBucket, updateBucket, deleteBucket, reorderBuckets, addWalletGiftCard, updateWalletGiftCard, toggleWalletGiftCardStatus, deleteWalletGiftCard } = usePortal();
  const navigate = useNavigate();

  // Dynamic products list from state
  const productsList = state.products || [];
  const ordersList = useMemo(() => {
    const orderMap = new Map<string, any>();
    Object.entries(state.orders || {}).forEach(([userId, list]) => {
      if (!Array.isArray(list)) return;
      list.forEach(o => {
        if (!o || !o.id) return;
        const oId = String(o.id).trim();
        const userObj = state.users?.find(u => u.id === userId);
        const customerName = userObj ? `${userObj.firstName || ""} ${userObj.lastName || ""}`.trim() : (o.customerName || "Customer");
        
        let items: any[] = [];
        if (Array.isArray(o.items) && o.items.length > 0) {
          items = o.items;
        } else if (o.itemsJson) {
          try {
            const parsed = typeof o.itemsJson === "string" ? JSON.parse(o.itemsJson) : o.itemsJson;
            if (Array.isArray(parsed)) items = parsed;
          } catch {}
        }
        
        const itemMap = new Map<string, any>();
        items.forEach((item: any) => {
          if (!item) return;
          const key = `${item.productId || item.id || item.name}-${item.selectedSize || "M"}`;
          if (itemMap.has(key)) {
            const existing = itemMap.get(key);
            itemMap.set(key, { ...existing, qty: (existing.qty || 1) + (item.qty || 1) });
          } else {
            itemMap.set(key, { ...item, qty: item.qty || 1 });
          }
        });
        const dedupedItems = Array.from(itemMap.values());

        if (!orderMap.has(oId)) {
          orderMap.set(oId, { ...o, userId, customerName: customerName || "Customer", items: dedupedItems });
        } else {
          const existing = orderMap.get(oId);
          orderMap.set(oId, { ...existing, ...o, userId, customerName: customerName || existing.customerName, items: dedupedItems.length > 0 ? dedupedItems : existing.items });
        }
      });
    });
    return Array.from(orderMap.values()) as AdminOrder[];
  }, [state.orders, state.users]);
  const returnsList = state.returns || [];
  const lowStockLimit = Number(state.homepageLayout?.limitedStock?.threshold) || DEFAULT_LOW_STOCK;
  const attentionItems = useMemo(
    () => getAttentionItems({ products: productsList, orders: ordersList, returns: returnsList, lowStockLimit }),
    [productsList, ordersList, returnsList, lowStockLimit],
  );

  const customersList = useMemo(() => sortCustomerAccountsById(state.users || []), [state.users]);

  const customerRecords = useMemo(
    () => buildCustomerRecords({
      users: customersList, orders: ordersList, returns: returnsList, products: productsList,
      wallets: state.wallets, wishlists: state.shopWishlist, addresses: state.addresses,
    }),
    [customersList, ordersList, returnsList, productsList, state.wallets, state.shopWishlist, state.addresses],
  );

  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);
  const [openCustomerId, setOpenCustomerId] = useState<string | null>(null);
  const openedCustomer = customerRecords.find(({ id }) => id === openCustomerId);

  // An order opened from another page should not open again on the next visit to Orders.
  useEffect(() => {
    if (tab !== "orders") setTrackedOrderId(null);
  }, [tab]);

  const openCustomer = (id: string) => {
    if (customerRecords.some((customer) => customer.id === id)) setOpenCustomerId(id);
    else toast.error("This customer's account no longer exists.");
  };
  const openOrder = (id: string) => {
    setOpenCustomerId(null);
    setTrackedOrderId(id);
    void navigate({ to: "/admin", search: { tab: "orders" } });
  };

  const reloadShop = useCallback(() => fetchBackendState(true), [fetchBackendState]);


  // --- Render Sections ---
  return (
    <div key={tab} className="motion-rise space-y-6">
      {openedCustomer && (
        <CustomerProfile
          customer={openedCustomer}
          onClose={() => setOpenCustomerId(null)}
          onOpenOrder={openOrder}
          addWalletCredit={addWalletCredit}
          suspend={suspendCustomer}
          reactivate={reactivateCustomer}
        />
      )}

      {tab === "overview" && (
        <OverviewPanel attention={attentionItems} orders={ordersList} returns={returnsList} customers={customersList} products={productsList} onRefresh={reloadShop} />
      )}

      {tab === "notifications" && (
        <NotificationsPanel products={productsList} coupons={state.coupons || []} buckets={state.buckets || []} customers={customersList} />
      )}

      {/* Buckets Tab */}
      {tab === "buckets" && (
        <BucketsPanel
          buckets={state.buckets || []}
          products={productsList}
          reload={reloadShop}
          createBucket={createBucket}
          updateBucket={updateBucket}
          deleteBucket={deleteBucket}
          reorderBuckets={reorderBuckets}
        />
      )}

      {tab === "homepage" && (
        <HomepagePanel
          products={productsList}
          buckets={state.buckets || []}
          reviews={Object.values(state.productReviews || {}).flat()}
          saveDraft={updateHomepageLayoutDraft}
          publish={publishHomepageLayout}
          revert={revertHomepageLayout}
        />
      )}

      {tab === "contact" && <ContactPanel onSaved={setContact} />}

      {tab === "products" && (
        <ProductsPanel products={productsList} createProduct={createProduct} updateProduct={updateProduct} deleteProduct={deleteProduct} setOffer={setOffer} />
      )}

      {/* 3.5 STOCK */}
      {tab === "stock" && <StockTable products={productsList} lowStockLimit={lowStockLimit} initialFilter={show} onSaved={applySavedStock} />}

      {/* 4. ORDERS */}
      {tab === "orders" && <OrdersPanel orders={ordersList} initialOrderId={trackedOrderId} initialStage={show} onSaved={applySavedOrder} />}

      {/* 5. RETURNS & REFUNDS */}
      {tab === "returns" && <ReturnsPanel initialStage={show} returns={returnsList} orders={ordersList} onSaved={applySavedReturn} />}

      {tab === "gateways" && <PaymentsPanel orders={ordersList} onOpenOrder={openOrder} onOpenCustomer={openCustomer} />}

      {tab === "customers" && <CustomersPanel customers={customerRecords} onOpen={openCustomer} onRefresh={reloadShop} />}

      {tab === "coupons" && (
        <CouponsPanel
          coupons={state.coupons || []}
          giftCards={state.walletGiftCards || []}
          products={productsList}
          addCoupon={addCoupon}
          updateCoupon={updateCoupon}
          removeCoupon={removeCoupon}
          toggleCouponActive={toggleCouponActive}
          addWalletGiftCard={addWalletGiftCard}
          updateWalletGiftCard={updateWalletGiftCard}
          toggleWalletGiftCardStatus={toggleWalletGiftCardStatus}
          deleteWalletGiftCard={deleteWalletGiftCard}
        />
      )}

      {/* 8. REVIEWS MODERATION */}
      {tab === "reviews" && (
        <ReviewsPanel
          productReviews={state.productReviews || {}}
          products={productsList}
          moderateReview={moderateReview}
          deleteReview={deleteReview}
          onOpenCustomer={openCustomer}
        />
      )}
    </div>
  );
}
