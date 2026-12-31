import { slugify } from "./slug";

/** What a title and a description say about a piece. Nothing is guessed: a fact that is not in the text stays empty. */
export interface ProductFacts {
  color: string;
  fabric: string;
  category: string;
  gender: "Women" | "Men" | "Unisex" | "";
}

export interface DescribedProduct {
  name: string;
  description: string;
  category: string;
  gender: string;
  color: string;
  fabric: string;
  type: string;
  brand: string;
}

const COLORS = [
  "Navy Blue", "Sky Blue", "Royal Blue", "Light Blue", "Dark Blue", "Powder Blue", "Olive Green", "Sage Green", "Mint Green", "Forest Green",
  "Bottle Green", "Off White", "Rose Gold", "Hot Pink", "Baby Pink", "Dusty Pink", "Light Grey", "Dark Grey", "Multicolour",
  "Black", "White", "Navy", "Blue", "Red", "Maroon", "Burgundy", "Wine", "Green", "Olive", "Sage", "Mint", "Yellow", "Mustard", "Orange", "Rust",
  "Peach", "Coral", "Pink", "Magenta", "Purple", "Lavender", "Lilac", "Violet", "Brown", "Tan", "Camel", "Khaki", "Beige", "Cream", "Ivory", "Grey",
  "Charcoal", "Silver", "Gold", "Teal", "Turquoise", "Aqua",
];
const COLOR_SPELLINGS: Record<string, string> = { gray: "grey", multicolor: "multicolour", "multi-colour": "multicolour", "multi-color": "multicolour", "off-white": "off white" };

const FABRICS = [
  "Organic Cotton", "Cotton Blend", "Cotton Linen", "Linen Blend", "Faux Leather", "Cotton", "Linen", "Silk", "Satin", "Chiffon", "Georgette", "Crepe", "Velvet",
  "Organza", "Chanderi", "Khadi", "Denim", "Corduroy", "Twill", "Fleece", "Wool", "Cashmere", "Rayon", "Viscose", "Modal", "Polyester", "Nylon",
  "Jersey", "Lace", "Leather", "Suede", "Knit",
];

/** The words of a title, and the category they belong to. Longer words come first. */
const GARMENTS: readonly [RegExp, string][] = [
  [/\bt-?\s?shirts?\b|\btees?\b/i, "T-Shirts"],
  [/\bsweat\s?shirts?\b/i, "Sweatshirts"],
  [/\bhoodies?\b/i, "Hoodies"],
  [/\bshirts?\b/i, "Shirts"],
  [/\bkurtis?\b|\bkurtas?\b/i, "Kurtas"],
  [/\bsarees?\b|\bsaris?\b/i, "Sarees"],
  [/\blehengas?\b/i, "Lehengas"],
  [/\bjumpsuits?\b/i, "Jumpsuits"],
  [/\bco-?ords?\b/i, "Co-ords"],
  [/\bdress(es)?\b|\bgowns?\b/i, "Dresses"],
  [/\bskirts?\b/i, "Skirts"],
  [/\bjeans\b/i, "Jeans"],
  [/\btrousers?\b|\bchinos?\b|\bpants?\b|\bjoggers?\b/i, "Pants"],
  [/\bshorts\b/i, "Shorts"],
  [/\bjackets?\b|\bblazers?\b|\bcoats?\b/i, "Jackets"],
  [/\bsweaters?\b|\bcardigans?\b|\bpullovers?\b/i, "Knitwear"],
  [/\btops?\b|\bblouses?\b|\btunics?\b/i, "Tops"],
];

const WOMEN = /\b(women'?s?|woman|ladies|lady|girls?|female)\b/i;
const MEN = /\b(men'?s?|man|gents|boys?|male)\b/i;
const WOMENS_WEAR = /\b(sarees?|saris?|lehengas?|kurtis?|dress(es)?|gowns?|skirts?|blouses?)\b/i;

/** Said about the cut or the pattern, with the label the product page shows. */
const DETAILS: readonly [string, RegExp][] = [
  ["Fit", /\b(slim|regular|relaxed|loose|oversized|straight|skinny|tapered|boxy)([ -](?:fit|leg|cut))?\b/i],
  ["Sleeves", /\b(sleeveless|(?:full|half|short|long|three-quarter|puff|bell|cap|balloon)[ -]sleeves?)\b/i],
  ["Neck", /\b((?:round|crew|v|boat|high|mandarin|square|polo|halter|collared|scoop)[ -]neck|spread collar|classic collar|mandarin collar|collar)\b/i],
  ["Length", /\b(maxi|midi|mini|cropped|ankle[ -]length|knee[ -]length|full[ -]length)\b/i],
  ["Pattern", /\b(solid|plain|printed|floral|striped|checked|checkered|plaid|polka dot|dotted|embroidered|graphic|colou?r-?block(?:ed)?|paisley|geometric)\b/i],
  ["Good for", /\b(casual|formal|party|festive|wedding|office|daily wear|sports|lounge)\b/i],
];

const CARE: readonly [RegExp, readonly string[]][] = [
  [/silk|velvet|cashmere|organza|chanderi/i, ["Wash : Dry clean", "Iron : Low heat, inside out", "Store : Folded, away from sunlight"]],
  [/leather|suede/i, ["Clean : Wipe with a soft dry cloth", "Wash : Do not wash or tumble dry", "Store : On a wide hanger, away from heat"]],
  [/wool/i, ["Wash : Hand wash cold with a mild detergent, or dry clean", "Dry : Flat, in the shade", "Iron : Low heat, with a cloth in between"]],
  [/denim|jeans/i, ["Wash : Machine wash cold, inside out, with dark colours", "Dry : In the shade", "Iron : Medium heat, inside out"]],
  [/linen/i, ["Wash : Machine wash cold on a gentle cycle", "Dry : In the shade", "Iron : Medium heat while slightly damp"]],
  [/satin|chiffon|georgette|crepe|lace|rayon|viscose|modal/i, ["Wash : Hand wash cold, or a gentle cycle in a wash bag", "Dry : In the shade, do not wring", "Iron : Low heat, inside out"]],
  [/polyester|nylon|fleece/i, ["Wash : Machine wash cold", "Dry : In the shade", "Iron : Low heat, avoid prints"]],
  [/cotton|khadi|jersey|knit|twill|corduroy/i, ["Wash : Machine wash cold, inside out, with similar colours", "Dry : In the shade", "Iron : Medium heat, avoid prints"]],
];
const CARE_UNKNOWN = ["Wash : Follow the label inside the piece", "Dry : In the shade", "Iron : Low heat, inside out"];

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const findWord = (words: readonly string[], text: string): string =>
  words.find((word) => new RegExp(`(^|[^a-z])${escape(word.toLowerCase()).replace(/ /g, "[ -]")}($|[^a-z])`).test(text)) ?? "";

/** The title counts more than the description, which often names what a piece goes with. */
function fromTitleFirst(words: readonly string[], name: string, description: string): string {
  const tidy = (text: string) =>
    Object.entries(COLOR_SPELLINGS).reduce((known, [from, to]) => known.replaceAll(from, to), text.toLowerCase());
  return findWord(words, tidy(name)) || findWord(words, tidy(description));
}

/** The shop's own spelling of a category wins, so "Hoodie" does not become a second "Hoodies". */
const toKey = (name: string): string => slugify(name).replace(/-/g, "").replace(/(ss|x|ch)es$/, "$1").replace(/([^s])s$/, "$1");

export function readFacts(name: string, description: string, categories: readonly string[] = []): ProductFacts {
  const text = `${name} ${description}`;
  const garment = GARMENTS.find(([words]) => words.test(name))?.[1] ?? "";
  const category = garment ? categories.find((known) => toKey(known) === toKey(garment)) ?? garment : "";
  const purity = text.match(/\b(100%|pure)\s+([a-z]+(?:\s[a-z]+)?)/i);
  const fabric = fromTitleFirst(FABRICS, name, description);
  const isWomen = WOMEN.test(text) || (!MEN.test(text) && WOMENS_WEAR.test(name));
  const isMen = MEN.test(text.replace(/\bwom[ae]n/gi, ""));
  return {
    color: fromTitleFirst(COLORS, name, description),
    fabric: fabric && purity && new RegExp(escape(fabric), "i").test(purity[2]) ? `100% ${fabric}` : fabric,
    category,
    gender: /\bunisex\b/i.test(text) || (isWomen && isMen) ? "Unisex" : isWomen ? "Women" : isMen ? "Men" : "",
  };
}

/** Sentences about what a piece goes with say nothing about the piece itself. */
const PAIRING = /\b(pairs?|layer (?:it|them)|wear (?:it|them)|tucks?|goes|easy with|made for|dress it|with (?:jeans|chinos|trousers|a tie)|than an?|under an?|over an?)\b/i;
const aboutThePiece = (description: string): string =>
  description.split(/(?<=[.!?])\s+/).filter((sentence) => !PAIRING.test(sentence)).join(" ");

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1).toLowerCase();
const row = (label: string, value: string) => (value.trim() ? [`*${label} : ${value.trim()}*`] : []);

/** The "Care and specifications" text for the product page, in the format the page reads. */
export function writeSpecifications({ name, description, category, gender, color, fabric, type }: DescribedProduct): string {
  const text = `${name}. ${aboutThePiece(description)}`;
  if (!name.trim()) return "";
  const care = CARE.find(([words]) => words.test(fabric || (/\b(jeans|denim)\b/i.test(`${name} ${type}`) ? "denim" : "")))?.[1] ?? CARE_UNKNOWN;
  return [
    "*#Specifications#*",
    ...row("Fabric", fabric),
    ...row("Colour", color),
    ...row("Type", type || category),
    ...row("For", gender),
    ...DETAILS.flatMap(([label, words]) => row(label, capitalize(text.match(words)?.[0] ?? ""))),
    "",
    "*#Care#*",
    ...care.map((line) => `*${line}*`),
  ].join("\n");
}

const MAX_TITLE = 60;
const MAX_DESCRIPTION = 155;

/** Whole words only, so a search result never ends in the middle of one. */
export function shorten(text: string, length: number): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (clean.length <= length) return clean;
  return `${clean.slice(0, length - 1).replace(/\s+\S*$/, "").replace(/[,.;:-]+$/, "")}…`;
}

const ALWAYS_PLURAL = /\b(jeans|trousers|chinos|pants|shorts|joggers|leggings|bottoms|co-ords)$/i;
const singular = (category: string) => ALWAYS_PLURAL.test(category) ? category : category.replace(/([^aeiou])ies$/i, "$1y").replace(/(ss|x|ch)es$/i, "$1").replace(/([^s])s$/i, "$1");
const FOR_WHOM: Record<string, string> = { Women: "for women", Men: "for men", Unisex: "for women and men" };

/** What a search result shows. The store's name is added by the page. */
export function writeSearchTitle({ name, gender, color, category }: DescribedProduct): string {
  if (!name.trim()) return "";
  const said = name.toLowerCase();
  const colour = color && !said.includes(color.toLowerCase()) ? `, ${color.toLowerCase()}` : "";
  const namesGarment = GARMENTS.some(([words]) => words.test(name)) || said.includes(singular(category).toLowerCase());
  const kind = category && !namesGarment ? ` ${singular(category).toLowerCase()}` : "";
  const whom = /\b(women|men|unisex)\b/i.test(name) ? "" : ` ${FOR_WHOM[gender] ?? ""}`;
  return shorten(`${name.trim()}${kind}${whom}${colour}`, MAX_TITLE);
}

export function writeSearchDescription(product: DescribedProduct): string {
  if (!product.name.trim()) return "";
  const { name, description, fabric, color, gender, category } = product;
  const facts = [color, fabric, singular(category)].filter(Boolean).join(" ").toLowerCase();
  const start = description.trim() || `${name.trim()}${facts ? `: a ${facts}` : ""} ${FOR_WHOM[gender] ?? ""}.`;
  const end = " Free delivery and 7-day returns at ReeVibes.";
  return `${shorten(start, MAX_DESCRIPTION - end.length)}${end}`;
}

export function writeKeywords({ name, category, gender, color, fabric, type, brand }: DescribedProduct): string {
  const whom = gender === "Unisex" ? "" : gender.toLowerCase();
  const kind = singular(type || category).toLowerCase();
  const inFabric = kind.includes(fabric.toLowerCase()) ? "" : `${fabric} ${kind}`;
  const words = [name, whom && `${whom}'s ${kind}`, `${color} ${kind}`, inFabric, `${kind} for ${whom || "women and men"}`, brand, category, "buy online India", "ReeVibes"];
  return [...new Set(words.map((word) => word.replace(/\s+/g, " ").trim().toLowerCase()).filter((word) => word && word !== kind))].join(", ");
}
