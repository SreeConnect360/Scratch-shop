import assert from "node:assert/strict";
import { test } from "node:test";
import { parseProductInfoMarkup } from "@/lib/data";
import { createBlankDraft, fillFromText, finalizeDraft } from "@/lib/product-draft";
import { readFacts, shorten, writeKeywords, writeSearchDescription, writeSearchTitle, writeSpecifications } from "@/lib/product-facts";
import { readProductRows } from "@/lib/product-import";
import { pageAddress, productHead, writeSitemap } from "@/lib/seo";

const shirt = { name: "Navy Linen Shirt", description: "Relaxed fit men's shirt with full sleeves in pure linen.", category: "Shirts", gender: "Men", color: "Navy", fabric: "100% Linen", type: "", brand: "ReeVibes" };

test("reads what the title and the description say, and nothing else", () => {
  assert.deepEqual(readFacts(shirt.name, shirt.description, ["Shirts"]), { color: "Navy", fabric: "100% Linen", category: "Shirts", gender: "Men" });
  assert.deepEqual(readFacts("Black Hoodie", "", ["Hoodie"]), { color: "Black", fabric: "", category: "Hoodie", gender: "" });
  assert.equal(readFacts("Red Maxi Dress", "Pairs well with gold jewellery").color, "Red");
  assert.equal(readFacts("Red Maxi Dress", "").gender, "Women");
  assert.equal(readFacts("Tee", "For men and women").gender, "Unisex");
  assert.deepEqual(readFacts("Something nice", ""), { color: "", fabric: "", category: "", gender: "" });
});

test("care follows the fabric and the page can read the text", () => {
  const sections = parseProductInfoMarkup(writeSpecifications(shirt));
  assert.deepEqual(sections.map(({ title }) => title), ["Specifications", "Care"]);
  assert.deepEqual(sections[0].rows.map(({ label, value }) => `${label}=${value}`), ["Fabric=100% Linen", "Colour=Navy", "Type=Shirts", "For=Men", "Fit=Relaxed fit", "Sleeves=Full sleeves"]);
  assert.match(sections[1].rows[0].value, /gentle cycle/);
  assert.match(writeSpecifications({ ...shirt, fabric: "", description: "" }), /Follow the label/);
});

test("what a piece goes with is not said about the piece", () => {
  const tee = { ...shirt, name: "Cat T-Shirt", type: "Graphic T-Shirt", category: "T-Shirts", fabric: "", description: "A beige T-shirt with a cat print. Easy with jeans or chinos." };
  assert.match(writeSpecifications(tee), /Follow the label/);
  assert.doesNotMatch(writeSpecifications({ ...tee, name: "Knit Top", description: "An open-knit top. Layer it over a plain top." }), /Plain/);
  assert.match(writeSpecifications({ ...tee, name: "Ripped Jeans", type: "Jeans" }), /dark colours/);
  assert.equal(writeSearchTitle({ ...tee, name: "Khaki Slim Chinos", category: "Pants", color: "Khaki" }), "Khaki Slim Chinos for men");
  assert.match(writeKeywords({ ...tee, name: "Dark Jeans", type: "Jeans", color: "Blue", fabric: "" }), /men's jeans, blue jeans, jeans for men/);
});

test("the owner's own words are never replaced, the shop's are kept up to date", () => {
  const blank = createBlankDraft();
  const first = fillFromText(blank, { ...blank, name: "Blue Cotton Shirt" }, ["Shirts"]);
  assert.deepEqual([first.color, first.fabric, first.category], ["Blue", "Cotton", "Shirts"]);
  const second = fillFromText(first, { ...first, name: "Red Linen Kurta" }, ["Shirts"]);
  assert.deepEqual([second.color, second.fabric, second.category], ["Red", "Linen", "Kurtas"]);
  assert.match(second.details, /Linen/);
  const own = { ...second, color: "Brick", details: "*#Mine#*\n*A : B*" };
  const third = fillFromText(own, { ...own, name: "Green Silk Kurta" }, []);
  assert.deepEqual([third.color, third.details], ["Brick", own.details]);
  assert.match(fillFromText(own, own, [], true).details, /Specifications/);
});

test("an imported row is filled in the same way and says whether cash is allowed", () => {
  const headers = ["Product Name", "Description", "Colour", "Price", "Sizes", "Images URLs", "Cash on Delivery"];
  const [yes, no] = readProductRows([headers, ["Black Cotton Tee for women", "", "Jet", "500", "S", "https://a.b/c.jpg", "Yes"], ["Plain", "", "", "500", "S", "", ""]], []);
  assert.deepEqual([yes.color, yes.fabric, yes.category, yes.gender, yes.codEnabled], ["Jet", "Cotton", "T-Shirts", "Women", true]);
  assert.equal(no.codEnabled, false);
  assert.equal(finalizeDraft(yes, true).codEnabled, true);
});

test("search results get a title and a text of the right length", () => {
  assert.equal(writeSearchTitle(shirt), "Navy Linen Shirt for men");
  assert.equal(writeSearchTitle({ ...shirt, name: "RED MANSION", color: "Red", category: "Shirts" }), "RED MANSION shirt for men");
  assert.ok(writeSearchDescription({ ...shirt, description: "word ".repeat(100) }).length <= 155);
  assert.equal(shorten("one two three", 9), "one two…");
});

const product = (fields: object) => ({ id: "p", name: "Navy <Shirt>", slug: "navy-shirt", house: "ReeVibes", price: "₹1,000", category: "Shirts", gender: "Men", image: "https://img.example/a.jpg?w=1&q=2", images: ["https://img.example/b.jpg"], sizes: ["M"], stockPerSize: { M: 2 }, ...fields }) as never;

test("search engines read the real price and stock, and no text can close the script", () => {
  const { meta, scripts } = productHead(product({ offer: undefined }));
  const data = JSON.parse(scripts[0].children);
  assert.deepEqual([data.offers.price, data.offers.availability, data.image.length], [1000, "https://schema.org/InStock", 2]);
  assert.ok(!scripts[0].children.includes("<"));
  assert.ok(meta.some((entry) => entry.property === "og:image"));
  assert.deepEqual(productHead(product({ visibility: "HIDDEN" })).meta[1], { name: "robots", content: "noindex" });
});

test("the sitemap lists every product with its photos, and no hidden one", () => {
  const xml = writeSitemap([product({}), product({ slug: "secret", visibility: "HIDDEN" })], [{ slug: "summer" }, { slug: "draft", hidden: true }]);
  assert.match(xml, /<loc>https:\/\/reevibes\.com\/product\/navy-shirt<\/loc>/);
  assert.match(xml, /a\.jpg\?w=1&amp;q=2/);
  assert.match(xml, /collections\/summer/);
  assert.match(xml, /categories\/men\/shirts/);
  assert.doesNotMatch(xml, /secret|draft|login|logo/);
});

test("each page has one address, and private pages stay out of search", () => {
  assert.deepEqual(pageAddress("/categories", { gender: "Men" }), { url: "https://reevibes.com/categories/men", isListed: true });
  assert.deepEqual(pageAddress("/", {}), { url: "https://reevibes.com", isListed: true });
  assert.equal(pageAddress("/categories", { q: "red" }).isListed, false);
  assert.equal(pageAddress("/orders", {}).isListed, false);
});
