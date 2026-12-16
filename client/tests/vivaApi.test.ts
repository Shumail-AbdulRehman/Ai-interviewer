import assert from "node:assert/strict";
import { test } from "node:test";
import { AxiosError, AxiosHeaders } from "axios";
import { toApiError } from "../src/lib/vivaTypes.ts";

test("an axios 422 preserves the server's capacity error and minute counts", () => {
  const config = { headers: new AxiosHeaders() };
  const error = new AxiosError("Request failed with status code 422", "ERR_BAD_REQUEST", config, undefined, {
    status: 422,
    statusText: "Unprocessable Content",
    config,
    headers: new AxiosHeaders(),
    data: {
      code: "NOT_ENOUGH_TIME",
      error: "Choose a longer interview window.",
      details: { needed: 120, available: 90 },
    },
  });

  assert.deepEqual(toApiError(error), {
    code: "NOT_ENOUGH_TIME",
    message: "Choose a longer interview window.",
    details: { needed: 120, available: 90 },
  });
});

test("an axios network failure is mapped to NETWORK", () => {
  assert.deepEqual(toApiError(new AxiosError("Network Error", "ERR_NETWORK")), {
    code: "NETWORK",
    message: "Network Error",
    details: undefined,
  });
});
