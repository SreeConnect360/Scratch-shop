import { describePayment, formatWhen, getOrderStage, summarizeItems, getUnits } from "@/components/admin/fulfillment/fulfillment-view";
import type { AdminOrder, OrderItem } from "./fulfillment";
import { getContactPhone } from "./phone";
import type { ReturnRequest } from "./portal-state";

/** What the site stores for one shopper. Every field may be missing on older accounts. */
export interface CustomerAccountRow {
  id: string;
  firstName?: string;
  lastName?: string;
  email?: string;
  phone?: string;
  gender?: string;
  dob?: string;
  age?: number | string;
  country?: string;
  avatar?: string;
  status?: string;
  registeredAt?: string;
  lastLogin?: string;
  walletBalance?: number;
  cart?: OrderItem[];
  wishlist?: string[];
  addresses?: unknown[];
}

export interface CatalogProduct {
  id: string;
  name: string;
  image?: string;
  price?: string | number;
}

export interface CustomerSources {
  users: readonly CustomerAccountRow[];
  orders: readonly AdminOrder[];
  returns: readonly ReturnRequest[];
  products: readonly CatalogProduct[];
  wallets: Record<string, number>;
  wishlists: Record<string, string[]>;
  addresses: Record<string, unknown[]>;
}

export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  phone: string;
  isPhoneFromAddress: boolean;
  gender: string;
  dob: string;
  country: string;
  status: string;
  joined: string;
  lastLogin: string;
  wallet: number;
  addresses: string[];
  orders: AdminOrder[];
  returns: ReturnRequest[];
  bag: OrderItem[];
  wishlist: CatalogProduct[];
  /** Money from orders that were not cancelled, refunded or returned. */
  spent: number;
}

export const CUSTOMER_SORTS = [
  { id: "newest", label: "Newest first" },
  { id: "oldest", label: "Oldest first" },
  { id: "name", label: "Name A to Z" },
  { id: "spent", label: "Spent the most" },
  { id: "orders", label: "Most orders" },
  { id: "wallet", label: "Most wallet credit" },
  { id: "seen", label: "Last signed in" },
] as const;
export type CustomerSort = (typeof CUSTOMER_SORTS)[number]["id"];

export const CUSTOMER_FILTERS = [
  { id: "all", label: "Everyone" },
  { id: "ordered", label: "Has ordered" },
  { id: "never", label: "Never ordered" },
  { id: "bag", label: "Items in bag" },
  { id: "returns", label: "Has returns" },
  { id: "wallet", label: "Has wallet credit" },
  { id: "suspended", label: "Suspended" },
] as const;
export type CustomerFilter = (typeof CUSTOMER_FILTERS)[number]["id"];

const FILTER_RULES: Record<CustomerFilter, (customer: CustomerRecord) => boolean> = {
  all: () => true,
  ordered: ({ orders }) => orders.length > 0,
  never: ({ orders }) => orders.length === 0,
  bag: ({ bag }) => bag.length > 0,
  returns: ({ returns }) => returns.length > 0,
  wallet: ({ wallet }) => wallet > 0,
  suspended: ({ status }) => status === "Suspended",
};

const toTime = (value: string | undefined): number => new Date(value || 0).getTime() || 0;

const SORT_RULES: Record<CustomerSort, (a: CustomerRecord, b: CustomerRecord) => number> = {
  newest: (a, b) => toTime(b.joined) - toTime(a.joined),
  oldest: (a, b) => toTime(a.joined) - toTime(b.joined),
  name: (a, b) => a.name.localeCompare(b.name),
  spent: (a, b) => b.spent - a.spent,
  orders: (a, b) => b.orders.length - a.orders.length,
  wallet: (a, b) => b.wallet - a.wallet,
  seen: (a, b) => toTime(b.lastLogin) - toTime(a.lastLogin),
};

function parseAddress(address: unknown): unknown {
  if (typeof address !== "string" || !address.trim().startsWith("{")) return address;
  try {
    return JSON.parse(address);
  } catch {
    return address;
  }
}

/** One readable line, whichever of the shop's address formats was saved. */
export function formatAddress(address: unknown): string {
  const value = parseAddress(address);
  if (typeof value === "string") return value.trim();
  if (!value || typeof value !== "object") return "";
  const field = value as Record<string, unknown>;
  const pick = (...keys: string[]) => keys.map((key) => String(field[key] ?? "").trim()).find(Boolean);
  return [
    pick("full_name", "fullName", "name"),
    pick("street_address", "street", "address", "fullAddress"),
    pick("city"),
    pick("state"),
    pick("zip_code", "pincode", "zip"),
    pick("country"),
    pick("phone", "phoneNumber"),
  ].filter(Boolean).join(", ");
}

export function buildCustomerRecords(sources: CustomerSources): CustomerRecord[] {
  const products = new Map(sources.products.map((product) => [product.id, product]));
  const newestFirst = [...sources.orders].sort((a, b) => toTime(b.date) - toTime(a.date));

  return sources.users.map((user) => {
    const savedAddresses = sources.addresses[user.id] ?? user.addresses ?? [];
    const contact = getContactPhone(user.phone, savedAddresses);
    const orders = newestFirst.filter(({ userId }) => userId === user.id);
    const orderIds = new Set(orders.map(({ id }) => id));
    return {
      id: user.id,
      name: `${user.firstName ?? ""} ${user.lastName ?? ""}`.trim() || user.email || "Customer",
      email: user.email ?? "",
      phone: contact.phone,
      isPhoneFromAddress: contact.isFromAddress,
      gender: user.gender ?? "",
      dob: user.dob ?? "",
      country: user.country ?? "",
      status: user.status || "Active",
      joined: user.registeredAt ?? "",
      lastLogin: user.lastLogin ?? "",
      wallet: Number(sources.wallets[user.id] ?? user.walletBalance ?? 0),
      addresses: savedAddresses.map(formatAddress).filter(Boolean),
      orders,
      returns: sources.returns.filter((request) => request.customerId === user.id || orderIds.has(request.orderId)),
      bag: user.cart ?? [],
      wishlist: (sources.wishlists[user.id] ?? user.wishlist ?? []).map((id) => products.get(id) ?? { id, name: "No longer sold" }),
      spent: orders.filter((order) => getOrderStage(order) !== "closed").reduce((sum, { total }) => sum + (Number(total) || 0), 0),
    };
  });
}

export function findCustomers(
  customers: readonly CustomerRecord[],
  { search, filter, sort }: { search: string; filter: CustomerFilter; sort: CustomerSort },
): CustomerRecord[] {
  const query = search.trim().toLowerCase();
  return customers
    .filter(FILTER_RULES[filter])
    .filter((customer) =>
      [customer.name, customer.email, customer.phone, customer.id, ...customer.addresses, ...customer.orders.map(({ id }) => id)]
        .some((text) => text.toLowerCase().includes(query)))
    .sort(SORT_RULES[sort]);
}

export interface ExportSheet {
  name: string;
  rows: Record<string, string | number>[];
}

const who = ({ id, name }: CustomerRecord) => ({ "Customer ID": id, Customer: name });

/** One workbook with a sheet per topic. Exporting a single customer gives the same sheets. */
export function buildCustomerSheets(customers: readonly CustomerRecord[]): ExportSheet[] {
  return [
    {
      name: "Customers",
      rows: customers.map((customer) => ({
        ...who(customer),
        Email: customer.email,
        Phone: customer.phone,
        Gender: customer.gender,
        "Date of birth": customer.dob,
        Country: customer.country,
        Status: customer.status,
        Joined: customer.joined,
        "Last signed in": customer.lastLogin ? formatWhen(customer.lastLogin) : "",
        "Wallet (₹)": customer.wallet,
        Orders: customer.orders.length,
        "Spent (₹)": customer.spent,
        Returns: customer.returns.length,
        "Items in bag": customer.bag.length,
        "Wishlist items": customer.wishlist.length,
        Addresses: customer.addresses.join(" | "),
      })),
    },
    {
      name: "Orders",
      rows: customers.flatMap((customer) => customer.orders.map((order) => ({
        ...who(customer),
        Order: order.id,
        Date: formatWhen(order.date),
        Items: summarizeItems(order),
        "Total (₹)": order.total,
        Payment: describePayment(order),
        Status: order.status,
        "Tracking number": order.trackingNumber ?? "",
        Address: order.address,
      }))),
    },
    {
      name: "Returns",
      rows: customers.flatMap((customer) => customer.returns.map((request) => ({
        ...who(customer),
        Return: request.id,
        Order: request.orderId,
        Asked: formatWhen(request.createdAt),
        Product: request.productName,
        Reason: request.reason,
        "Refund (₹)": request.refundAmount,
        Status: request.status,
      }))),
    },
    {
      name: "Bag",
      rows: customers.flatMap((customer) => customer.bag.map((item) => ({
        ...who(customer), Product: item.name, Size: item.selectedSize ?? "", Quantity: getUnits(item), Price: item.price,
      }))),
    },
    {
      name: "Wishlist",
      rows: customers.flatMap((customer) => customer.wishlist.map((product) => ({
        ...who(customer), Product: product.name, Price: product.price ?? "",
      }))),
    },
  ];
}
