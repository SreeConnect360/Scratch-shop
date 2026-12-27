import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { askApp, followBackButton, isInApp, tellApp } from "@/lib/native-app";

const page = globalThis as unknown as { window?: Record<string, any> };
const openInApp = () => {
  const sent: any[] = [];
  page.window = { ReeVibesApp: { postMessage: (message: string) => sent.push(JSON.parse(message)) } };
  return sent;
};

afterEach(() => {
  delete page.window;
});

test("knows the app from a browser", () => {
  assert.equal(isInApp(), false);
  page.window = {};
  assert.equal(isInApp(), false);
  openInApp();
  assert.equal(isInApp(), true);
});

test("matches every answer to its own question", async () => {
  const sent = openInApp();
  const account = askApp("googleSignIn", null);
  const push = askApp("pushStatus", null);
  page.window!.__reevibesAnswer(sent[1].id, null, { isAllowed: false, token: null });
  page.window!.__reevibesAnswer(sent[0].id, null, "proof");
  assert.equal(await account, "proof");
  assert.deepEqual(await push, { isAllowed: false, token: null });
});

test("passes on the app's own explanation of a problem", async () => {
  const sent = openInApp();
  const payment = askApp("pay", {});
  page.window!.__reevibesAnswer(sent[0].id, "The payment did not go through.", null);
  await assert.rejects(payment, /did not go through/);
});

test("messages without an answer do nothing in a browser", () => {
  page.window = {};
  tellApp("tap");
  const sent = openInApp();
  tellApp("theme", "light");
  assert.deepEqual(sent, [{ id: 0, name: "theme", input: "light" }]);
});

test("the back button closes an open window before leaving the page", () => {
  openInApp();
  const keys: string[] = [];
  let hasWindow = true;
  const site = globalThis as any;
  const before = { document: site.document, KeyboardEvent: site.KeyboardEvent };
  site.document = { querySelector: () => (hasWindow ? {} : null), dispatchEvent: (event: { key: string }) => keys.push(event.key) };
  site.KeyboardEvent = class { key: string; constructor(_: string, { key }: { key: string }) { this.key = key; } };
  try {
    const stop = followBackButton();
    assert.equal(page.window!.__reevibesBack(), true);
    hasWindow = false;
    assert.equal(page.window!.__reevibesBack(), false);
    assert.deepEqual(keys, ["Escape"]);
    stop();
    assert.equal(page.window!.__reevibesBack, undefined);
  } finally {
    Object.assign(site, before);
  }
});
