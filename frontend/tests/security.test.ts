import assert from "node:assert/strict";
import { test } from "node:test";
import { getConfirmation, isYes } from "../src/lib/assistant-confirm";
import { isPrivatePhoto, photoAddress } from "../src/lib/photo-address";
import { isSafeReturnPath } from "../src/lib/return-path";
import { withSecurityHeaders } from "../src/lib/security-headers";

const page = () => new Response("<html></html>", { status: 200, headers: { "Cache-Control": "public, max-age=0" } });

test("every page refuses to be framed and keeps its own caching", async () => {
  const answer = withSecurityHeaders(page(), "https://reevibes.com/cart");
  assert.equal(answer.headers.get("X-Frame-Options"), "DENY");
  assert.match(answer.headers.get("Content-Security-Policy") ?? "", /frame-ancestors 'none'/);
  assert.equal(answer.headers.get("Cache-Control"), "public, max-age=0");
  assert.equal(answer.headers.get("X-Robots-Tag"), null);
  assert.equal(await answer.text(), "<html></html>");
});

test("admin pages are kept out of caches and search engines", () => {
  const answer = withSecurityHeaders(page(), "https://reevibes.com/admin?tab=orders");
  assert.equal(answer.headers.get("Cache-Control"), "no-store");
  assert.match(answer.headers.get("X-Robots-Tag") ?? "", /noindex/);
});

test("signing in never sends anyone to another website", () => {
  for (const path of ["https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", null]) {
    assert.equal(isSafeReturnPath(path), false, String(path));
  }
  assert.equal(isSafeReturnPath("/cart"), true);
});

test("the assistant asks before it removes or changes something", () => {
  for (const intent of ["CLEAR_CART", "DELETE_ADDRESS", "UPDATE_EMAIL"]) assert.ok(getConfirmation({ intent }), intent);
  assert.equal(getConfirmation({ intent: "SHOW_CART" }), null);
  assert.equal(getConfirmation({ intent: "toString" }), null);
  assert.ok(isYes(" Yes! "));
  assert.equal(isYes("yesterday's dress"), false);
});

test("only photos kept on our server are asked for with a session", () => {
  assert.equal(isPrivatePhoto(photoAddress("/api/photos/1")), true);
  assert.equal(isPrivatePhoto("https://images.unsplash.com/a.jpg"), false);
});
