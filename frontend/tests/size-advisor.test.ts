import assert from "node:assert/strict";
import { test } from "node:test";
import { formatRange, getSizeChart, getWear } from "../src/lib/size-chart";
import { adviseSize, AVERAGE_BODY, toFeet, toPounds, type Body } from "../src/lib/size-fit";
import { parseProfile } from "../src/lib/size-profile";

const shirt = { category: "Shirts", gender: "Men", sizes: ["L", "S", "XL", "M"] };
const jeans = { category: "Pants", type: "Jeans", gender: "Men", sizes: ["30", "32", "34", "36"] };
const trousers = { category: "Bottoms", gender: "Women", sizes: ["26", "28", "30", "32"] };
const dress = { category: "Dresses", gender: "Women", sizes: ["XS", "S", "M", "L"] };
const man = (change: Partial<Body> = {}): Body => ({ ...AVERAGE_BODY.Men, height: 178, weight: 75, ...change });
const woman = (change: Partial<Body> = {}): Body => ({ ...AVERAGE_BODY.Women, height: 165, weight: 60, ...change });
const best = (piece: Parameters<typeof getSizeChart>[0], body: Body) => adviseSize(getSizeChart(piece), getWear(piece), body)?.best.size;

test("tops, bottoms and dresses are measured in different places", () => {
  assert.equal(getWear(shirt), "top");
  assert.equal(getWear(jeans), "bottom");
  assert.equal(getWear({ category: "New in", type: "Skirt" }), "bottom");
  assert.equal(getWear(dress), "dress");
  assert.deepEqual(Object.keys(getSizeChart(shirt)[0]), ["size", "chest", "waist", "length"]);
  assert.deepEqual(Object.keys(getSizeChart(jeans)[0]), ["size", "waist", "hips", "thigh", "inseam"]);
});

test("the chart lists the sizes of the piece, smallest first", () => {
  assert.deepEqual(getSizeChart(shirt).map(({ size }) => size), ["S", "M", "L", "XL"]);
  assert.equal(formatRange(getSizeChart(shirt)[1].chest!, "cm"), "96–101");
  assert.equal(formatRange(getSizeChart(jeans)[1].waist!, "in"), "31–33");
});

test("sizes without measurements get no chart", () => {
  assert.deepEqual(getSizeChart({ category: "Shirts", sizes: ["Free size"] }), []);
  assert.deepEqual(getSizeChart({ category: "Shoes", sizes: ["8", "9"] }), []);
  assert.deepEqual(getSizeChart({ category: "Shirts" }), []);
  assert.equal(adviseSize([], "top", man()), null);
});

test("known bodies get the size they wear", () => {
  assert.equal(best(shirt, man()), "M");
  assert.equal(best(shirt, man({ height: 183, weight: 64 })), "S");
  assert.equal(best(shirt, man({ weight: 95 })), "XL");
  assert.equal(best(jeans, man()), "32");
  assert.equal(best(trousers, woman()), "28");
  assert.equal(best(dress, woman()), "M");
});

test("a heavier body never gets a smaller size", () => {
  for (const [piece, body] of [[shirt, man], [jeans, man], [trousers, woman], [dress, woman]] as const) {
    const order = getSizeChart(piece).map(({ size }) => size);
    let previous = 0;
    for (let weight = 35; weight <= 160; weight++) {
      const index = order.indexOf(best(piece, body({ weight }))!);
      assert.ok(index >= previous, `${order[previous]} then ${order[index]} at ${weight} kg`);
      previous = index;
    }
  }
});

test("shape and taste move the advice", () => {
  assert.equal(best(shirt, man({ preference: "relaxed" })), "L");
  assert.equal(best(shirt, man({ chest: 1, stomach: 1 })), "L");
  assert.equal(best(jeans, man({ stomach: 1 })), "34");
});

test("bodies outside the range are told so", () => {
  const heavy = adviseSize(getSizeChart(jeans), "bottom", man({ weight: 150 }))!;
  assert.equal(heavy.best.size, "36");
  assert.match(heavy.explanation, /largest size/);
  assert.equal(heavy.best.areas[0].word, "Tight");
  const light = adviseSize(getSizeChart(shirt), "top", man({ weight: 40 }))!;
  assert.match(light.explanation, /smallest size/);
});

test("a saved profile is only used when it makes sense", () => {
  assert.deepEqual(parseProfile(JSON.stringify(man())), man());
  for (const bad of [null, "", "{", "[]", '{"department":"Men","height":9,"weight":70}', '{"department":"toString","height":170,"weight":70}']) {
    assert.equal(parseProfile(bad), null, String(bad));
  }
});

test("other units", () => {
  assert.equal(toFeet(165), "5′5″");
  assert.equal(toFeet(182.5), "6′0″");
  assert.equal(toPounds(75), 165);
});
