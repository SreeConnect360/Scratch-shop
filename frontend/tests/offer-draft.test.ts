import assert from "node:assert/strict";
import { test } from "node:test";
import { BLANK_OFFER, couponToDraft, draftToCoupon, draftToGiftCard, getOfferProblems, getOfferStatus } from "../src/lib/offer-draft.ts";

const draft = { ...BLANK_OFFER, code: " diwali20 ", value: "20" };

test("an empty limit and last day are saved as no limit", () => {
  const coupon = draftToCoupon(draft);
  assert.deepEqual([coupon.code, coupon.usageLimit, coupon.expiryDate], ["DIWALI20", -1, "unlimited"]);
  const card = draftToGiftCard(draft);
  assert.deepEqual([card.usageType, card.usageLimit, card.validityType, card.expiryDate], ["unlimited", undefined, "unlimited", undefined]);
});

test("a saved coupon opens with the same details", () => {
  const typed = { ...draft, code: "DIWALI20", category: "Tops", brand: "ReeVibes", limit: "50", lastDay: "2027-01-31" };
  assert.deepEqual(couponToDraft({ ...draftToCoupon(typed), active: true }), typed);
});

test("refuses a code in use, a discount above 100% and a broken limit", () => {
  assert.deepEqual(getOfferProblems(draft, ["OTHER"]), {});
  assert.ok(getOfferProblems(draft, ["Diwali20"]).code);
  assert.ok(getOfferProblems({ ...draft, code: "TWO WORDS" }, []).code);
  assert.ok(getOfferProblems({ ...draft, value: "120" }, []).value);
  assert.deepEqual(getOfferProblems({ ...draft, value: "120", type: "fixed" }, []), {});
  assert.ok(getOfferProblems({ ...draft, limit: "1.5" }, []).limit);
});

test("a coupon still works on its last day and stops after it", () => {
  const offer = { isOn: true, lastDay: "2026-12-31", limit: 2, used: 1 };
  assert.equal(getOfferStatus(offer, "2026-12-31"), "Active");
  assert.equal(getOfferStatus(offer, "2027-01-01"), "Expired");
  assert.equal(getOfferStatus({ ...offer, used: 2 }, "2026-12-31"), "Used up");
  assert.equal(getOfferStatus({ ...offer, isOn: false }, "2026-12-31"), "Paused");
});
