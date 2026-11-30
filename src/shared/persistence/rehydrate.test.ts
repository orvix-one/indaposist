import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { collectBlobUrls, replaceStrings } from "./rehydrate.ts";

const state = {
  tickets: [{ id: "a", document: { url: "blob:http://x/1", sha256: "f" } }, { id: "b", document: { url: "data:image/svg+xml,..." } }],
  payments: [{ amountCents: 1_000n, receipt: { url: "blob:http://x/2" } }],
  empty: null,
};

describe("enlaces blob", () => {
  it("encuentra los enlaces temporales en cualquier nivel", () => {
    assert.deepEqual([...collectBlobUrls(state)].sort(), ["blob:http://x/1", "blob:http://x/2"]);
  });

  it("reemplaza los enlaces y conserva el resto, incluidos los bigint", () => {
    const next = replaceStrings(state, new Map([["blob:http://x/1", "blob:http://y/9"]]));
    assert.equal(next.tickets[0].document.url, "blob:http://y/9");
    assert.equal(next.tickets[1].document.url, "data:image/svg+xml,...");
    assert.equal(next.payments[0].amountCents, 1_000n);
    assert.equal(next.empty, null);
    assert.equal(state.tickets[0].document.url, "blob:http://x/1");
  });
});
