import assert from "node:assert/strict";
import test from "node:test";
import { clientIp } from "../src/middlewares/operational.middleware.js";

test("the address nginx passes on counts only when the connection comes from this machine", () => {
  const ip = (remoteAddress: string | undefined, real?: string) => clientIp({ socket: { remoteAddress }, headers: real === undefined ? {} : { "x-real-ip": real } });
  assert.equal(ip("127.0.0.1", "203.0.113.7"), "203.0.113.7");
  assert.equal(ip("::ffff:127.0.0.1", "203.0.113.7"), "203.0.113.7");
  assert.equal(ip("::1", "2001:db8::1"), "2001:db8::1");
  assert.equal(ip("198.51.100.4", "203.0.113.7"), "198.51.100.4");
  assert.equal(ip("127.0.0.1"), "127.0.0.1");
  assert.equal(ip(undefined), "unknown");
});
