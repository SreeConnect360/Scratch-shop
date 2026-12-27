import { CustomerPhone } from "@/components/admin/CustomerPhone";
import { getContactPhone } from "@/lib/phone";
import { useCallback, useState, useEffect, useMemo } from "react";
import { usePortal } from "@/lib/portal-state";
import { getPaymentTotals, hasActiveDowntime } from "@/lib/payment-totals";
import { Link, useNavigate } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import {
  ShoppingBag, Truck, RefreshCw, Users, Plus, Check, X, ShieldAlert, IndianRupee,
  Search, Eye, Undo, ArrowUpDown, Layers3, FileSpreadsheet, ShieldCheck, Banknote,
  CreditCard, Wallet, User, Activity, AlertTriangle, CheckCircle2, Copy, Terminal, Package,
  Bell,
} from "lucide-react";
import * as XLSX from "xlsx";
import { AdminCard, AdminButton, StatusChip } from "./AdminCommon";
import { getProductSlug } from "@/lib/slug";
import { sortCustomerAccountsById } from "@/lib/supabase-customers";
import {
  fetchRazorpayWebhookEvents,
  type RazorpayWebhookEvent,
  getEventCategory,
  type EventCategory,
} from "@/lib/supabase-razorpay-webhooks";
import { toast } from "sonner";
import type { AdminOrder } from "@/lib/fulfillment";
import { OverviewPanel } from "@/components/admin/overview/OverviewPanel";
import { BucketsPanel } from "@/components/admin/buckets/BucketsPanel";
import { HomepagePanel } from "@/components/admin/homepage/HomepagePanel";
import { ProductsPanel } from "@/components/admin/products/ProductsPanel";
import { CouponsPanel } from "@/components/admin/coupons/CouponsPanel";
import { ReviewsPanel } from "@/components/admin/reviews/ReviewsPanel";
import { StockTable } from "@/components/admin/stock/StockTable";
import { ActionButton } from "@/components/admin/fulfillment/shared";
import { getAttentionItems } from "@/lib/admin-attention";
import { DEFAULT_LOW_STOCK } from "@/lib/stock-table";
import { OrdersPanel } from "@/components/admin/fulfillment/OrdersPanel";
import { ReturnsPanel } from "@/components/admin/fulfillment/ReturnsPanel";
const RAZORPAY_WEBHOOK_URL = "https://scratch-render-sj9n.onrender.com/api/webhooks/razorpay";

const formatOrderDateTime = (dateStr: string) => {
  const dateObj = new Date(dateStr);
  if (isNaN(dateObj.getTime())) return dateStr;
  const day = String(dateObj.getDate()).padStart(2, "0");
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const month = months[dateObj.getMonth()];
  const year = dateObj.getFullYear();
  let hours = dateObj.getHours();
  const minutes = String(dateObj.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12;
  hours = hours ? hours : 12;
  const strTime = String(hours).padStart(2, "0") + ":" + minutes + " " + ampm;
  return `${day} ${month} ${year} • ${strTime}`;
};

export function ShopAdminPortal({ tab, show }: { tab: string; show?: string }) {
  const { state, fetchBackendState, createProduct, updateProduct, deleteProduct, applySavedOrder, applySavedReturn, applySavedStock, suspendCustomer, reactivateCustomer, addCoupon, updateCoupon, removeCoupon, toggleCouponActive, moderateReview, deleteReview, addWalletCredit, updateHomepageLayoutDraft, publishHomepageLayout, revertHomepageLayout, createBucket, updateBucket, deleteBucket, reorderBuckets, addWalletGiftCard, updateWalletGiftCard, toggleWalletGiftCardStatus, deleteWalletGiftCard } = usePortal();
  const navigate = useNavigate();

  // Payment Gateway & Webhooks Monitor State
  const [rzpEvents, setRzpEvents] = useState<RazorpayWebhookEvent[]>([]);
  const [loadingRzpEvents, setLoadingRzpEvents] = useState<boolean>(false);
  const [rzpCategoryFilter, setRzpCategoryFilter] = useState<EventCategory>("ALL");
  const [rzpSearchQuery, setRzpSearchQuery] = useState<string>("");
  const [selectedRzpEvent, setSelectedRzpEvent] = useState<RazorpayWebhookEvent | null>(null);
  const [gatewaySubTab, setGatewaySubTab] = useState<"orders" | "webhooks">("orders");
  const [selectedGatewayOrder, setSelectedGatewayOrder] = useState<any | null>(null);
  const [gatewaySearchQuery, setGatewaySearchQuery] = useState<string>("");
  const [gatewayMethodFilter, setGatewayMethodFilter] = useState<string>("ALL");

  const loadGatewayEvents = async () => {
    setLoadingRzpEvents(true);
    try {
      const events = await fetchRazorpayWebhookEvents();
      setRzpEvents(events);
    } catch (e) {
      console.error(e);
    } finally {
      setLoadingRzpEvents(false);
    }
  };

  useEffect(() => {
    if (tab === "gateways" || tab === "returns") {
      loadGatewayEvents();
    }
  }, [tab]);

  const filteredRzpEvents = useMemo(() => {
    return rzpEvents.filter(evt => {
      if (rzpCategoryFilter !== "ALL" && getEventCategory(evt.event_type) !== rzpCategoryFilter) {
        return false;
      }
      if (rzpSearchQuery.trim()) {
        const q = rzpSearchQuery.toLowerCase().trim();
        const matchesType = evt.event_type.toLowerCase().includes(q);
        const matchesEntity = (evt.entity_id || "").toLowerCase().includes(q);
        const matchesEmail = (evt.customer_email || "").toLowerCase().includes(q);
        const matchesStatus = (evt.status || "").toLowerCase().includes(q);
        const matchesDesc = (evt.error_description || "").toLowerCase().includes(q);
        return matchesType || matchesEntity || matchesEmail || matchesStatus || matchesDesc;
      }
      return true;
    });
  }, [rzpEvents, rzpCategoryFilter, rzpSearchQuery]);

  const paymentTotals = useMemo(() => getPaymentTotals(rzpEvents), [rzpEvents]);
  const isDowntimeActive = useMemo(() => hasActiveDowntime(rzpEvents), [rzpEvents]);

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

  const filteredGatewayOrders = useMemo(() => {
    return ordersList.filter(o => {
      if (gatewayMethodFilter !== "ALL") {
        const pm = (o.paymentMethod || "").toLowerCase();
        const hasWallet = (o.walletAmountUsed ?? 0) > 0;
        const hasRzp = (o.razorpayAmountPaid ?? 0) > 0 || !!o.razorpayPaymentId;
        if (gatewayMethodFilter === "RAZORPAY") {
          if (!pm.includes("razorpay") && !pm.includes("online") && !hasRzp) return false;
          if (hasWallet && hasRzp) return false;
        }
        if (gatewayMethodFilter === "WALLET") {
          if (!pm.includes("wallet") && !hasWallet) return false;
          if (hasWallet && hasRzp) return false;
        }
        if (gatewayMethodFilter === "COD") {
          if (!pm.includes("cod") && !pm.includes("cash")) return false;
        }
        if (gatewayMethodFilter === "SPLIT") {
          if (!(hasWallet && hasRzp)) return false;
        }
      }
      if (gatewaySearchQuery.trim()) {
        const q = gatewaySearchQuery.toLowerCase().trim();
        const matchId = (o.id || "").toLowerCase().includes(q);
        const matchUser = (o.customerName || "").toLowerCase().includes(q) || (o.userId || "").toLowerCase().includes(q);
        const matchTxn = (o.razorpayPaymentId || "").toLowerCase().includes(q);
        const matchMethod = (o.paymentMethod || "").toLowerCase().includes(q);
        const matchItems = (o.items || []).some((it: any) => (it.name || "").toLowerCase().includes(q) || (it.productId || "").toLowerCase().includes(q));
        return matchId || matchUser || matchTxn || matchMethod || matchItems;
      }
      return true;
    });
  }, [ordersList, gatewayMethodFilter, gatewaySearchQuery]);

  const customersList = useMemo(() => sortCustomerAccountsById(state.users || []), [state.users]);

  // Derive distinct Product Types and Brands from published product catalog for smart suggestions

  // Local UI States
  const [selectedCustomerDetails, setSelectedCustomerDetails] = useState<any | null>(null);
  const [dossierTab, setDossierTab] = useState<"details" | "wishlist" | "cart" | "orders">("details");
  const [trackedOrderId, setTrackedOrderId] = useState<string | null>(null);

  // Customers Directory Search, Filter, and Sorting State
  const [customerSearchQuery, setCustomerSearchQuery] = useState("");
  const [customerSortBy, setCustomerSortBy] = useState<string>("created-desc");
  const [customerGenderFilter, setCustomerGenderFilter] = useState<string>("all");
  const [customerStatusFilter, setCustomerStatusFilter] = useState<string>("all");
  const [customerAgeFilter, setCustomerAgeFilter] = useState<string>("all");

  // Credit Wallet Modal State
  const [creditModalCustomer, setCreditModalCustomer] = useState<any | null>(null);
  const [creditAmountInput, setCreditAmountInput] = useState<string>("");
  const [creditMessageInput, setCreditMessageInput] = useState<string>("");
  const [isSubmittingCredit, setIsSubmittingCredit] = useState<boolean>(false);

  const filteredAndSortedCustomers = useMemo(() => {
    let list = [...(state.users || [])];

    // 1. Search Query Filter (Name, Email, Phone, ID, Gender, Country, Age, Addresses)
    if (customerSearchQuery.trim()) {
      const q = customerSearchQuery.trim().toLowerCase();
      list = list.filter((c: any) => {
        const name = `${c.firstName || ""} ${c.lastName || ""}`.toLowerCase();
        const email = (c.email || "").toLowerCase();
        const phone = (c.phone || "").toLowerCase();
        const id = (c.id || "").toLowerCase();
        const gender = (c.gender || "").toLowerCase();
        const country = (c.country || "").toLowerCase();
        const ageStr = String(c.age || "");

        // Search addresses
        const rawAddrs = state.addresses[c.id] || c.addresses || [];
        const matchAddress = rawAddrs.some((a: any) => {
          if (typeof a === "string") {
            return a.toLowerCase().includes(q);
          }
          if (typeof a === "object" && a !== null) {
            const combined = [
              a.street_address,
              a.street,
              a.address,
              a.city,
              a.state,
              a.zip_code,
              a.zip,
              a.pincode,
              a.country,
              a.full_name,
              a.name,
              a.phone
            ].filter(Boolean).join(" ").toLowerCase();
            return combined.includes(q);
          }
          return false;
        });

        return (
          id.includes(q) ||
          name.includes(q) ||
          email.includes(q) ||
          phone.includes(q) ||
          gender.includes(q) ||
          country.includes(q) ||
          ageStr.includes(q) ||
          matchAddress
        );
      });
    }

    // 2. Gender Filter
    if (customerGenderFilter !== "all") {
      list = list.filter((c: any) => {
        const g = (c.gender || "").toLowerCase();
        if (customerGenderFilter === "Male") return g === "male";
        if (customerGenderFilter === "Female") return g === "female";
        if (customerGenderFilter === "Other") return g !== "male" && g !== "female" && g !== "";
        return true;
      });
    }

    // 3. Status Filter
    if (customerStatusFilter !== "all") {
      list = list.filter((c: any) => (c.status || "Active") === customerStatusFilter);
    }

    // 4. Age Filter
    if (customerAgeFilter !== "all") {
      list = list.filter((c: any) => {
        const age = Number(c.age) || 0;
        if (customerAgeFilter === "under25") return age > 0 && age < 25;
        if (customerAgeFilter === "25-35") return age >= 25 && age <= 35;
        if (customerAgeFilter === "36-50") return age >= 36 && age <= 50;
        if (customerAgeFilter === "above50") return age > 50;
        return true;
      });
    }

    // 5. Sorting
    list.sort((a: any, b: any) => {
      switch (customerSortBy) {
        case "created-desc": {
          const timeA = new Date(a.createdAt || a.registeredAt || 0).getTime() || 0;
          const timeB = new Date(b.createdAt || b.registeredAt || 0).getTime() || 0;
          if (timeB !== timeA) return timeB - timeA;
          return (b.id || "").localeCompare(a.id || "");
        }
        case "created-asc": {
          const timeA = new Date(a.createdAt || a.registeredAt || 0).getTime() || 0;
          const timeB = new Date(b.createdAt || b.registeredAt || 0).getTime() || 0;
          if (timeA !== timeB) return timeA - timeB;
          return (a.id || "").localeCompare(b.id || "");
        }
        case "name-asc": {
          const nameA = `${a.firstName || ""} ${a.lastName || ""}`.trim().toLowerCase();
          const nameB = `${b.firstName || ""} ${b.lastName || ""}`.trim().toLowerCase();
          return nameA.localeCompare(nameB);
        }
        case "name-desc": {
          const nameA = `${a.firstName || ""} ${a.lastName || ""}`.trim().toLowerCase();
          const nameB = `${b.firstName || ""} ${b.lastName || ""}`.trim().toLowerCase();
          return nameB.localeCompare(nameA);
        }
        case "wallet-desc": {
          const balA = state.wallets[a.id] ?? a.walletBalance ?? 0;
          const balB = state.wallets[b.id] ?? b.walletBalance ?? 0;
          return balB - balA;
        }
        case "wallet-asc": {
          const balA = state.wallets[a.id] ?? a.walletBalance ?? 0;
          const balB = state.wallets[b.id] ?? b.walletBalance ?? 0;
          return balA - balB;
        }
        case "orders-desc": {
          const ordA = state.orders[a.id]?.length ?? (a.orders || []).length ?? 0;
          const ordB = state.orders[b.id]?.length ?? (b.orders || []).length ?? 0;
          return ordB - ordA;
        }
        case "orders-asc": {
          const ordA = state.orders[a.id]?.length ?? (a.orders || []).length ?? 0;
          const ordB = state.orders[b.id]?.length ?? (b.orders || []).length ?? 0;
          return ordA - ordB;
        }
        case "age-asc": {
          const ageA = Number(a.age) || 0;
          const ageB = Number(b.age) || 0;
          return ageA - ageB;
        }
        case "age-desc": {
          const ageA = Number(a.age) || 0;
          const ageB = Number(b.age) || 0;
          return ageB - ageA;
        }
        default:
          return (a.id || "").localeCompare(b.id || "");
      }
    });

    return list;
  }, [
    state.users,
    state.addresses,
    state.wallets,
    state.orders,
    customerSearchQuery,
    customerGenderFilter,
    customerStatusFilter,
    customerAgeFilter,
    customerSortBy
  ]);

  const handleExportCustomersExcel = () => {
    const targetList = filteredAndSortedCustomers && filteredAndSortedCustomers.length > 0 ? filteredAndSortedCustomers : customersList;
    if (!targetList || targetList.length === 0) {
      toast.error("No customers available to export.");
      return;
    }

    const data = targetList.map((c) => {
      const rawAddrs = state.addresses[c.id] || (c as any).addresses || [];
      const formattedAddrs = rawAddrs.map((addrItem: any) => {
        if (typeof addrItem === "string") {
          const trimmed = addrItem.trim();
          if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
            try {
              const parsed = JSON.parse(trimmed);
              return parsed.address || parsed.street || parsed.fullAddress || trimmed;
            } catch {
              return trimmed;
            }
          }
          return trimmed;
        } else if (typeof addrItem === "object" && addrItem !== null) {
          return addrItem.address || addrItem.street || addrItem.fullAddress || "";
        }
        return String(addrItem || "");
      }).filter(Boolean);

      const addressStr = formattedAddrs.length > 0 ? formattedAddrs.join(" ; ") : "—";

      return {
        "ID": c.id,
        "Name": `${c.firstName || ""} ${c.lastName || ""}`.trim() || "Member",
        "Email": c.email || "",
        "Phone": getContactPhone(c.phone, state.addresses[c.id]).phone || "—",
        "Registered Date": c.registeredAt || "2026-07-13",
        "Last Login": (c as any).lastLogin || "—",
        "Gender": c.gender || "—",
        "Age": c.age || "—",
        "Date of Birth (DOB)": c.dob || "—",
        "Country": c.country || "—",
        "Wallet Balance (₹)": state.wallets[c.id] ?? 0,
        "Cart Items Count": (c.cart || []).length,
        "Wishlist Count": (state.shopWishlist[c.id] || c.wishlist || []).length,
        "Orders Count": (state.orders[c.id] || []).length,
        "Status": c.status || "Active",
        "Address": addressStr
      };
    });

    const ws = XLSX.utils.json_to_sheet(data);
    ws["!cols"] = [
      { wch: 15 },
      { wch: 25 },
      { wch: 30 },
      { wch: 18 },
      { wch: 18 },
      { wch: 20 },
      { wch: 12 },
      { wch: 8 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
      { wch: 12 },
      { wch: 60 }
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Customers Directory");
    XLSX.writeFile(wb, `customers_directory_${new Date().toISOString().slice(0, 10)}.xlsx`);
    toast.success("Customers Directory exported to Excel successfully!");
  };

  const reloadShop = useCallback(() => fetchBackendState(true), [fetchBackendState]);


  // --- Render Sections ---
  return (
    <div className="space-y-6">
      {/* Selected Customer Details Modal */}
      {selectedCustomerDetails && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="liquid-glass max-w-3xl w-full p-6 md:p-8 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
            <div className="flex justify-between items-center border-b border-white/10 pb-4">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-accent" />
                <h3 className="font-serif text-2xl">Customer details</h3>
              </div>
              <button onClick={() => setSelectedCustomerDetails(null)} className="text-muted-foreground hover:text-foreground">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Premium Tab Bar */}
            <div className="flex border-b border-white/10 gap-4 text-xs font-semibold">
              {(["details", "wishlist", "cart", "orders"] as const).map(tabKey => (
                <button
                  key={tabKey}
                  onClick={() => setDossierTab(tabKey)}
                  className={`pb-3 border-b-2 capitalize transition-colors cursor-pointer ${
                    dossierTab === tabKey ? "border-accent text-accent" : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tabKey === "orders" ? "Ordered Items" : tabKey}
                </button>
              ))}
            </div>

            {/* Dossier Tabs Content */}
            {dossierTab === "details" && (
              <div className="space-y-6 animate-in fade-in duration-200">
                <div className="grid md:grid-cols-2 gap-6 text-xs leading-relaxed">
                  <div className="space-y-3">
                    <h4 className="font-bold text-accent uppercase tracking-wider text-[10px]">Account Identity</h4>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">ID:</span><span className="col-span-2 font-mono">{selectedCustomerDetails.id}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Name:</span><span className="col-span-2 font-semibold">{selectedCustomerDetails.firstName} {selectedCustomerDetails.lastName}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Email:</span><span className="col-span-2">{selectedCustomerDetails.email}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Phone:</span><span className="col-span-2"><CustomerPhone phone={selectedCustomerDetails.phone} addresses={state.addresses[selectedCustomerDetails.id] || selectedCustomerDetails.addresses} /></span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Registered:</span><span className="col-span-2">{selectedCustomerDetails.registeredAt || "—"}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Last Login:</span><span className="col-span-2">{selectedCustomerDetails.lastLogin || "—"}</span></div>
                  </div>

                  <div className="space-y-3">
                    <h4 className="font-bold text-accent uppercase tracking-wider text-[10px]">Styling Parameters</h4>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Gender:</span><span className="col-span-2">{selectedCustomerDetails.gender || "—"}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">DOB:</span><span className="col-span-2">{selectedCustomerDetails.dob || "—"}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Country:</span><span className="col-span-2">{selectedCustomerDetails.country || "—"}</span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Status:</span><span className="col-span-2"><StatusChip status={selectedCustomerDetails.status} tone={selectedCustomerDetails.status === "Active" ? "success" : "danger"} /></span></div>
                    <div className="grid grid-cols-3 border-b border-white/5 pb-2"><span className="text-muted-foreground">Wallet:</span><span className="col-span-2 font-semibold text-accent">₹{(state.wallets[selectedCustomerDetails.id] ?? selectedCustomerDetails.walletBalance ?? 0).toLocaleString()}</span></div>
                  </div>
                </div>

                {/* Saved Shipping Destinations */}
                <div className="space-y-3 text-xs">
                  <h4 className="font-bold text-accent uppercase tracking-wider text-[10px]">Saved Shipping Destinations</h4>
                  {(() => {
                    const rawAddrs = state.addresses[selectedCustomerDetails.id] || selectedCustomerDetails.addresses || [];
                    if (!rawAddrs || rawAddrs.length === 0) {
                      return <p className="text-muted-foreground italic text-xs">No saved shipping destinations available.</p>;
                    }
                    return (
                      <div className="grid gap-3 sm:grid-cols-2">
                        {rawAddrs.map((addrItem: any, i: number) => {
                          let name = "";
                          let phone = "";
                          let fullAddress = "";

                          if (typeof addrItem === "string") {
                            const trimmed = addrItem.trim();
                            if (trimmed.startsWith("{") && trimmed.endsWith("}")) {
                              try {
                                const parsed = JSON.parse(trimmed);
                                name = parsed.full_name || parsed.name || parsed.fullName || `${selectedCustomerDetails.firstName} ${selectedCustomerDetails.lastName}`.trim();
                                phone = parsed.phone || parsed.phoneNumber || selectedCustomerDetails.phone || "No phone provided";
                                const street = parsed.street_address || parsed.street || parsed.address || "";
                                const city = parsed.city || "";
                                const stateVal = parsed.state || "";
                                const zip = parsed.zip_code || parsed.zip || parsed.pincode || "";
                                const country = parsed.country || "";
                                fullAddress = [street, city, stateVal, zip, country].filter(Boolean).join(", ") || trimmed;
                              } catch {
                                fullAddress = trimmed;
                              }
                            } else {
                              fullAddress = trimmed;
                            }
                          } else if (typeof addrItem === "object" && addrItem !== null) {
                            name = addrItem.full_name || addrItem.name || addrItem.fullName || `${selectedCustomerDetails.firstName} ${selectedCustomerDetails.lastName}`.trim();
                            phone = addrItem.phone || addrItem.phoneNumber || selectedCustomerDetails.phone || "No phone provided";
                            const street = addrItem.street_address || addrItem.street || addrItem.address || "";
                            const city = addrItem.city || "";
                            const stateVal = addrItem.state || "";
                            const zip = addrItem.zip_code || addrItem.zip || addrItem.pincode || "";
                            const country = addrItem.country || "";
                            fullAddress = [street, city, stateVal, zip, country].filter(Boolean).join(", ");
                          }

                          if (!name) name = `${selectedCustomerDetails.firstName} ${selectedCustomerDetails.lastName}`.trim() || "Customer";
                          if (!phone) phone = selectedCustomerDetails.phone || "No phone provided";
                          if (!fullAddress) fullAddress = "No address specified";

                          return (
                            <div key={i} className="p-3.5 bg-white/5 border border-white/10 rounded-2xl space-y-1 text-xs">
                              <div className="font-bold text-white text-sm">{name}</div>
                              <div className="text-accent font-mono text-xs">{phone}</div>
                              <div className="text-muted-foreground leading-relaxed font-sans pt-1">{fullAddress}</div>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })()}
                </div>
              </div>
            )}

            {dossierTab === "wishlist" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h4 className="font-bold text-accent uppercase tracking-wider text-[10px] pb-2 border-b border-white/10">Active Wishlist Items</h4>
                {(() => {
                  const rawWish = state.shopWishlist[selectedCustomerDetails.id] || state.wishlist[selectedCustomerDetails.id] || selectedCustomerDetails.wishlist || [];
                  const wishListIds: string[] = typeof rawWish === "string" ? (() => { try { return JSON.parse(rawWish); } catch(e) { return []; } })() : (Array.isArray(rawWish) ? rawWish : []);
                  if (wishListIds.length === 0) {
                    return <p className="text-xs text-muted-foreground italic">No items saved in wishlist.</p>;
                  }
                  return (
                    <div className="grid gap-3 max-h-80 overflow-y-auto pr-2">
                      {wishListIds.map(productId => {
                        const p = state.products.find(x => x.id === productId);
                        const inStock = p ? true : false;
                        return (
                          <div key={productId} className="flex items-center justify-between border-b border-white/5 pb-2 text-xs">
                            <div className="flex items-center gap-3">
                              <img src={p?.image || (p?.images && p.images[0]) || "https://images.unsplash.com/photo-1515886657613-9f3515b0c78f?w=80&h=80&fit=crop"} alt={p?.name} className="w-10 h-10 object-cover bg-white/5 rounded" />
                              <div>
                                <div className="font-semibold text-white">{p?.name || `Product #${productId}`}</div>
                                <div className="text-[10px] text-muted-foreground">{p?.house || "Maison Curation"}</div>
                              </div>
                            </div>
                            <div className="flex items-center gap-6">
                              <span className="text-muted-foreground">Added: {selectedCustomerDetails.registeredAt || "Today"}</span>
                              <span className={`font-semibold ${inStock ? "text-emerald-400" : "text-rose-400"}`}>
                                {inStock ? "In Stock" : "Unavailable"}
                              </span>
                              <span className="font-serif font-bold text-accent">{p?.price || "—"}</span>
                              <Link to="/product/$productId" params={{ productId: getProductSlug(p || { id: productId }) }} className="text-[10px] uppercase font-bold text-accent border border-accent/30 hover:border-accent px-3 py-1 rounded-full">
                                View Product
                              </Link>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {dossierTab === "cart" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h4 className="font-bold text-accent uppercase tracking-wider text-[10px] pb-2 border-b border-white/10">Current Shopping Cart</h4>
                {(() => {
                  const rawCart = (selectedCustomerDetails.id === state.user?.id ? state.shopCart : null) || selectedCustomerDetails.cart;
                  const cartList: any[] = typeof rawCart === "string" ? (() => { try { return JSON.parse(rawCart); } catch(e) { return []; } })() : (Array.isArray(rawCart) ? rawCart : []);
                  if (cartList.length === 0) {
                    return <p className="text-xs text-muted-foreground italic">Shopping cart is empty.</p>;
                  }
                  return (
                    <div className="space-y-3 max-h-80 overflow-y-auto pr-2">
                      {cartList.map((item: any, i: number) => {
                        const itemPrice = Number(String(item.price).replace(/[^0-9.]/g, "")) || 0;
                        const totalAmount = itemPrice * (item.qty || 1);
                        return (
                          <div key={i} className="flex items-center justify-between border-b border-white/5 pb-2 text-xs">
                            <div className="flex items-center gap-3">
                              <img src={item.image || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800"} alt={item.name} className="w-10 h-10 object-cover bg-white/5 rounded" />
                              <div>
                                <div className="font-semibold text-white">{item.name}</div>
                                <div className="text-[10px] text-muted-foreground">
                                  Size: {item.selectedSize || "M"} · House: {item.house || "Maison"}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-6">
                              <span className="text-muted-foreground">Qty: {item.qty || 1}</span>
                              <span className="font-serif text-muted-foreground">{item.price}</span>
                              <span className="font-serif font-bold text-accent">₹{totalAmount.toLocaleString()}</span>
                              {item.productId ? (
                                <Link to="/product/$productId" params={{ productId: getProductSlug({ id: item.productId, name: item.name }) }} className="text-[10px] uppercase font-bold text-accent border border-accent/30 hover:border-accent px-3 py-1 rounded-full">
                                  View Product
                                </Link>
                              ) : null}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            )}

            {dossierTab === "orders" && (
              <div className="space-y-4 animate-in fade-in duration-200">
                <h4 className="font-bold text-accent uppercase tracking-wider text-[10px] pb-2 border-b border-white/10">Ordered Items Curation</h4>
                {(() => {
                  const customerOrders = state.orders[selectedCustomerDetails.id] || (Object.values(state.orders).flat().filter((o: any) => o.userId === selectedCustomerDetails.id || o.userId === selectedCustomerDetails.email)) || [];
                  if (customerOrders.length === 0) {
                    return <p className="text-xs text-muted-foreground italic">No orders placed yet.</p>;
                  }
                  return (
                    <div className="space-y-4 max-h-80 overflow-y-auto pr-2 divide-y divide-white/5">
                      {customerOrders.map((ord: any) => (
                        <div key={ord.id} className="pt-3 first:pt-0 space-y-2 text-xs">
                          <div className="flex justify-between items-center border-b border-white/5 pb-2">
                            <div>
                              <span className="font-bold font-mono text-white">{ord.id}</span>
                              <span className="text-[10px] text-muted-foreground ml-3">{formatOrderDateTime(ord.date)}</span>
                            </div>
                            <div className="flex gap-2">
                              <StatusChip status={ord.status} tone={ord.status === "Delivered" ? "success" : ord.status === "Processing" ? "warn" : ord.status === "Cancelled" ? "danger" : "accent"} />
                              <StatusChip status={ord.paymentStatus} tone={ord.paymentStatus === "Paid" ? "success" : "warn"} />
                            </div>
                          </div>
                          <div className="space-y-2">
                            {(ord.items || []).map((item: any, idx: number) => {
                              const priceVal = Number(String(item.price).replace(/[^0-9.]/g, "")) || 0;
                              return (
                                <div key={idx} className="flex justify-between items-center">
                                  <div className="flex items-center gap-2">
                                    <img src={item.image || "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=800"} alt={item.name} className="w-8 h-8 object-cover rounded bg-white/5" />
                                    <div>
                                      <div className="font-medium text-white">{item.name}</div>
                                      <div className="text-[10px] text-muted-foreground">Size: {item.selectedSize || "—"} · Qty: {item.qty}</div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-4">
                                    <span className="font-serif font-bold text-accent">₹{(priceVal * item.qty).toLocaleString()}</span>
                                    {item.productId ? (
                                      <Link to="/product/$productId" params={{ productId: getProductSlug({ id: item.productId, name: item.name }) }} className="text-[9px] uppercase font-bold text-accent/80 hover:text-accent">
                                        View
                                      </Link>
                                    ) : null}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                          <div className="text-[10px] text-muted-foreground bg-white/5 p-2 rounded">
                            <div><span className="font-semibold text-white">Shipping Address:</span> {ord.address}</div>
                            <div className="mt-1">
                              <span className="font-semibold text-white">Tracking Details:</span>{" "}
                              {ord.trackingNumber || ord.awbCode ? (
                                <span className="text-accent font-mono font-bold">
                                  {ord.trackingNumber || ord.awbCode} ({ord.courierPartner || "Shiprocket Partner"})
                                </span>
                              ) : (
                                <span className="text-muted-foreground italic">Pending courier allocation</span>
                              )}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            )}

            <div className="flex flex-wrap justify-between items-center gap-3 pt-4 border-t border-white/10">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreditModalCustomer(selectedCustomerDetails);
                    setCreditAmountInput("");
                    setCreditMessageInput("");
                  }}
                  className="editorial-label bg-accent/20 hover:bg-accent/30 text-accent border border-accent/40 px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <IndianRupee className="w-3.5 h-3.5" /> Credit Wallet
                </button>

                {selectedCustomerDetails.status === "Active" ? (
                  <button
                    type="button"
                    onClick={() => {
                      suspendCustomer(selectedCustomerDetails.id);
                      setSelectedCustomerDetails((prev: any) => ({ ...prev, status: "Suspended" }));
                      toast.warning(`Account of ${selectedCustomerDetails.firstName} suspended. Active sessions logged out.`);
                    }}
                    className="editorial-label bg-rose-500/20 hover:bg-rose-500/30 text-rose-400 border border-rose-500/30 px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" /> Suspend Account
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      reactivateCustomer(selectedCustomerDetails.id);
                      setSelectedCustomerDetails((prev: any) => ({ ...prev, status: "Active" }));
                      toast.success(`Account of ${selectedCustomerDetails.firstName} reactivated.`);
                    }}
                    className="editorial-label bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-400 border border-emerald-500/30 px-3 py-1.5 rounded-full text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Reactivate Account
                  </button>
                )}
              </div>
              <AdminButton variant="outline" onClick={() => setSelectedCustomerDetails(null)}>Close dossier</AdminButton>
            </div>
          </div>
        </div>
      )}

      {/* Dedicated Credit Wallet Popup Modal */}
      {creditModalCustomer && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/75 backdrop-blur-md animate-in fade-in duration-200">
          <div className="liquid-glass bg-background/95 border border-accent/30 max-w-lg w-full p-6 sm:p-7 space-y-5 shadow-2xl rounded-3xl animate-in zoom-in-95 duration-200 text-foreground">
            {/* Header */}
            <div className="flex justify-between items-start border-b border-black/10 dark:border-white/10 pb-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-accent/15 border border-accent/30 flex items-center justify-center text-accent">
                  <IndianRupee className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-serif text-xl font-bold">Credit ReeVibes Wallet</h3>
                  <p className="text-xs text-muted-foreground">Add funds & trigger an instant in-app account notification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!isSubmittingCredit) {
                    setCreditModalCustomer(null);
                  }
                }}
                className="text-muted-foreground hover:text-foreground p-1 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Target User Info Card */}
            <div className="flex items-center justify-between p-3.5 rounded-2xl bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={creditModalCustomer.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent((creditModalCustomer.firstName || "") + (creditModalCustomer.lastName || ""))}`}
                  alt=""
                  className="w-10 h-10 rounded-full border border-white/20 object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-foreground truncate">
                    {creditModalCustomer.firstName} {creditModalCustomer.lastName}
                  </div>
                  <div className="text-[11px] text-muted-foreground font-mono flex items-center gap-2 truncate">
                    <span className="text-accent">{creditModalCustomer.id}</span>
                    <span>•</span>
                    <span className="truncate">{creditModalCustomer.email}</span>
                  </div>
                </div>
              </div>
              <div className="text-right shrink-0 ml-3">
                <span className="text-[10px] text-muted-foreground block uppercase font-bold tracking-wider">Current Balance</span>
                <span className="font-serif font-bold text-accent text-sm">
                  ₹{(state.wallets[creditModalCustomer.id] ?? creditModalCustomer.walletBalance ?? 0).toLocaleString()}
                </span>
              </div>
            </div>

            {/* Credit Amount Input */}
            <div className="space-y-2">
              <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">
                Amount to Credit (₹) <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground font-bold font-serif text-lg">
                  ₹
                </div>
                <input
                  type="number"
                  min="1"
                  step="1"
                  placeholder="e.g. 500"
                  value={creditAmountInput}
                  onChange={(e) => setCreditAmountInput(e.target.value)}
                  className="w-full pl-8 pr-4 py-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-surface text-foreground font-serif text-lg font-bold focus:outline-none focus:border-accent"
                />
              </div>

              {/* Quick Presets */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                {[100, 250, 500, 1000, 2000, 5000].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setCreditAmountInput(String(preset))}
                    className={`px-2.5 py-1 text-[11px] rounded-lg border font-mono font-semibold transition-colors cursor-pointer ${
                      creditAmountInput === String(preset)
                        ? "bg-accent text-black border-accent font-bold shadow-sm"
                        : "bg-black/5 dark:bg-white/5 border-black/10 dark:border-white/10 hover:border-accent/40 text-foreground/80"
                    }`}
                  >
                    +₹{preset.toLocaleString()}
                  </button>
                ))}
              </div>
            </div>

            {/* Custom Notification Message */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                  Notification Message to User
                </label>
                <span className="text-[10px] text-muted-foreground italic">Optional</span>
              </div>
              <textarea
                rows={3}
                placeholder="e.g. Complimentary festive shopping credits from ReeVibes Atelier!"
                value={creditMessageInput}
                onChange={(e) => setCreditMessageInput(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-black/15 dark:border-white/15 bg-surface text-foreground text-xs leading-relaxed focus:outline-none focus:border-accent placeholder:text-muted-foreground/60 resize-none"
              />
              <p className="text-[11px] text-muted-foreground leading-normal">
                {creditMessageInput.trim() ? (
                  <span className="text-accent flex items-center gap-1 font-medium">
                    ✓ Custom message will be delivered to the user's notification inbox.
                  </span>
                ) : (
                  <span>
                    If left blank, default notification will be sent:{" "}
                    <em className="text-foreground/90 font-medium">
                      "ReeVibes Wallet: ₹{Number(creditAmountInput) > 0 ? Number(creditAmountInput).toLocaleString() : "X"} has been credited to your wallet."
                    </em>
                  </span>
                )}
              </p>
            </div>

            {/* Live In-App Notification Preview */}
            <div className="rounded-2xl p-3.5 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 space-y-2">
              <span className="text-[10px] uppercase font-bold tracking-widest text-muted-foreground flex items-center gap-1.5">
                <Bell className="w-3 h-3 text-accent" /> Customer Notification Preview
              </span>
              <div className="p-3 rounded-xl bg-surface border border-accent/20 flex items-start gap-3 text-xs shadow-inner">
                <div className="w-7 h-7 rounded-full bg-accent/15 flex items-center justify-center text-accent shrink-0 mt-0.5">
                  <Wallet className="w-3.5 h-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-semibold text-foreground text-xs">Wallet Credited</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 leading-snug break-words">
                    {creditMessageInput.trim() || `ReeVibes Wallet: ₹${Number(creditAmountInput) > 0 ? Number(creditAmountInput).toLocaleString() : "0"} has been credited to your wallet.`}
                  </div>
                  <div className="text-[9px] text-accent mt-1">Just now • Unread</div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center justify-end gap-3 pt-2 border-t border-black/10 dark:border-white/10">
              <AdminButton
                variant="outline"
                onClick={() => {
                  if (!isSubmittingCredit) {
                    setCreditModalCustomer(null);
                  }
                }}
                disabled={isSubmittingCredit}
              >
                Cancel
              </AdminButton>
              <button
                type="button"
                disabled={isSubmittingCredit || !creditAmountInput || isNaN(Number(creditAmountInput)) || Number(creditAmountInput) <= 0}
                onClick={async () => {
                  const num = Number(creditAmountInput);
                  if (isNaN(num) || num <= 0) {
                    toast.error("Please enter a valid credit amount greater than 0.");
                    return;
                  }
                  setIsSubmittingCredit(true);
                  try {
                    const targetUserId = creditModalCustomer.id;
                    const msg = creditMessageInput.trim();
                    await addWalletCredit(targetUserId, num, msg);

                    // Update local state if customer dossier is open
                    if (selectedCustomerDetails && selectedCustomerDetails.id === targetUserId) {
                      const prev = state.wallets[targetUserId] ?? selectedCustomerDetails.walletBalance ?? 0;
                      setSelectedCustomerDetails((prevObj: any) => ({
                        ...prevObj,
                        walletBalance: prev + num
                      }));
                    }

                    toast.success(`₹${num.toLocaleString()} credited to ${creditModalCustomer.firstName || "Customer"}'s wallet with notification!`);
                    setCreditModalCustomer(null);
                    setCreditAmountInput("");
                    setCreditMessageInput("");
                  } catch (err) {
                    console.error(err);
                    toast.error("Failed to credit wallet. Please try again.");
                  } finally {
                    setIsSubmittingCredit(false);
                  }
                }}
                className="editorial-label bg-accent hover:bg-accent/90 text-black px-5 py-2.5 rounded-full text-xs font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSubmittingCredit ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Crediting Wallet...
                  </>
                ) : (
                  <>
                    <Check className="w-3.5 h-3.5" /> Confirm & Credit Wallet
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* RAZORPAY EVENT INSPECT MODAL */}
      {selectedRzpEvent && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-surface border border-border-subtle rounded-3xl max-w-2xl w-full max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="p-6 border-b border-border-subtle flex justify-between items-center bg-surface-2">
              <div className="flex items-center gap-3">
                <CreditCard className="w-5 h-5 text-accent" />
                <div>
                  <h3 className="font-serif text-lg text-foreground font-bold">
                    Razorpay Webhook Event Dossier
                  </h3>
                  <div className="text-xs font-mono text-muted-foreground flex items-center gap-2 mt-0.5">
                    <span className="text-emerald-400 font-bold">{selectedRzpEvent.event_type}</span>
                    &bull;
                    <span>{selectedRzpEvent.entity_id || selectedRzpEvent.id}</span>
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedRzpEvent(null)}
                className="text-muted-foreground hover:text-white p-1 rounded-lg hover:bg-white/10"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 overflow-y-auto space-y-4 text-xs font-sans">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-black/30 p-3.5 rounded-xl border border-white/5">
                <div>
                  <div className="text-[10px] uppercase font-mono text-muted-foreground">Amount</div>
                  <div className="font-mono text-sm font-bold text-accent mt-0.5">
                    {selectedRzpEvent.amount ? `₹${selectedRzpEvent.amount.toLocaleString()}` : "N/A"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-mono text-muted-foreground">Status</div>
                  <div className="font-mono text-xs font-bold text-foreground mt-0.5 uppercase">
                    {selectedRzpEvent.status || "RECEIVED"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-mono text-muted-foreground">Signature</div>
                  <div className="font-mono text-xs font-bold text-emerald-400 mt-0.5">
                    {selectedRzpEvent.signature_valid ? "HMAC Valid" : "Unverified"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase font-mono text-muted-foreground">Timestamp</div>
                  <div className="font-mono text-xs text-muted-foreground mt-0.5">
                    {formatOrderDateTime(selectedRzpEvent.created_at)}
                  </div>
                </div>
              </div>

              {selectedRzpEvent.error_description && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-rose-300">
                  <span className="font-bold uppercase text-[10px] block mb-1">Error / Failure Notification</span>
                  {selectedRzpEvent.error_code && <span className="font-mono font-bold mr-2">[{selectedRzpEvent.error_code}]</span>}
                  {selectedRzpEvent.error_description}
                </div>
              )}

              <div>
                <div className="flex justify-between items-center mb-1.5">
                  <span className="text-[10px] uppercase font-mono tracking-wider text-muted-foreground font-bold flex items-center gap-1.5">
                    <Terminal className="w-3.5 h-3.5 text-accent" /> Raw JSON Payload
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(JSON.stringify(selectedRzpEvent.payload_json || selectedRzpEvent, null, 2));
                      toast.success("JSON copied to clipboard!");
                    }}
                    className="text-accent hover:text-white text-[11px] flex items-center gap-1"
                  >
                    <Copy className="w-3 h-3" /> Copy JSON
                  </button>
                </div>
                <pre className="bg-black/60 p-4 rounded-xl border border-white/10 font-mono text-[11px] text-foreground/90 overflow-x-auto max-h-64 leading-relaxed">
                  {JSON.stringify(selectedRzpEvent.payload_json || selectedRzpEvent, null, 2)}
                </pre>
              </div>
            </div>

            <div className="p-4 border-t border-border-subtle bg-surface-2 flex justify-end gap-2">
              <AdminButton variant="outline" onClick={() => setSelectedRzpEvent(null)}>Close Dossier</AdminButton>
            </div>
          </div>
        </div>
      )}

      {tab === "overview" && (
        <OverviewPanel attention={attentionItems} orders={ordersList} returns={returnsList} customers={customersList} products={productsList} onRefresh={reloadShop} />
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

      {tab === "products" && (
        <ProductsPanel products={productsList} createProduct={createProduct} updateProduct={updateProduct} deleteProduct={deleteProduct} />
      )}

      {/* 3.5 STOCK */}
      {tab === "stock" && <StockTable products={productsList} lowStockLimit={lowStockLimit} initialFilter={show} onSaved={applySavedStock} />}

      {/* 4. ORDERS */}
      {tab === "orders" && <OrdersPanel orders={ordersList} initialOrderId={trackedOrderId} initialStage={show} onSaved={applySavedOrder} />}

      {/* 5. RETURNS & REFUNDS */}
      {tab === "returns" && <ReturnsPanel initialStage={show} returns={returnsList} orders={ordersList} onSaved={applySavedReturn} />}

      {/* 5.5 PAYMENT GATEWAY & WEBHOOK MONITOR */}
      {tab === "gateways" && (
        <div className="space-y-6 animate-in fade-in duration-200">
          <div className="flex flex-wrap items-center gap-2">
            <p className="mr-auto text-sm text-muted-foreground">Payments, refunds and payouts reported by Razorpay.</p>
            <ActionButton
              variant="ghost"
              onClick={() => {
                void navigator.clipboard.writeText(RAZORPAY_WEBHOOK_URL).then(() => toast.success("Webhook address copied. Paste it in Razorpay under Settings, Webhooks."));
              }}
            >
              Copy webhook address
            </ActionButton>
            <ActionButton isBusy={loadingRzpEvents} onClick={() => void loadGatewayEvents()}>Refresh</ActionButton>
          </div>

          {/* Active Downtime Notification Banner (if any bank downtime is open) */}
          {isDowntimeActive && (
            <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 flex items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0" />
                <div>
                  <div className="text-sm font-bold text-amber-300">Some bank payments may fail right now</div>
                  <div className="text-xs text-amber-200/80">
                    Razorpay reports a problem at one of its banks. Shoppers can still pay another way.
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* 5 KPI Stat Metric Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <AdminCard className="p-4">
              <div className="editorial-label text-muted-foreground flex items-center justify-between">
                <span>Razorpay messages</span>
                <Activity className="w-3.5 h-3.5 text-accent" />
              </div>
              <div className="font-serif text-3xl mt-2">{rzpEvents.length}</div>
              <div className="text-[11px] text-muted-foreground mt-1">messages from Razorpay</div>
            </AdminCard>

            <AdminCard className="p-4">
              <div className="editorial-label text-muted-foreground flex items-center justify-between">
                <span>Money received</span>
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              </div>
              <div className="font-serif text-3xl mt-2">
                ₹{paymentTotals.captured.amount.toLocaleString()}
              </div>
              <div className="text-[11px] text-muted-foreground mt-1">
                {paymentTotals.captured.count} payments captured
              </div>
            </AdminCard>

            <AdminCard className="p-4">
              <div className="editorial-label text-muted-foreground flex items-center justify-between">
                <span>Refunded</span>
                <RefreshCw className="w-3.5 h-3.5 text-purple-400" />
              </div>
              <div className="font-serif text-3xl mt-2">
                ₹{paymentTotals.refunded.amount.toLocaleString()}
              </div>
              <div className="text-[11px] text-purple-400 mt-1 font-mono">
                {paymentTotals.refunded.count} refunds completed
              </div>
            </AdminCard>

            <AdminCard className="p-4">
              <div className="editorial-label text-muted-foreground flex items-center justify-between">
                <span>Disputes</span>
                <ShieldAlert className="w-3.5 h-3.5 text-rose-400" />
              </div>
              <div className="font-serif text-3xl mt-2">
                {paymentTotals.disputes.count}
              </div>
              <div className="text-[11px] text-rose-400 mt-1 font-mono">
                ₹{paymentTotals.disputes.amount.toLocaleString()} in dispute
              </div>
            </AdminCard>

            <AdminCard className="p-4">
              <div className="editorial-label text-muted-foreground flex items-center justify-between">
                <span>Paid to your bank</span>
                <Banknote className="w-3.5 h-3.5 text-sky-400" />
              </div>
              <div className="font-serif text-3xl mt-2">
                ₹{paymentTotals.settlements.amount.toLocaleString()}
              </div>
              <div className="text-[11px] text-sky-400 mt-1 font-mono">
                {paymentTotals.settlements.count} payouts processed
              </div>
            </AdminCard>
          </div>

          {/* Sub Navigation: User Purchases & Payment Breakdown vs. Razorpay messages */}
          <div className="flex items-center gap-2 border-b border-border-subtle pb-3">
            <button
              type="button"
              onClick={() => setGatewaySubTab("orders")}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
                gatewaySubTab === "orders"
                  ? "bg-accent text-white shadow-lg shadow-accent/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
              )}
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              Payments by order
              <span className="bg-white/20 px-1.5 py-0.2 rounded-full text-[10px]">
                {ordersList.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setGatewaySubTab("webhooks")}
              className={cn(
                "px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-2",
                gatewaySubTab === "webhooks"
                  ? "bg-accent text-white shadow-lg shadow-accent/20"
                  : "text-muted-foreground hover:text-foreground hover:bg-white/5"
              )}
            >
              <Activity className="w-3.5 h-3.5" />
              Razorpay Webhook Stream
              <span className="bg-white/20 px-1.5 py-0.2 rounded-full text-[10px]">
                {rzpEvents.length}
              </span>
            </button>
          </div>

          {/* VIEW 1: USER PURCHASES & PAYMENT TRANSACTIONS BREAKDOWN */}
          {gatewaySubTab === "orders" && (
            <div className="space-y-4">
              {/* Filter Bar & Search */}
              <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-surface border border-border-subtle p-3 rounded-2xl">
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
                  {[
                    { id: "ALL", label: "All Payment Methods" },
                    { id: "RAZORPAY", label: "Razorpay Online" },
                    { id: "WALLET", label: "ReeVibes Wallet" },
                    { id: "SPLIT", label: "Split (Wallet + Razorpay)" },
                    { id: "COD", label: "Cash on Delivery" },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setGatewayMethodFilter(m.id)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer text-xs",
                        gatewayMethodFilter === m.id
                          ? "bg-accent text-white font-bold"
                          : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                      )}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>

                <div className="relative w-full md:w-80">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search Order ID, Customer, Pay ID, Product..."
                    value={gatewaySearchQuery}
                    onChange={e => setGatewaySearchQuery(e.target.value)}
                    className="w-full bg-surface-2 border border-border-subtle rounded-xl pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Transactions Table */}
              <AdminCard className="p-0 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle bg-white/[0.02] text-muted-foreground text-[11px] uppercase tracking-widest font-mono">
                        <th className="py-3 px-4">Order ID & Date</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Ordered Products</th>
                        <th className="py-3 px-4">Transaction ID</th>
                        <th className="py-3 px-4">Payment Method Breakdown</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border-subtle text-xs">
                      {filteredGatewayOrders.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-12 text-center text-muted-foreground italic">
                            No purchases found matching the selected filter.
                          </td>
                        </tr>
                      ) : (
                        filteredGatewayOrders.map(ord => {
                          const itemsList = ord.items;
                          const u = state.users.find(usr => usr.id === ord.userId);
                          const customerName = [u?.firstName, u?.lastName].filter(Boolean).join(" ") || ord.customerName || "Customer";
                          const isSplit = ((ord.walletAmountUsed ?? 0) > 0) && (((ord.razorpayAmountPaid ?? 0) > 0) || !!ord.razorpayPaymentId);
                          const isCod = (ord.paymentMethod || "").toLowerCase().includes("cod") || (ord.paymentMethod || "").toLowerCase().includes("cash");
                          const isWallet = (ord.paymentMethod || "").toLowerCase().includes("wallet") && !isSplit;

                          const txnId = ord.razorpayPaymentId
                            ? ord.razorpayPaymentId
                            : isWallet
                            ? `WLT-${ord.id}`
                            : isCod
                            ? `COD-${ord.id}`
                            : "N/A";

                          return (
                            <tr key={ord.id} className="hover:bg-white/[0.02] transition-colors">
                              {/* Order ID & Date */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedGatewayOrder(ord)}
                                  className="font-mono text-xs font-bold text-accent hover:underline cursor-pointer block"
                                >
                                  {ord.id}
                                </button>
                                <div className="text-[10px] text-muted-foreground mt-0.5">
                                  {formatOrderDateTime(ord.date)}
                                </div>
                              </td>

                              {/* Customer */}
                              <td className="py-3 px-4">
                                <div className="font-semibold text-white">{customerName}</div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (u) {
                                      setSelectedCustomerDetails(u);
                                      setDossierTab("details");
                                    } else {
                                      toast.info(`Customer ID: ${ord.userId}`);
                                    }
                                  }}
                                  className="inline-flex items-center gap-1 font-mono text-[10px] text-accent hover:underline cursor-pointer"
                                >
                                  <User className="w-2.5 h-2.5" />
                                  {ord.userId}
                                </button>
                              </td>

                              {/* Ordered Products (with images, names, sizes, qty) */}
                              <td className="py-3 px-4 max-w-xs">
                                {itemsList.length === 0 ? (
                                  <span className="text-muted-foreground italic">Fashion Item</span>
                                ) : (
                                  <div className="space-y-1.5">
                                    {itemsList.slice(0, 2).map((it: any, idx: number) => {
                                      const liveProd = state.products.find((p: any) => p.id === it.productId || p.sku === it.sku) || it;
                                      const prodImg = liveProd.image || it.image;
                                      return (
                                        <div key={idx} className="flex items-center gap-2">
                                          {prodImg ? (
                                            <img src={prodImg} alt="" className="w-7 h-7 rounded object-cover border border-white/10 shrink-0" />
                                          ) : (
                                            <div className="w-7 h-7 rounded bg-white/5 border border-white/10 flex items-center justify-center text-accent shrink-0">
                                              <Package className="w-3.5 h-3.5" />
                                            </div>
                                          )}
                                          <div className="min-w-0">
                                            <div className="truncate font-medium text-white text-[11px] max-w-[180px]">
                                              {it.name || "Product"}
                                            </div>
                                            <div className="text-[10px] text-muted-foreground flex items-center gap-1">
                                              <span className="bg-white/5 px-1 rounded border border-white/10">{it.selectedSize || "M"}</span>
                                              <span>Qty: <strong className="text-foreground">{it.qty || 1}</strong></span>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                    {itemsList.length > 2 && (
                                      <div className="text-[10px] text-accent font-semibold">
                                        +{itemsList.length - 2} more item(s)
                                      </div>
                                    )}
                                  </div>
                                )}
                              </td>

                              {/* Transaction ID */}
                              <td className="py-3 px-4 font-mono text-[11px] whitespace-nowrap">
                                <div className="flex items-center gap-1.5">
                                  <span className={cn(
                                    "font-bold",
                                    ord.razorpayPaymentId ? "text-accent" : isWallet ? "text-purple-300" : "text-amber-300"
                                  )}>
                                    {txnId}
                                  </span>
                                  {txnId !== "N/A" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(txnId);
                                        toast.success(`Transaction ID copied: ${txnId}`);
                                      }}
                                      className="text-muted-foreground hover:text-accent p-0.5 cursor-pointer"
                                      title="Copy Transaction ID"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>

                              {/* Payment Method Breakdown */}
                              <td className="py-3 px-4">
                                {isSplit ? (
                                  <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold bg-accent/15 text-accent border border-accent/30 inline-flex items-center gap-1.5">
                                    <Layers3 className="w-3 h-3" />
                                    Split: ₹{(ord.walletAmountUsed ?? 0).toLocaleString()} Wlt + ₹{(ord.razorpayAmountPaid ?? 0).toLocaleString()} Rzp
                                  </span>
                                ) : isCod ? (
                                  <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold bg-amber-500/10 text-amber-300 border border-amber-500/20 inline-flex items-center gap-1.5">
                                    <Banknote className="w-3 h-3" /> COD · Cash on Delivery
                                  </span>
                                ) : isWallet ? (
                                  <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold bg-purple-500/10 text-purple-300 border border-purple-500/20 inline-flex items-center gap-1.5">
                                    <Wallet className="w-3 h-3" /> 100% ReeVibes Wallet
                                  </span>
                                ) : (
                                  <span className="px-2.5 py-1 rounded-md text-[10px] uppercase font-bold bg-sky-500/10 text-sky-300 border border-sky-500/20 inline-flex items-center gap-1.5">
                                    <CreditCard className="w-3 h-3" /> 100% Razorpay Online
                                  </span>
                                )}
                              </td>

                              {/* Amount */}
                              <td className="py-3 px-4 font-serif font-bold text-accent whitespace-nowrap">
                                ₹{(ord.total || 0).toLocaleString()}
                              </td>

                              {/* Status */}
                              <td className="py-3 px-4 whitespace-nowrap">
                                <span className={cn(
                                  "text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold border",
                                  (ord.paymentStatus || "").toLowerCase() === "paid"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : (ord.paymentStatus || "").toLowerCase() === "refunded"
                                    ? "bg-purple-500/10 text-purple-400 border-purple-500/20"
                                    : "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                )}>
                                  {ord.paymentStatus || "Paid"}
                                </span>
                              </td>

                              {/* Actions */}
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedGatewayOrder(ord)}
                                  className="bg-accent/15 hover:bg-accent text-accent hover:text-white px-2.5 py-1 rounded text-[10px] font-bold uppercase transition-colors cursor-pointer"
                                >
                                  Inspect Details
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </AdminCard>
            </div>
          )}

          {/* VIEW 2: RAZORPAY WEBHOOK STREAM */}
          {gatewaySubTab === "webhooks" && (
            <div className="space-y-4">
              {/* Filter Bar & Search */}
              <div className="flex flex-col md:flex-row justify-between items-stretch md:items-center gap-4 bg-surface border border-border-subtle p-3 rounded-2xl">
                {/* Category Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 text-xs">
                  {[
                    { id: "ALL", label: "All Events" },
                    { id: "PAYMENTS", label: "Payments" },
                    { id: "REFUNDS", label: "Refunds" },
                    { id: "DISPUTES", label: "Disputes" },
                    { id: "DOWNTIMES", label: "Downtimes" },
                    { id: "ORDERS", label: "Orders" },
                    { id: "SETTLEMENTS", label: "Settlements" },
                    { id: "INVOICES", label: "Invoices" },
                    { id: "SUBSCRIPTIONS", label: "Subscriptions" },
                    { id: "LINKS_ENGAGE", label: "Links & Engage" },
                  ].map(cat => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setRzpCategoryFilter(cat.id as EventCategory)}
                      className={cn(
                        "px-3 py-1.5 rounded-lg font-medium whitespace-nowrap transition-colors cursor-pointer text-xs",
                        rzpCategoryFilter === cat.id
                          ? "bg-accent text-white font-bold"
                          : "text-muted-foreground hover:text-foreground hover:bg-white/5"
                      )}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                {/* Search Input */}
                <div className="relative w-full md:w-72">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder="Search Event, Pay ID, Email..."
                    value={rzpSearchQuery}
                    onChange={e => setRzpSearchQuery(e.target.value)}
                    className="w-full bg-surface-2 border border-border-subtle rounded-xl pl-9 pr-3 py-1.5 text-xs text-foreground placeholder:text-muted-foreground outline-none focus:border-accent"
                  />
                </div>
              </div>

              {/* Events Stream Table */}
              <AdminCard className="p-0 overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-border-subtle bg-white/[0.02] text-muted-foreground text-[11px] uppercase tracking-widest font-mono">
                        <th className="py-3 px-4">Event Type</th>
                        <th className="py-3 px-4">Entity ID</th>
                        <th className="py-3 px-4">Customer</th>
                        <th className="py-3 px-4">Amount</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4">Time</th>
                        <th className="py-3 px-4 text-right">Inspect</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y border-subtle text-xs">
                      {filteredRzpEvents.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-12 text-center text-muted-foreground">
                            <Activity className="w-8 h-8 mx-auto mb-2 opacity-30 animate-pulse" />
                            <div>No webhook events found matching the filter criteria.</div>
                            <div className="text-[11px] text-muted-foreground/70 mt-1">
                              Razorpay sends an event here for every payment and refund.
                            </div>
                          </td>
                        </tr>
                      ) : (
                        filteredRzpEvents.map(evt => {
                          const isDispute = evt.event_type.includes("dispute");
                          const isDowntime = evt.event_type.includes("downtime");
                          const isRefund = evt.event_type.startsWith("refund.");
                          const isSettlement = evt.event_type.startsWith("settlement.");

                          return (
                            <tr key={evt.id} className="hover:bg-white/[0.02] transition-colors">
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-2">
                                  <span className={cn(
                                    "w-2 h-2 rounded-full",
                                    isDispute ? "bg-rose-500" :
                                    isDowntime ? "bg-amber-500" :
                                    isRefund ? "bg-purple-400" :
                                    isSettlement ? "bg-sky-400" :
                                    evt.event_type.includes("failed") ? "bg-rose-400" :
                                    "bg-emerald-400"
                                  )} />
                                  <span className="font-mono text-xs font-semibold text-foreground">
                                    {evt.event_type}
                                  </span>
                                </div>
                                {evt.error_description && (
                                  <div className="text-[10px] text-rose-400 truncate max-w-xs mt-0.5">
                                    {evt.error_description}
                                  </div>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono text-[11px] text-muted-foreground">
                                <div className="flex items-center gap-1">
                                  <span>{evt.entity_id || evt.event_id || "N/A"}</span>
                                  {evt.entity_id && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(evt.entity_id!);
                                        toast.success("Entity ID copied!");
                                      }}
                                      className="text-muted-foreground hover:text-accent p-0.5 cursor-pointer"
                                      title="Copy Entity ID"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              </td>
                              <td className="py-3 px-4">
                                <div className="text-foreground">{evt.customer_email || "System/Merchant"}</div>
                                {evt.customer_contact && (
                                  <div className="text-[10px] text-muted-foreground font-mono">{evt.customer_contact}</div>
                                )}
                              </td>
                              <td className="py-3 px-4 font-mono font-semibold">
                                {evt.amount && evt.amount > 0 ? `₹${evt.amount.toLocaleString()}` : "—"}
                              </td>
                              <td className="py-3 px-4">
                                <span className={cn(
                                  "text-[10px] font-mono uppercase px-2 py-0.5 rounded font-bold border",
                                  evt.status === "captured" || evt.status === "processed" || evt.status === "paid"
                                    ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/20"
                                    : evt.status === "failed"
                                    ? "bg-rose-500/10 text-rose-400 border-rose-500/20"
                                    : evt.status === "under_review" || evt.status === "action_required"
                                    ? "bg-amber-500/10 text-amber-400 border-amber-500/20"
                                    : "bg-white/5 text-muted-foreground border-white/10"
                                )}>
                                  {evt.status || "logged"}
                                </span>
                              </td>
                              <td className="py-3 px-4 text-muted-foreground text-[11px] whitespace-nowrap">
                                {formatOrderDateTime(evt.created_at)}
                              </td>
                              <td className="py-3 px-4 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => setSelectedRzpEvent(evt)}
                                  className="bg-accent/15 hover:bg-accent text-accent hover:text-white px-2.5 py-1 rounded text-[10px] font-bold uppercase transition-colors cursor-pointer"
                                >
                                  Inspect
                                </button>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </AdminCard>
            </div>
          )}

          {/* INSPECTION MODAL FOR USER ORDER & TRANSACTION DETAILS */}
          {selectedGatewayOrder && (() => {
            const ord = selectedGatewayOrder;
            const u = state.users.find(usr => usr.id === ord.userId);
            const customerName = [u?.firstName, u?.lastName].filter(Boolean).join(" ") || ord.customerName || "Customer";
            const itemsList = Array.isArray(ord.items) && ord.items.length > 0
              ? ord.items
              : (ord.itemsJson ? (() => { try { const p = JSON.parse(ord.itemsJson); return Array.isArray(p) ? p : []; } catch { return []; } })() : []);
            const isSplit = ((ord.walletAmountUsed ?? 0) > 0) && (((ord.razorpayAmountPaid ?? 0) > 0) || !!ord.razorpayPaymentId);
            const isCod = (ord.paymentMethod || "").toLowerCase().includes("cod") || (ord.paymentMethod || "").toLowerCase().includes("cash");
            const isWallet = (ord.paymentMethod || "").toLowerCase().includes("wallet") && !isSplit;
            const txnId = ord.razorpayPaymentId
              ? ord.razorpayPaymentId
              : isWallet
              ? `WLT-${ord.id}`
              : isCod
              ? `COD-${ord.id}`
              : "N/A";

            return (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm animate-in fade-in duration-200">
                <div className="liquid-glass max-w-2xl w-full p-6 space-y-6 shadow-2xl animate-in zoom-in-95 duration-200 overflow-y-auto max-h-[90vh]">
                  <div className="flex justify-between items-center border-b border-white/10 pb-4">
                    <div className="flex items-center gap-2.5">
                      <CreditCard className="w-5 h-5 text-accent" />
                      <div>
                        <h3 className="font-serif text-xl font-bold">Transaction & Order Dossier</h3>
                        <p className="text-[11px] text-muted-foreground font-mono">Order #{ord.id} &bull; {formatOrderDateTime(ord.date)}</p>
                      </div>
                    </div>
                    <button onClick={() => setSelectedGatewayOrder(null)} className="text-muted-foreground hover:text-foreground cursor-pointer">
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Customer Info Card */}
                  <div className="bg-surface-2/40 border border-white/5 p-4 rounded-xl space-y-2 text-xs">
                    <div className="font-bold text-accent uppercase tracking-wider text-[10px]">Customer Details</div>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Name:</span>
                        <strong className="text-white">{customerName}</strong>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">User ID:</span>
                        <span className="font-mono text-accent">{ord.userId}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Email:</span>
                        <span className="truncate block text-foreground/80">{u?.email || "customer@reevibes.com"}</span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[10px]">Phone:</span>
                        <span className="font-mono text-foreground/80">{u?.phone || "N/A"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Product Items Breakdown */}
                  <div className="space-y-2.5">
                    <div className="flex justify-between items-center">
                      <h4 className="font-bold text-white uppercase tracking-wider text-[11px]">Ordered Product Items ({itemsList.length})</h4>
                      <span className="text-xs text-accent font-serif font-bold">Total: ₹{(ord.total || 0).toLocaleString()}</span>
                    </div>
                    <div className="border border-white/10 rounded-xl overflow-hidden text-xs">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="bg-white/5 text-[10px] uppercase font-mono tracking-wider text-muted-foreground border-b border-white/10">
                            <th className="p-2.5">Product</th>
                            <th className="p-2.5">Size</th>
                            <th className="p-2.5">Qty</th>
                            <th className="p-2.5">Unit Price</th>
                            <th className="p-2.5 text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                          {itemsList.map((item: any, idx: number) => {
                            const liveProd = state.products.find((p: any) => p.id === item.productId || p.sku === item.sku) || item;
                            const prodImg = liveProd.image || item.image;
                            const price = Number(item.price || 1000);
                            const qty = Number(item.qty || 1);
                            return (
                              <tr key={idx} className="hover:bg-white/[0.02]">
                                <td className="p-2.5">
                                  <div className="flex items-center gap-2.5">
                                    {prodImg ? (
                                      <img src={prodImg} alt="" className="w-8 h-8 rounded object-cover border border-white/10 shrink-0" />
                                    ) : (
                                      <div className="w-8 h-8 rounded bg-white/5 border border-white/10 flex items-center justify-center text-accent shrink-0">
                                        <Package className="w-4 h-4" />
                                      </div>
                                    )}
                                    <div className="min-w-0">
                                      <div className="font-semibold text-white truncate max-w-[200px]">{item.name || "Product"}</div>
                                      <div className="text-[10px] text-muted-foreground font-mono">SKU: {liveProd.sku || item.sku || item.productId || "RV-SKU"}</div>
                                    </div>
                                  </div>
                                </td>
                                <td className="p-2.5">
                                  <span className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold">
                                    {item.selectedSize || "M"}
                                  </span>
                                </td>
                                <td className="p-2.5 font-mono font-bold text-foreground">
                                  x{qty}
                                </td>
                                <td className="p-2.5 font-mono text-muted-foreground">
                                  ₹{price.toLocaleString()}
                                </td>
                                <td className="p-2.5 text-right font-serif font-bold text-accent">
                                  ₹{(price * qty).toLocaleString()}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Payment & Transaction Info Card */}
                  <div className="space-y-3 bg-surface-2/60 border border-white/10 p-4 rounded-xl text-xs">
                    <h4 className="font-bold text-accent uppercase tracking-wider text-[10px]">Payment Instrument & Transaction Info</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div className="border-b sm:border-b-0 sm:border-r border-white/5 pb-2 sm:pb-0 sm:pr-3 space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Primary Transaction ID:</span>
                          <span className="font-mono font-bold text-accent">{txnId}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Payment Method:</span>
                          <span className="font-semibold text-white">{ord.paymentMethod || "Online"}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Payment Status:</span>
                          <span className="font-bold text-emerald-400">{ord.paymentStatus || "Paid"}</span>
                        </div>
                        {ord.razorpayOrderId && (
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Razorpay Order ID:</span>
                            <span className="font-mono text-muted-foreground">{ord.razorpayOrderId}</span>
                          </div>
                        )}
                      </div>

                      <div className="space-y-1.5">
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Order Total:</span>
                          <strong className="font-serif text-accent">₹{(ord.total || 0).toLocaleString()}</strong>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Wallet Amount Used:</span>
                          <span className="font-mono text-purple-300">₹{(ord.walletAmountUsed ?? 0).toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-muted-foreground">Razorpay Paid:</span>
                          <span className="font-mono text-sky-300">₹{(ord.razorpayAmountPaid ?? (isCod || isWallet ? 0 : ord.total)).toLocaleString()}</span>
                        </div>
                        {ord.refundTransactionId && (
                          <div className="flex justify-between border-t border-purple-500/20 pt-1 text-purple-300">
                            <span>Refund Transaction ID:</span>
                            <span className="font-mono font-bold">{ord.refundTransactionId}</span>
                          </div>
                        )}
                      </div>
                    </div>

                    {ord.refundConfirmationMessage && (
                      <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-300 text-[11px] mt-2">
                        <strong>Official Confirmation:</strong> {ord.refundConfirmationMessage}
                      </div>
                    )}
                  </div>

                  {/* Actions Footer */}
                  <div className="flex justify-between items-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedGatewayOrder(null);
                        setTrackedOrderId(ord.id);
                        navigate({ to: "/admin", search: { tab: "orders" } as any });
                      }}
                      className="text-xs text-accent hover:underline flex items-center gap-1 cursor-pointer font-bold"
                    >
                      <Truck className="w-3.5 h-3.5" /> View in Order Tracker & Fulfillment
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* 6. CUSTOMERS DIRECTORY */}
      {tab === "customers" && (
        <AdminCard className="space-y-6 animate-in fade-in duration-200">
          <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b border-white/10 pb-4">
            <div>
              <p className="text-sm text-muted-foreground">{customersList.length} {customersList.length === 1 ? "customer" : "customers"}. Open one to see orders, addresses and wallet.</p>
            </div>
            <div className="flex items-center gap-3">
              <button
                onClick={async () => {
                  toast.info("Refreshing customers…");
                  await fetchBackendState(true);
                  toast.success("Customers are up to date.");
                }}
                className="editorial-label border border-foreground/20 hover:border-foreground px-3.5 py-2 rounded-full transition-all inline-flex items-center gap-2 text-xs font-bold cursor-pointer"
                title="Load the latest customers"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
              <button
                onClick={handleExportCustomersExcel}
                className="editorial-label bg-emerald-600 hover:bg-emerald-500 text-white px-4 py-2 rounded-full transition-all shadow-md inline-flex items-center gap-2 text-xs font-bold cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4" /> Export to Excel
              </button>
            </div>
          </div>
          {/* Search, Filter & Sort Controls */}
          <div className="space-y-3 pt-2">
            {/* Search Input Bar */}
            <div className="relative w-full">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-muted-foreground">
                <Search className="w-4 h-4" />
              </div>
              <input
                type="text"
                placeholder="Search customers by name, email, phone, user ID, address, city, state, pincode..."
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                className="w-full pl-10 pr-10 py-2.5 rounded-2xl border border-black/10 dark:border-white/10 bg-surface text-foreground text-xs focus:outline-none focus:border-accent shadow-sm"
              />
              {customerSearchQuery && (
                <button
                  onClick={() => setCustomerSearchQuery("")}
                  className="absolute inset-y-0 right-0 pr-3.5 flex items-center text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Clear Search"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            {/* Filter & Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2.5">
                {/* Sort By Dropdown */}
                <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 px-3 py-1.5 rounded-xl">
                  <ArrowUpDown className="w-3.5 h-3.5 text-accent" />
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Sort:</span>
                  <select
                    value={customerSortBy}
                    onChange={(e) => setCustomerSortBy(e.target.value)}
                    className="bg-transparent text-foreground text-xs font-medium focus:outline-none cursor-pointer pr-2"
                  >
                    <option value="created-desc" className="bg-background text-foreground">Date Created: Newest First</option>
                    <option value="created-asc" className="bg-background text-foreground">Date Created: Oldest First</option>
                    <option value="name-asc" className="bg-background text-foreground">Name: A → Z</option>
                    <option value="name-desc" className="bg-background text-foreground">Name: Z → A</option>
                    <option value="wallet-desc" className="bg-background text-foreground">Wallet: Highest Balance</option>
                    <option value="wallet-asc" className="bg-background text-foreground">Wallet: Lowest Balance</option>
                    <option value="orders-desc" className="bg-background text-foreground">Orders: Most Orders</option>
                    <option value="orders-asc" className="bg-background text-foreground">Orders: Fewest Orders</option>
                    <option value="age-asc" className="bg-background text-foreground">Age: Youngest First</option>
                    <option value="age-desc" className="bg-background text-foreground">Age: Oldest First</option>
                  </select>
                </div>

                {/* Gender Filter */}
                <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 px-3 py-1.5 rounded-xl">
                  <Users className="w-3.5 h-3.5 text-accent" />
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Gender:</span>
                  <select
                    value={customerGenderFilter}
                    onChange={(e) => setCustomerGenderFilter(e.target.value)}
                    className="bg-transparent text-foreground text-xs font-medium focus:outline-none cursor-pointer pr-2"
                  >
                    <option value="all" className="bg-background text-foreground">All Genders</option>
                    <option value="Male" className="bg-background text-foreground">Male</option>
                    <option value="Female" className="bg-background text-foreground">Female</option>
                    <option value="Other" className="bg-background text-foreground">Other</option>
                  </select>
                </div>

                {/* Age Filter */}
                <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 px-3 py-1.5 rounded-xl">
                  <User className="w-3.5 h-3.5 text-accent" />
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Age:</span>
                  <select
                    value={customerAgeFilter}
                    onChange={(e) => setCustomerAgeFilter(e.target.value)}
                    className="bg-transparent text-foreground text-xs font-medium focus:outline-none cursor-pointer pr-2"
                  >
                    <option value="all" className="bg-background text-foreground">All Ages</option>
                    <option value="under25" className="bg-background text-foreground">Under 25</option>
                    <option value="25-35" className="bg-background text-foreground">25 – 35 yrs</option>
                    <option value="36-50" className="bg-background text-foreground">36 – 50 yrs</option>
                    <option value="above50" className="bg-background text-foreground">50+ yrs</option>
                  </select>
                </div>

                {/* Status Filter */}
                <div className="flex items-center gap-1.5 bg-black/5 dark:bg-white/5 border border-black/10 dark:border-white/10 px-3 py-1.5 rounded-xl">
                  <ShieldCheck className="w-3.5 h-3.5 text-accent" />
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">Status:</span>
                  <select
                    value={customerStatusFilter}
                    onChange={(e) => setCustomerStatusFilter(e.target.value)}
                    className="bg-transparent text-foreground text-xs font-medium focus:outline-none cursor-pointer pr-2"
                  >
                    <option value="all" className="bg-background text-foreground">All Status</option>
                    <option value="Active" className="bg-background text-foreground">Active</option>
                    <option value="Suspended" className="bg-background text-foreground">Suspended</option>
                  </select>
                </div>

                {/* Reset Button if active */}
                {(customerSearchQuery || customerGenderFilter !== "all" || customerStatusFilter !== "all" || customerAgeFilter !== "all" || customerSortBy !== "created-desc") && (
                  <button
                    onClick={() => {
                      setCustomerSearchQuery("");
                      setCustomerGenderFilter("all");
                      setCustomerStatusFilter("all");
                      setCustomerAgeFilter("all");
                      setCustomerSortBy("created-desc");
                    }}
                    className="text-xs text-rose-400 hover:text-rose-300 underline font-semibold flex items-center gap-1 cursor-pointer ml-1"
                  >
                    <Undo className="w-3 h-3" /> Reset
                  </button>
                )}
              </div>

              {/* Count Badge */}
              <div className="text-xs text-muted-foreground font-mono">
                Showing <strong className="text-accent font-bold">{filteredAndSortedCustomers.length}</strong> of {customersList.length} members
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[60rem] text-left border-collapse">
              <thead>
                <tr className="border-b border-border-subtle text-muted-foreground text-xs uppercase tracking-widest">
                  <th className="pb-3">User ID</th>
                  <th className="pb-3">Customer</th>
                  <th className="pb-3">Contact</th>
                  <th className="pb-3">Demographics</th>
                  <th className="pb-3">Wallet</th>
                  <th className="pb-3 text-center">Cart & Wishlist</th>
                  <th className="pb-3 text-center">Orders</th>
                  <th className="pb-3 text-center">Status</th>
                  <th className="pb-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle text-sm">
                {filteredAndSortedCustomers.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="py-12 text-center text-muted-foreground text-sm space-y-2">
                      <p>
                        {customersList.length === 0
                          ? "No registered user accounts found in the Customers Directory."
                          : "No customers match the active search and filter criteria."}
                      </p>
                      {(customerSearchQuery || customerGenderFilter !== "all" || customerStatusFilter !== "all" || customerAgeFilter !== "all") && (
                        <button
                          onClick={() => {
                            setCustomerSearchQuery("");
                            setCustomerGenderFilter("all");
                            setCustomerStatusFilter("all");
                            setCustomerAgeFilter("all");
                            setCustomerSortBy("created-desc");
                          }}
                          className="editorial-label bg-accent/20 hover:bg-accent/30 text-accent border border-accent/40 px-3 py-1 rounded-full text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Undo className="w-3 h-3" /> Reset All Filters
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredAndSortedCustomers.map(c => {
                    const bal = state.wallets[c.id] ?? c.walletBalance ?? 0;
                    const orderCount = state.orders[c.id]?.length ?? (c as any).orders?.length ?? 0;
                    const cartCount = (c.cart || []).length;
                    const wishCount = (state.shopWishlist[c.id] || (c as any).wishlist || []).length;

                    return (
                      <tr key={c.id} className="hover:bg-surface-2/40 transition-colors">
                        <td className="py-4">
                          <button
                            onClick={() => { setSelectedCustomerDetails(c); setDossierTab("details"); }}
                            className="font-mono text-xs text-accent hover:underline text-left cursor-pointer font-bold block"
                            title="Click to view customer dossier"
                          >
                            {c.id}
                          </button>
                        </td>
                        <td className="py-4">
                          <div className="flex items-center gap-2.5">
                            <img
                              src={c.avatar || `https://api.dicebear.com/7.x/initials/svg?seed=${encodeURIComponent((c.firstName || "") + (c.lastName || ""))}`}
                              alt=""
                              className="w-7 h-7 rounded-full bg-surface border border-white/10 shrink-0 object-cover"
                            />
                            <div>
                              <div className="font-semibold text-foreground">{c.firstName} {c.lastName}</div>
                              <div className="text-[10px] text-muted-foreground">Joined: {c.registeredAt || "—"}</div>
                            </div>
                          </div>
                        </td>
                        <td className="py-4">
                          <div className="text-foreground text-xs">{c.email}</div>
                          <CustomerPhone phone={c.phone} addresses={state.addresses[c.id] || c.addresses} />
                        </td>
                        <td className="py-4 text-xs">
                          <div>{c.gender || "—"} {c.age ? `· ${c.age} yrs` : ""}</div>
                          <div className="text-[10px] text-muted-foreground">{c.country || "India"}</div>
                        </td>
                        <td className="py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-serif font-bold text-accent text-sm">
                              ₹{bal.toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setCreditModalCustomer(c);
                                setCreditAmountInput("");
                                setCreditMessageInput("");
                              }}
                              className="p-1 rounded-md hover:bg-accent/20 text-accent transition-colors cursor-pointer"
                              title="Quick Credit Wallet"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="py-4 text-center">
                          <div className="inline-flex items-center gap-2 text-xs font-mono">
                            <span className="bg-white/5 border border-white/10 px-2 py-0.5 rounded-full text-muted-foreground" title="Cart Items">
                              🛒 {cartCount}
                            </span>
                            <span className="bg-white/5 border border-white/10 px-2 py-0.5 rounded-full text-muted-foreground" title="Wishlist Items">
                              ❤️ {wishCount}
                            </span>
                          </div>
                        </td>
                        <td className="py-4 text-center font-semibold">
                          <span className="bg-accent/10 text-accent px-2.5 py-0.5 rounded-full text-xs font-mono">
                            {orderCount}
                          </span>
                        </td>
                        <td className="py-4 text-center">
                          <StatusChip status={c.status || "Active"} tone={c.status === "Active" ? "success" : "danger"} />
                        </td>
                        <td className="py-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setCreditModalCustomer(c);
                                setCreditAmountInput("");
                                setCreditMessageInput("");
                              }}
                              className="editorial-label bg-accent/15 hover:bg-accent/30 text-accent border border-accent/30 px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer transition-colors shadow-sm"
                              title="Credit ReeVibes Wallet"
                            >
                              <IndianRupee className="w-3 h-3" /> Credit
                            </button>
                            <button
                              type="button"
                              onClick={() => { setSelectedCustomerDetails(c); setDossierTab("details"); }}
                              className="editorial-label bg-white/5 hover:bg-white/15 text-foreground/80 hover:text-foreground border border-white/10 px-2 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors"
                              title="View Customer Dossier"
                            >
                              <Eye className="w-3 h-3 text-muted-foreground" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </AdminCard>
      )}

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
          onOpenCustomer={(userId) => {
            const customer = customersList.find(({ id }) => id === userId);
            if (customer) setSelectedCustomerDetails(customer);
            else toast.error("This customer's account no longer exists.");
          }}
        />
      )}


    </div>
  );
}
