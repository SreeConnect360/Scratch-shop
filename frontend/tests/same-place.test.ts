import assert from "node:assert/strict";
import { test } from "node:test";
import { getSamePlace } from "../src/lib/same-place";

const redirect = (location: string, status = 307) => new Response(null, { status, headers: { location } });

test("a redirect that only drops the params is answered on the spot", () => {
  assert.equal(getSamePlace("https://reevibes.com/search/red?q=red", redirect("/search/red")), "https://reevibes.com/search/red");
  assert.equal(getSamePlace("https://reevibes.com/orders?tab=orders", redirect("https://reevibes.com/orders")), "https://reevibes.com/orders");
});

test("every other answer stays as it is", () => {
  assert.equal(getSamePlace("https://reevibes.com/search?q=red", redirect("/search/red")), null);
  assert.equal(getSamePlace("https://reevibes.com/a?x=1&y=2", redirect("/a?x=1")), null);
  assert.equal(getSamePlace("https://reevibes.com/a", redirect("/a")), null);
  assert.equal(getSamePlace("https://reevibes.com/a?x=1", redirect("https://other.example/a")), null);
  assert.equal(getSamePlace("https://reevibes.com/a?x=1", new Response("page")), null);
});
