// Dummy data for the ReeVibes platform.
// All imagery uses Unsplash editorial photography (women, fashion, runway).

const U = (id: string, w = 1200, h = 1600) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&h=${h}&q=80`;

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
};

export const PRODUCTS: Product[] = [
  { id: "pr1", slug: "silk-slip-noir", name: "Silk Slip — Noir", house: "Maison Lumière", price: "₹85,000", image: U("photo-1485518882345-15568b007407", 900, 1200), tag: "New", gender: "Women", category: "Tops" },
  { id: "pr2", slug: "cashmere-cape", name: "Cashmere Cape", house: "Atelier Reine", price: "₹1,50,000", image: U("photo-1496747611176-843222e1e57c", 900, 1200), gender: "Women", category: "Tops" },
  { id: "pr3", slug: "pearl-corset", name: "Pearl Corset", house: "Studio Onyx", price: "₹1,25,000", image: U("photo-1539109136881-3be0616acf4b", 900, 1200), tag: "Limited", gender: "Women", category: "Tops" },
  { id: "pr4", slug: "crepe-gown", name: "Crepe Gown", house: "Curvy Couture", price: "₹2,40,000", image: U("photo-1490481651871-ab68de25d43d", 900, 1200), gender: "Women", category: "Couture" },
  { id: "pr5", slug: "velvet-trench", name: "Velvet Trench", house: "Velvet & Co.", price: "₹1,80,000", image: U("photo-1483985988355-763728e1935b", 900, 1200), gender: "Women", category: "Bottoms" },
  { id: "pr6", slug: "sculpted-heel", name: "Sculpted Heel", house: "Rose Éternelle", price: "₹65,000", image: U("photo-1469334031218-e382a71b716b", 900, 1200), gender: "Women", category: "Accessories" },
  
  // Men's Products
  { id: "prm1", slug: "tailored-linen-shirt", name: "Tailored Linen Shirt", house: "Atelier Reine", price: "₹12,500", image: U("photo-1596755094514-f87e34085b2c", 900, 1200), tag: "Classic", gender: "Men", category: "Shirts" },
  { id: "prm2", slug: "premium-slim-t-shirt", name: "Premium Slim T-Shirt", house: "Studio Onyx", price: "₹6,800", image: U("photo-1521572267360-ee0c2909d518", 900, 1200), gender: "Men", category: "T-Shirts" },
  { id: "prm3", slug: "editorial-oversized-shirt", name: "Editorial Oversized Shirt", house: "Maison Lumière", price: "₹18,000", image: U("photo-1489987707025-afc232f7ea0f", 900, 1200), gender: "Men", category: "Shirts" },
  { id: "prm4", slug: "premium-pleated-bottoms", name: "Premium Pleated Bottoms", house: "Curvy Couture", price: "₹22,000", image: U("photo-1624378439575-d8705ad7ae80", 900, 1200), gender: "Men", category: "Bottoms" },
  
  // Women's extra items
  { id: "prw7", slug: "satin-crop-top", name: "Satin Crop Top", house: "Maison Lumière", price: "₹9,500", image: U("photo-1515886657613-9f3515b0c78f", 900, 1200), gender: "Women", category: "Tops" },
  { id: "prw8", slug: "high-waist-trousers", name: "High-Waist Trousers", house: "Velvet & Co.", price: "₹18,500", image: U("photo-1594633312681-425c7b97ccd1", 900, 1200), gender: "Women", category: "Bottoms" },
  { id: "prw9", slug: "classic-cotton-t-shirt", name: "Classic Cotton T-Shirt", house: "Studio Onyx", price: "₹5,200", image: U("photo-1554568218-0f1715e72254", 900, 1200), gender: "Women", category: "T-Shirts" }
];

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
  age: number;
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
