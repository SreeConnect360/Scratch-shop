import { formatRupees, getProductPricing } from "./product-pricing";
import { getSizeStock } from "./size-stock";
import { getCouponDiscount, isProductEligibleForCoupon, type SupabaseShopCoupon } from "./supabase-coupons";

type BagProduct = {
  id: string;
  status?: string;
  visibility?: string;
  sizes?: string[];
  stockPerSize?: Record<string, unknown>;
} & Parameters<typeof getProductPricing>[0];

interface BagItem {
  productId: string;
  price: string;
  qty: number;
  selectedSize?: string;
  sizeBreakdown?: Record<string, number>;
  /** Code of a coupon chosen on the product page. It comes off each unit. */
  appliedCoupon?: string;
}

/** An item as it can be bought today: at today's price, or with the reason it can't be bought. */
export type CheckedBagItem<T extends BagItem> = T & { unavailable: string | null };

const toRupees = (price: unknown): number => Number(String(price ?? "").replace(/[^0-9.]/g, "")) || 0;

/** Shoppers can see and buy the product; hidden and unpublished ones are only in the admin. */
export const isListed = (product: Pick<BagProduct, "status" | "visibility">): boolean =>
  (product.status || "PUBLISHED").toUpperCase() === "PUBLISHED" &&
  (product.visibility || "VISIBLE").toUpperCase() !== "HIDDEN";

function whyUnavailable(item: BagItem, product: BagProduct): string | null {
  if (!isListed(product)) return "This piece is not on sale at the moment.";
  const stock = new Map(getSizeStock(product).map(({ size, units }) => [size, units]));
  if ([...stock.values()].every((units) => units === 0)) return "This piece is out of stock.";
  const several = Object.entries(item.sizeBreakdown ?? {}).filter(([, units]) => units > 0).map(([size]) => size);
  const wanted = several.length > 0 ? several : [item.selectedSize || "M"];
  if (wanted.some((size) => (stock.get(size) ?? 0) > 0)) return null;
  return `Size ${wanted.join(", ")} is out of stock. Choose another size.`;
}

/** Today's price, less the coupon chosen on the product page if it still works. The server charges the same. */
function getPriceToday(item: BagItem, product: BagProduct, coupons: readonly SupabaseShopCoupon[]): string {
  const { price, priceValue } = getProductPricing(product);
  if (!item.appliedCoupon) return price;
  // Without the list of coupons the discount can't be checked, so the price stays as it was.
  if (coupons.length === 0) return toRupees(item.price) < priceValue ? item.price : price;
  const code = item.appliedCoupon.trim().toUpperCase();
  const coupon = coupons.find((other) => other.code.toUpperCase() === code);
  if (!coupon || !isProductEligibleForCoupon(product, coupon)) return price;
  return formatRupees(Math.max(0, priceValue - getCouponDiscount(priceValue, coupon)));
}

/** Compares the bag with the catalogue. An empty catalogue means it isn't loaded yet, so nothing is judged. */
export function checkBag<T extends BagItem>(
  items: readonly T[],
  products: readonly BagProduct[],
  coupons: readonly SupabaseShopCoupon[] = [],
): CheckedBagItem<T>[] {
  if (products.length === 0) return items.map((item) => ({ ...item, unavailable: null }));
  const byId = new Map(products.map((product) => [product.id, product]));
  return items.flatMap((item) => {
    const product = byId.get(item.productId);
    if (!product) return [];
    return [{ ...item, price: getPriceToday(item, product, coupons), unavailable: whyUnavailable(item, product) }];
  });
}

/** Reads a saved bag. Phone apps up to 2026 saved their lines in another shape, which the shop could not show. */
export function readBag<T extends BagItem>(lines: unknown): T[] {
  if (!Array.isArray(lines)) return [];
  return lines.flatMap((line) => {
    if (!line || typeof line !== "object") return [];
    if (line.productId) return [line as T];
    const { product } = line;
    if (!product?.id) return [];
    return [{
      productId: String(product.id),
      name: product.name ?? "",
      house: product.house ?? "",
      price: formatRupees(toRupees(product.price)),
      image: product.images?.[0] ?? "",
      qty: Number(line.quantity) || 1,
      selectedSize: line.selected_size || "M",
    } as unknown as T];
  });
}

/** Drops ids and items whose product was deleted. Needs the full, freshly loaded catalogue. */
export function withoutDeleted<T>(entries: T[], getId: (entry: T) => string, products: readonly { id: string }[]): T[] {
  if (products.length === 0) return entries;
  const known = new Set(products.map(({ id }) => id));
  const kept = entries.filter((entry) => known.has(getId(entry)));
  return kept.length === entries.length ? entries : kept;
}

/** Why this order can't be paid for right now, checked against the catalogue as it is this second. */
export function findCheckoutProblem(
  items: readonly (BagItem & { name: string })[],
  products: readonly BagProduct[],
  coupons: readonly SupabaseShopCoupon[] = [],
): string | null {
  if (products.length === 0) return null;
  const checked = checkBag(items, products, coupons);
  for (const item of items) {
    const now = checked.find((other) => other.productId === item.productId && other.selectedSize === item.selectedSize);
    if (!now) return `${item.name} is no longer sold. Nothing was charged.`;
    if (now.unavailable) return `${item.name}: ${now.unavailable} Nothing was charged.`;
    if (toRupees(now.price) !== toRupees(item.price)) return `The price of ${item.name} is now ${now.price}. Please check your bag before paying.`;
    const stock = new Map(getSizeStock(products.find(({ id }) => id === item.productId)).map(({ size, units }) => [size, units]));
    const wanted = Object.entries(item.sizeBreakdown ?? { [item.selectedSize || "M"]: item.qty });
    const short = wanted.find(([size, units]) => units > (stock.get(size) ?? 0));
    if (short) return `Only ${stock.get(short[0]) ?? 0} of ${item.name} are left in size ${short[0]}. Nothing was charged.`;
  }
  return null;
}
