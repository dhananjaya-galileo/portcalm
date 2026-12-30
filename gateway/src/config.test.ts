import test from "node:test";
import assert from "node:assert/strict";
import { loadConfig } from "./config";

const ok = { GATEWAY_SECRET: "s", TARGET_URL: "http://b", FRONTEND_URL: "http://f" };

test("loads when all variables are set", () => {
  const c = loadConfig(ok);
  assert.deepEqual(c.frontendOrigins, ["http://f"]);
  assert.equal(c.gatewaySecret, "s");
});

test("rejects missing GATEWAY_SECRET, naming it but not leaking values", () => {
  assert.throws(
    () => loadConfig({ ...ok, GATEWAY_SECRET: undefined }),
    (e: Error) => e.message.includes("GATEWAY_SECRET") && !e.message.includes("http://")
  );
});

test("rejects missing FRONTEND_URL and TARGET_URL", () => {
  assert.throws(() => loadConfig({ ...ok, FRONTEND_URL: "" }), /FRONTEND_URL/);
  assert.throws(() => loadConfig({ ...ok, TARGET_URL: "  " }), /TARGET_URL/);
});

test("splits comma separated origins", () => {
  const c = loadConfig({ ...ok, FRONTEND_URL: "http://a, http://b" });
  assert.deepEqual(c.frontendOrigins, ["http://a", "http://b"]);
});

test("rejects FRONTEND_URL with no usable origin", () => {
  assert.throws(() => loadConfig({ ...ok, FRONTEND_URL: " , " }), /FRONTEND_URL/);
});
