import { test } from "node:test";
import assert from "node:assert/strict";
import axios from "axios";
// oxlint-disable-next-line no-restricted-imports -- Runs in Node before editor aliases are available.
import { localPath, setupApiInterceptors } from "./transport.ts";

test("no alternate origin or protocol is accepted", async () => {
  const client = axios.create({ baseURL: "/" });
  setupApiInterceptors(client);
  for (const address of [
    "https://evil.invalid",
    "http://192.168.0.1",
    "//server.local",
    "ws://[::1]",
    "http://127.0.0.1:3000",
  ]) {
    assert.throws(() => localPath(address + "/api/v1/info/status"));
    await assert.rejects(
      client.get("/api/v1/info/status", { baseURL: address }),
      /Remote backend/,
    );
  }
  assert.throws(() => localPath("/api/v1/../../login"));
  assert.equal(
    localPath("/api/v1/general/merge-pdfs"),
    "/api/v1/general/merge-pdfs",
  );
});
