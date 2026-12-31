import type { QuickOffer, UsualPrice } from "./quick-offer";

export type ProductSectionRow = {
  label: string;
  value: string;
};

export type ProductSection = {
  id: string;
  title: string;
  subtitle?: string;
  rows: ProductSectionRow[];
};

export function parseProductInfoMarkup(text: string): ProductSection[] {
  if (!text || !text.trim()) return [];
  const lines = text.split(/\r?\n/);
  const sections: ProductSection[] = [];
  let currentSection: ProductSection | null = null;

  for (let rawLine of lines) {
    let line = rawLine.trim();
    if (!line) continue;

    // Section Title: *#Title#* or #Title# or *#Title
    const isHeaderLine = line.includes("#") && (line.startsWith("*#") || line.startsWith("#"));
    if (isHeaderLine) {
      const cleanTitle = line.replace(/[*#]/g, "").trim();
      if (cleanTitle) {
        const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-");
        currentSection = {
          id: `sec-${sections.length}-${slug}`,
          title: cleanTitle,
          subtitle: "",
          rows: []
        };
        sections.push(currentSection);
        continue;
      }
    }

    if (!currentSection) {
      currentSection = {
        id: `sec-${sections.length}-details`,
        title: "Product Details",
        subtitle: "",
        rows: []
      };
      sections.push(currentSection);
    }

    // Subtitle: **Subtitle**
    if (line.startsWith("**") && line.endsWith("**")) {
      const cleanSub = line.substring(2, line.length - 2).trim();
      if (cleanSub) {
        currentSection.subtitle = cleanSub;
        continue;
      }
    }

    // Label : Value row: *Label : Value* or Label : Value
    let cleanRowLine = line;
    if (cleanRowLine.startsWith("*") && cleanRowLine.endsWith("*") && !cleanRowLine.startsWith("**")) {
      cleanRowLine = cleanRowLine.substring(1, cleanRowLine.length - 1).trim();
    }

    if (cleanRowLine.includes(":")) {
      const parts = cleanRowLine.split(":");
      const label = parts[0].trim().replace(/^\*/, "").trim();
      const value = parts.slice(1).join(":").trim().replace(/\*$/, "").trim();
      if (label && value) {
        currentSection.rows.push({ label, value });
      }
    }
  }

  return sections.filter(s => s.rows.length > 0 || Boolean(s.subtitle));
}

export type Product = {
  id: string;
  slug?: string;
  name: string;
  description?: string;
  house: string;
  price: string;
  image: string;
  images?: string[];
  tag?: string;
  tags?: string[];
  gender: "Men" | "Women" | "Unisex";
  category: "Shirts" | "T-Shirts" | "Tops" | "Bottoms" | "Accessories" | "Couture" | string;
  sku?: string;
  sizes?: string[];
  stockPerSize?: Record<string, number>;
  originalPrice?: string;
  status?: string;
  discount?: number;
  discountLimitBuyers?: number;
  discountExpiryDate?: string;
  discountBuyersCount?: number;
  productInfo?: string;
  productSections?: ProductSection[];
  customRating?: number;
  customReviewCount?: number;
  overviewTitle?: string;
  type?: string;
  fabric?: string;
  material?: string;
  color?: string;
  collections?: string;
  visibility?: string;
  seoTitle?: string;
  seoDescription?: string;
  seoKeywords?: string;
  isFeatured?: boolean;
  isNewArrival?: boolean;
  isTrending?: boolean;
  isRecommended?: boolean;
  /** Shoppers may pay the courier in cash. Off unless the admin allows it. */
  codEnabled?: boolean;
  /** Whether cards show "↓20%" beside the price. The product page always does. */
  showCardDiscount?: boolean;
  offer?: QuickOffer;
  usual?: UsualPrice;
};


export const ALL_ROLES = [
  "General", "Admin",
] as const;
export type Role = typeof ALL_ROLES[number];

export type PlatformUser = {
  id: string;
  firstName: string;
  lastName: string;
  gender: "Female" | "Male" | "Other" | "";
  dob: string;
  age?: number;
  country: string;
  email: string;
  phone: string;
  avatar: string;
  registeredAt: string;
  roles: Role[];
  status: "Active" | "Invited" | "Suspended";
  emailVerified?: boolean;
  cart?: any[];
  wishlist?: any[];
  orders?: any[];
  addresses?: any[];
  walletBalance?: number;
  lastLogin?: string;
  name?: string;
};
