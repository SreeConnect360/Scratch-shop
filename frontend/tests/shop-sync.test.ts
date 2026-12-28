import assert from "node:assert/strict";
import { test } from "node:test";
import { ADMIN_ADDRESS_SCRIPT } from "../src/lib/admin-script";
import { isListed } from "../src/lib/bag";
import { atMostEvery, isChangeNotice, LAST_CHANGE_KEY } from "../src/lib/shop-sync";

test("a tab ignores another tab's saved copy and listens only for real changes", () => {
  assert.equal(isChangeNotice("reevibes:portal:v3"), false);
  assert.equal(isChangeNotice(null), false);
  assert.equal(isChangeNotice(LAST_CHANGE_KEY), true);
});

test("a flood of notices causes one reload per period", () => {
  let time = 0;
  let runs = 0;
  let due: { run: () => void; at: number } | null = null;
  const notice = atMostEvery(3000, () => runs++, {
    now: () => time,
    later: (run, ms) => { due = { run, at: time + ms }; },
  });
  for (time = 0; time < 60_000; time += 10) {
    const next = due as { run: () => void; at: number } | null;
    if (next && next.at <= time) { due = null; next.run(); }
    notice();
  }
  assert.equal(runs, 20);
});

test("the last notice in a period is not lost", () => {
  let time = 0;
  let runs = 0;
  const later: (() => void)[] = [];
  const notice = atMostEvery(3000, () => runs++, { now: () => time, later: (run) => later.push(run) });
  notice();
  time = 100;
  notice();
  assert.equal(runs, 1);
  time = 3000;
  later.forEach((run) => run());
  assert.equal(runs, 2);
});

test("a hidden, draft or deleted piece cannot be opened from its link", () => {
  assert.equal(isListed({ status: "PUBLISHED", visibility: "VISIBLE" }), true);
  assert.equal(isListed({}), true);
  assert.equal(isListed({ status: "PUBLISHED", visibility: "HIDDEN" }), false);
  assert.equal(isListed({ status: "draft" }), false);
  assert.equal(isListed({ status: "DELETED" }), false);
});

test("the admin address opens the panel and sends shop pages to the shop", () => {
  const openedAt = (address: string): string | null => {
    const { hostname, pathname, search } = new URL(address);
    let target: string | null = null;
    const location = { hostname, pathname, search, replace: (to: string) => { target = to; } };
    new Function("window", ADMIN_ADDRESS_SCRIPT)({ location });
    return target;
  };
  assert.equal(openedAt("https://adminsree.reevibes.com/"), "/admin");
  assert.equal(openedAt("https://adminsree.reevibes.com/admin?tab=orders"), null);
  assert.equal(openedAt("https://adminsree.reevibes.com/cart?a=1"), "https://reevibes.com/cart?a=1");
  assert.equal(openedAt("https://reevibes.com/"), null);
});
