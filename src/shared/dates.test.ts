import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatDate, todayInLaPaz } from "./dates.ts";

describe("fechas", () => {
  it("toma el día en hora de Bolivia (UTC−4)", () => {
    assert.equal(todayInLaPaz(new Date("2026-12-01T03:30:00Z")), "2026-11-30");
    assert.equal(todayInLaPaz(new Date("2026-12-01T04:30:00Z")), "2026-12-01");
  });

  it("muestra la fecha corta en español", () => {
    assert.match(formatDate("2026-11-05"), /^05 nov\.? 2026$/);
    assert.match(formatDate("2026-11-05T08:30"), /^05 nov\.? 2026$/);
    assert.equal(formatDate(""), "—");
    assert.equal(formatDate("sin fecha"), "—");
  });
});
