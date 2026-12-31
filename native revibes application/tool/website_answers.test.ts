// Writes what the website's own rules answer, for test/website_parity_test.dart. Run it from frontend/ (see README).
import { test } from "node:test";
import { writeFileSync } from "node:fs";
import { getProductPricing } from "../../frontend/src/lib/product-pricing";
import { getGroupName } from "../../frontend/src/lib/product-groups";
import { slugify } from "../../frontend/src/lib/slug";
import { getSizeChart, getWear } from "../../frontend/src/lib/size-chart";
import { adviseSize } from "../../frontend/src/lib/size-fit";
import { getCouponDiscount } from "../../frontend/src/lib/supabase-coupons";
import { readAddress, writeAddress } from "../../frontend/src/lib/saved-address";
import { readOffer, withOffer } from "../../frontend/src/lib/quick-offer";
import { searchProducts } from "../../frontend/src/lib/shop-search";
import { suggestFor } from "../../frontend/src/lib/related-products";

test("write the answers", () => {
  const pricing = [[999, 2499, 60], [599, 799, 25], [1000, 0, 15], [1000, 1000, 15], [500, 400, 0], [333, 0, 33], [1299, 1699, 0]]
    .map(([price, originalPrice, discount]) => ({ in: [price, originalPrice, discount], out: getProductPricing({ price, originalPrice, discount }) }));
  const groups = ["Pants", "Hoodie", "T-Shirt", "Tee", "Shirts", "cargo pants", "Maxi Dress", "blouse", "saree", "Tops", "Jeans", "Accessories"].map((name) => ({ in: name, out: getGroupName(name) }));
  const slugs = ["Black Hoodie", "Café — Noir", "  RED MANSION Shirt ", "100% Cotton, Tee!", "A--B", "é"].map((name) => ({ in: name, out: slugify(name) }));
  const coupons = [["percentage", 20, 999], ["percentage", 15, 333], ["fixed", 400, 250], ["fixed", 400, 1200], ["wallet", 500, 900]]
    .map(([type, discount, amount]) => ({ in: [type, discount, amount], out: getCouponDiscount(amount as number, { type, discount } as never) }));
  const pieces = [
    { category: "T-Shirts", type: "T-Shirt", gender: "Men", sizes: ["XL", "S", "M", "L"] },
    { category: "Pants", type: "Pants", gender: "Men", sizes: ["30", "32", "34", "36"] },
    { category: "Bottoms", type: "Bottoms", gender: "Women", sizes: ["26", "28", "30", "32"] },
    { category: "Dresses", type: "Dresses", gender: "Women", sizes: ["XS", "S", "M", "L", "2XL"] },
    { category: "Shirts", type: "Shirts", gender: "Unisex", sizes: ["M", "Free size"] },
  ];
  const sizes = pieces.map((piece) => {
    const chart = getSizeChart(piece);
    const advice = [];
    for (const department of ["Women", "Men"] as const) for (const height of [145, 160, 172, 188, 205]) for (const weight of [42, 58, 71, 90, 130]) {
      for (const [chest, stomach, hips, legs, preference] of [[0, 0, 0, 0, "designed"], [1, -1, 1, 0, "close"], [-1, 1, 0, 1, "relaxed"]] as const) {
        const body = { department, height, weight, chest, stomach, hips, legs, preference };
        advice.push({ body, out: adviseSize(chart, getWear(piece), body as never) });
      }
    }
    return { piece, chart, advice };
  });
  const owner = { name: "Asha Rao", phone: "9876543210" };
  const addresses = [
    JSON.stringify({ name: "A", phone: "1", street: "12 Lake Road", city: "Kakinada", district: "Kakinada", state: "Andhra Pradesh", pincode: "533001" }),
    "12 Lake Road, Bhanugudi, Kakinada, East Godavari, Andhra Pradesh - 533001", "Flat 4, Bengaluru, Karnataka 560001", "Home, Pune", "just text",
    { full_name: "B", street_address: "9 Hill St", zip: 411001, city: "Pune", state: "Maharashtra" }, { raw: "Flat 4, Bengaluru, Karnataka 560001" },
  ].map((saved) => { const read = readAddress(saved, owner); return { in: saved, out: read, written: writeAddress(read) }; });
  const offers = [[999, 2499, 1, 599, 10, 3], [999, 0, 1, 599, 10, 10], [999, 0, 1, 1200, 10, 0], [1000, 0, 0, 500, 10, 0], [1999, 2499, 1, 1499, 5, 4]].map(([price, original_price, has, offer_price, offer_limit, offer_used]) => {
    const row = { id: "o", name: "Offer", price, original_price, discount: 0, offer_id: has ? "x" : null, offer_price, offer_limit, offer_used };
    return { in: row, out: getProductPricing(withOffer({ price, originalPrice: original_price, discount: 0 } as never, readOffer(row))) };
  });
  const products = [
    ["a", "Navy Linen Shirt", "Zara", "Shirts", "Men", "Navy", "Linen", 1299, ["S", "M", "L"], "A cool shirt for hot days."],
    ["b", "Black Hoodie", "Louis Philippe", "Hoodies", "Men", "Black", "Cotton", 999, ["M", "XL"], "Warm and soft."],
    ["c", "Red Midi Dress", "H&M", "Dresses", "Women", "Red", "Viscose", 1799, ["S", "M"], "For parties and summer evenings."],
    ["d", "Khaki Cargo Pants", "Levis", "Pants", "Men", "Khaki", "Cotton", 1499, ["30", "32"], "Six pockets."],
    ["e", "White Cotton T-Shirt", "Zara", "T-Shirts", "Women", "White", "Cotton", 499, ["S", "L"], "The plain one."],
    ["f", "Noir Silk Top", "Dior", "Tops", "Women", "", "Silk", 2499, ["S"], "Evening wear."],
  ].map(([id, name, house, category, gender, color, material, price, sizes_json, description]) => ({ id, name, house, brand: house, category, type: category, gender, color, material, price, original_price: 0, discount: 0, sizes_json, description, tag: "", tags_json: [] }));
  const listed = products.map(({ sizes_json, original_price, tags_json, ...product }) => ({ ...product, sizes: sizes_json, originalPrice: original_price, tags: tags_json }));
  const search = {
    products,
    answers: ["shirt", "shrit", "blck hoodie", "red dress under 1500", "women cotton", "zara", "cargos 32", "black", "summer", "hoddies for men", "size m", "white tshirt", "pnts", "nothing like this", "linnen shirts under 1300", "dior silk"].map((words) => {
      const { exact, near, corrected } = searchProducts(listed as never, words);
      return { in: words, out: { exact: exact.map(({ id }) => id), near: near.map(({ id }) => id), corrected } };
    }),
  };
  const [houses, categories, genders] = [["Zara", "Dior", "Zara", "H&M"], ["Shirts", "Dresses", "Pants", "Hoodie", "Tops"], ["Men", "Women", "Unisex"]];
  const rail = [...Array(20)].map((_, index) => ({ id: `r${index}`, name: `Piece ${index}`, house: houses[index % 4], category: categories[index % 5], type: categories[index % 5], gender: genders[index % 3], price: 1000, sizes_json: ["M"], stock_per_size_json: { M: index % 7 === 0 ? 0 : 4 } }));
  const pieces20 = rail.map(({ sizes_json, stock_per_size_json, ...piece }) => ({ ...piece, sizes: sizes_json, stockPerSize: stock_per_size_json }));
  const suggestions = { products: rail, answers: [undefined, 0, 1, 3, 7, 19].map((index) => ({ in: index ?? -1, out: suggestFor(index === undefined ? undefined : pieces20[index] as never, pieces20 as never, 8).map(({ title, products }) => ({ title, ids: products.map(({ id }) => id) })) })) };
  writeFileSync(process.env.ANSWERS!, JSON.stringify({ pricing, groups, slugs, coupons, sizes, addresses, offers, search, suggestions }));
});
