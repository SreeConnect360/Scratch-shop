interface StockedProduct {
  sizes?: string[];
  stockPerSize?: Record<string, unknown>;
}

export interface SizeStock {
  size: string;
  units: number;
}

/** Units recorded in the admin for each size. A size nobody has stocked counts as zero, as it does at checkout. */
export function getSizeStock(product: StockedProduct | null | undefined): SizeStock[] {
  const stock = product?.stockPerSize ?? {};
  const sizes = product?.sizes?.length ? product.sizes : Object.keys(stock);
  return sizes.map((size) => ({ size, units: Math.max(0, Number(stock[size]) || 0) }));
}

export const isSoldOut = (product: StockedProduct | null | undefined): boolean =>
  getSizeStock(product).every(({ units }) => units === 0);
