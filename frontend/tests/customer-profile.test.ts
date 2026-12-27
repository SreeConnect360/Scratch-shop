import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { saveCustomerProfile } from "@/lib/customer-profile";
import { getContactPhone, splitPhone } from "@/lib/phone";

const CODES = [{ code: "+91", digits: 10 }, { code: "+1", digits: 10 }, { code: "+971", digits: 9 }];
const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

function answer(table: () => Response, backend: () => Response): string[] {
  const calls: string[] = [];
  globalThis.fetch = (async (url: unknown, init?: RequestInit) => {
    calls.push(`${init?.method} ${String(init?.body)}`);
    return String(url).includes("/rest/v1/") ? table() : backend();
  }) as typeof fetch;
  return calls;
}
const reply = (body: unknown, status = 200) => () => new Response(JSON.stringify(body), { status });

test("sends the phone to both the shared table and the backend", async () => {
  const calls = answer(reply([{ id: "USR-1" }]), reply({}));
  await saveCustomerProfile("USR-1", { phone: "+91 9876543210" });
  assert.equal(calls.length, 2);
  assert.ok(calls.every(call => call.includes('"phone":"+91 9876543210"')));
});

test("still succeeds through the backend when the direct save stores no row", async () => {
  answer(reply([]), reply({}));
  await saveCustomerProfile("USR-1", { phone: "1" });
});

test("reports a failure when neither place stored the phone", async () => {
  answer(reply([]), reply({}, 401));
  await assert.rejects(saveCustomerProfile("USR-1", { phone: "1" }), /could not be saved/);
});

test("splits saved phone numbers in every format found in the store", () => {
  assert.deepEqual(splitPhone("+91 9876543210", CODES), { code: "+91", number: "9876543210" });
  assert.deepEqual(splitPhone("+971 501234567", CODES), { code: "+971", number: "501234567" });
  assert.deepEqual(splitPhone("09876543210", CODES), { code: "+91", number: "9876543210" });
  assert.deepEqual(splitPhone("919876543210", CODES), { code: "+91", number: "9876543210" });
  assert.deepEqual(splitPhone(undefined, CODES), { code: "+91", number: "" });
});

test("uses an address phone only when the profile has none", () => {
  const addresses = ["plain text", JSON.stringify({ phone: "222" })];
  assert.deepEqual(getContactPhone("111", addresses), { phone: "111", isFromAddress: false });
  assert.deepEqual(getContactPhone("", addresses), { phone: "222", isFromAddress: true });
  assert.deepEqual(getContactPhone("", []), { phone: "", isFromAddress: false });
});
