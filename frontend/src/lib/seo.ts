import { PRODUCTION_BACKEND_URL } from "./config";
import { isListed } from "./bag";
import { toPublicAddress } from "./clean-urls";
import type { Product } from "./data";
import { writeKeywords, writeSearchDescription, writeSearchTitle, type DescribedProduct } from "./product-facts";
import { getProductPricing } from "./product-pricing";
import { isSoldOut } from "./size-stock";
import { getProductPath } from "./slug";

/** What search engines read about the shop. Nothing here is drawn on the page. */
export const SITE_URL = "https://reevibes.com";
const STORE = "ReeVibes";

/** Pages that belong to one person or repeat others. They stay out of search results. */
const PRIVATE_PAGES = ["/cart", "/checkout", "/account", "/orders", "/wishlist", "/login", "/register", "/forgot-password", "/search", "/admin"];
const RETURN_DAYS = 7;

type Meta = Record<string, unknown>;

const describe = (product: Partial<Product>): DescribedProduct => ({
  name: product.name ?? "",
  description: product.description ?? "",
  category: product.category ?? "",
  gender: product.gender ?? "",
  color: product.color ?? "",
  fabric: product.material || product.fabric || "",
  type: product.type ?? "",
  brand: product.house ?? "",
});

/** Words for a photo, for people who cannot see it and for image search. */
export function describePhoto(product: Partial<Product>): string {
  const { name, color, gender, brand } = describe(product);
  const said = name.toLowerCase();
  const colour = color && !said.includes(color.toLowerCase()) ? ` in ${color.toLowerCase()}` : "";
  const whom = gender === "Women" || gender === "Men" ? ` for ${gender.toLowerCase()}` : "";
  return `${name}${colour}${whom}${brand && brand !== STORE ? ` by ${brand}` : ""}`;
}

const isWebAddress = (address: unknown): address is string => typeof address === "string" && address.startsWith("https://");
const photosOf = (product: Partial<Product>): string[] => [...new Set([product.image, ...(product.images ?? [])])].filter(isWebAddress);

/** Same words as the page shows; the price and the stock are the ones checkout uses. */
function productData(product: Product): Meta {
  const about = describe(product);
  const url = `${SITE_URL}${getProductPath(product)}`;
  return {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description || writeSearchDescription(about),
    image: photosOf(product),
    sku: product.sku,
    brand: { "@type": "Brand", name: product.house || STORE },
    category: product.category,
    ...(about.color && { color: about.color }),
    ...(about.fabric && { material: about.fabric }),
    ...(["Women", "Men", "Unisex"].includes(about.gender) && {
      audience: { "@type": "PeopleAudience", suggestedGender: about.gender === "Women" ? "female" : about.gender === "Men" ? "male" : "unisex" },
    }),
    ...(product.sizes?.length && { size: product.sizes }),
    offers: {
      "@type": "Offer",
      url,
      priceCurrency: "INR",
      price: getProductPricing(product).priceValue,
      availability: `https://schema.org/${isSoldOut(product) ? "OutOfStock" : "InStock"}`,
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: STORE },
      shippingDetails: {
        "@type": "OfferShippingDetails",
        shippingRate: { "@type": "MonetaryAmount", value: 0, currency: "INR" },
        shippingDestination: { "@type": "DefinedRegion", addressCountry: "IN" },
      },
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "IN",
        returnPolicyCategory: "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: RETURN_DAYS,
        returnMethod: "https://schema.org/ReturnByMail",
      },
    },
  };
}

function breadcrumbs(product: Product): Meta {
  const { search, pathname } = toPublicAddress("/categories", { gender: product.gender, category: product.category });
  const path = Object.keys(search).length === 0 ? pathname : "/categories";
  const steps = [["Home", "/"], [product.category || "Shop", path], [product.name, getProductPath(product)]];
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: steps.map(([name, page], index) => ({ "@type": "ListItem", position: index + 1, name, item: `${SITE_URL}${page}` })),
  };
}

/** `<` could end the script early, so it is written as a code. */
const script = (data: Meta) => ({ type: "application/ld+json", children: JSON.stringify(data).replace(/</g, "\\u003c") });

export const productTitle = (product: Product): string => `${product.seoTitle?.trim() || writeSearchTitle(describe(product))} — ${STORE}`;

/** What other apps show for a shared link: the photo beside the store's name, drawn by the server. */
const sharePicture = (product: Product): string => `${PRODUCTION_BACKEND_URL}/api/products/${encodeURIComponent(product.id)}/share.jpg`;

export function productHead(product: Product | undefined): { meta: Meta[]; scripts: ReturnType<typeof script>[] } {
  if (!product || !isListed(product)) return { meta: [{ title: `Not available — ${STORE}` }, { name: "robots", content: "noindex" }], scripts: [] };
  const about = describe(product);
  const title = product.seoTitle?.trim() || writeSearchTitle(about);
  const description = product.seoDescription?.trim() || writeSearchDescription(about);
  const [photo] = photosOf(product);
  return {
    meta: [
      { title: productTitle(product) },
      { name: "description", content: description },
      { name: "keywords", content: product.seoKeywords?.trim() || writeKeywords(about) },
      { property: "og:type", content: "product" },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "product:price:amount", content: String(getProductPricing(product).priceValue) },
      { property: "product:price:currency", content: "INR" },
      { name: "twitter:title", content: title },
      { name: "twitter:description", content: description },
      ...(photo ? [
        { property: "og:image", content: sharePicture(product) },
        { property: "og:image:width", content: "1200" },
        { property: "og:image:height", content: "630" },
        { property: "og:image:alt", content: describePhoto(product) },
        { name: "twitter:card", content: "summary_large_image" },
        { name: "twitter:image", content: sharePicture(product) },
      ] : []),
    ],
    scripts: [script(productData(product)), script(breadcrumbs(product))],
  };
}

/** Who the shop is, for the homepage. */
export function storeScripts(contact?: { email: string; phone: string; address: string } | null) {
  return [
    script({
      "@context": "https://schema.org",
      "@type": "OnlineStore",
      name: STORE,
      url: SITE_URL,
      logo: `${SITE_URL}/reevibes_logo.png`,
      ...(contact && {
        email: contact.email,
        ...(contact.phone && { telephone: contact.phone }),
        ...(contact.address && { address: { "@type": "PostalAddress", streetAddress: contact.address, addressCountry: "IN" } }),
      }),
    }),
    script({
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: STORE,
      url: SITE_URL,
      potentialAction: { "@type": "SearchAction", target: `${SITE_URL}/search/{search_term_string}`, "query-input": "required name=search_term_string" },
    }),
  ];
}

/** The one address of a page, and whether search engines may list it. Typed searches repeat other pages. */
export function pageAddress(pathname: string, search: Record<string, unknown>): { url: string; isListed: boolean } {
  const { q, preview: _preview, order: _order, ...known } = search;
  const { pathname: path } = toPublicAddress(pathname, known);
  const isPrivate = PRIVATE_PAGES.some((page) => pathname === page || pathname.startsWith(`${page}/`));
  return { url: `${SITE_URL}${path === "/" ? "" : path.replace(/\/$/, "")}` || SITE_URL, isListed: !isPrivate && !q };
}

const escapeXml = (text: string): string =>
  text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");

interface SitemapPage {
  path: string;
  changed?: string;
  photos?: { address: string; words: string }[];
}

const FIXED_PAGES = ["/", "/new-arrivals", "/trending", "/bestsellers", "/categories", "/collections", "/about", "/contact", "/shipping", "/returns", "/terms", "/privacy"];

/** Every page worth finding, each product with its photos so that they show up in image search. */
export function writeSitemap(products: readonly Product[], collections: readonly { slug: string; hidden?: boolean }[]): string {
  const listed = products.filter(isListed);
  const filters = [...new Set(listed.flatMap(({ gender, category, house }) => [
    ...(gender === "Women" || gender === "Men" ? [{ gender }, { gender, category }] : []), { category }, { brand: house },
  ]).map((search) => {
    const { pathname, search: rest } = toPublicAddress("/categories", search);
    return Object.keys(rest).length === 0 ? pathname : "";
  }))].filter((path) => path && !FIXED_PAGES.includes(path));
  const pages: SitemapPage[] = [
    ...[...FIXED_PAGES, ...filters].map((path) => ({ path })),
    ...collections.filter(({ hidden }) => !hidden).map(({ slug }) => ({ path: `/collections/${slug}` })),
    ...listed.map((product) => ({
      path: getProductPath(product),
      changed: (product as { updatedAt?: string }).updatedAt?.slice(0, 10),
      photos: photosOf(product).map((address) => ({ address, words: describePhoto(product) })),
    })),
  ];
  const entries = pages.map(({ path, changed, photos = [] }) => [
    "  <url>",
    `    <loc>${escapeXml(SITE_URL + (path === "/" ? "" : path))}</loc>`,
    ...(changed ? [`    <lastmod>${changed}</lastmod>`] : []),
    ...photos.map(({ address, words }) => `    <image:image><image:loc>${escapeXml(address)}</image:loc><image:title>${escapeXml(words)}</image:title></image:image>`),
    "  </url>",
  ].join("\n"));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n${entries.join("\n")}\n</urlset>\n`;
}
