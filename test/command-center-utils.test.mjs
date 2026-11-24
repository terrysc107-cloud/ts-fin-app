import test from "node:test";
import assert from "node:assert/strict";
import { aggregateContributions, finiteNumber, loadAllPages, publicSourceError, summarizeSettledChannels } from "../lib/command-center-utils.ts";

test("pagination loads more than one page and stops on a short page", async () => {
  const source = Array.from({ length: 1205 }, (_, id) => ({ id }));
  const calls = [];
  const rows = await loadAllPages(async (from, to) => {
    calls.push([from, to]);
    return { data: source.slice(from, to + 1), error: null };
  }, 500);
  assert.equal(rows.length, 1205);
  assert.deepEqual(calls, [[0, 499], [500, 999], [1000, 1499]]);
});

test("pagination handles an empty result", async () => {
  assert.deepEqual(await loadAllPages(async () => ({ data: [], error: null }), 100), []);
});

test("pagination fails closed on a page error", async () => {
  await assert.rejects(loadAllPages(async () => ({ data: null, error: { message: "secret backend detail" } })), /Paginated source query failed/);
});

test("finite numeric normalization preserves zero and rejects invalid values", () => {
  assert.equal(finiteNumber(0), 0);
  assert.equal(finiteNumber("12.5"), 12.5);
  assert.equal(finiteNumber(null), null);
  assert.equal(finiteNumber(""), null);
  assert.equal(finiteNumber(Number.NaN), null);
  assert.equal(finiteNumber(Infinity), null);
});

test("social aggregation keeps one-channel change and drops multi-channel change", () => {
  assert.deepEqual(aggregateContributions([{ value: 10, percentageChange: 5 }]), { value: 10, percentageChange: 5 });
  assert.deepEqual(aggregateContributions([{ value: 10, percentageChange: 5 }, { value: 20, percentageChange: 8 }]), { value: 30, percentageChange: null });
  assert.deepEqual(aggregateContributions([{ value: null, percentageChange: 9 }]), { value: null, percentageChange: null });
});

test("one failed social channel preserves successful channels as partial", () => {
  const result = summarizeSettledChannels([{ status: "fulfilled", value: { id: "ok" } }, { status: "rejected", reason: new Error("provider secret") }]);
  assert.equal(result.status, "partial");
  assert.equal(result.failedCount, 1);
  assert.deepEqual(result.successful, [{ id: "ok" }]);
});

test("public source errors never include raw backend details", () => {
  const publicError = publicSourceError("ATS Supabase");
  assert.equal(publicError, "ATS Supabase metrics unavailable.");
  assert.equal(publicError.includes("secret backend detail"), false);
});
