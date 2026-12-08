import test from "node:test";
import assert from "node:assert/strict";
import {
  accountEntityMap,
  classifyAccount,
  duplicateAccountIds,
  oneOffReason,
  partitionAccounts,
  personalSpendRows,
  spendPace,
  summarizeAccounts,
} from "../lib/money.ts";

const account = (overrides = {}) => ({
  account_id: crypto.randomUUID(),
  account_name: "Personal checking",
  mask: "1234",
  account_type: "depository",
  account_subtype: "checking",
  current_balance: 100,
  limit_balance: null,
  last_updated: "2026-12-05T12:00:00Z",
  ...overrides,
});

const spend = (overrides = {}) => ({
  id: crypto.randomUUID(),
  account_id: "personal-1",
  date: "2026-12-04",
  name: "Purchase",
  merchant_name: "Merchant",
  amount: 25,
  entity: "personal",
  domain_tag: "personal_lifestyle",
  category_detailed: "GENERAL_MERCHANDISE_OTHER_GENERAL_MERCHANDISE",
  note: null,
  flags: { direction: "outflow" },
  ...overrides,
});

test("account entity mapping preserves reviewed business masks when the table is partial", () => {
  const map = accountEntityMap([{ mask: "2196", entity: "sag" }]);
  assert.equal(map.get("1000"), "ats");
  assert.equal(map.get("1110"), "lts");
  assert.equal(map.get("2196"), "sag");
});

test("explicitly business-named unknown accounts are quarantined, not called personal", () => {
  const map = accountEntityMap([]);
  assert.equal(classifyAccount(account({ account_name: "BUSINESS 1ST MTG", mask: "0101" }), map), "unclassified");
  assert.equal(classifyAccount(account({ account_name: "FREE BUSINESS CHECKING", mask: "8126" }), map), "unclassified");
  assert.equal(classifyAccount(account({ account_name: "PFCU CHECKING", mask: "5522" }), map), "personal");
});

test("personal account projection excludes mapped and unclassified business accounts", () => {
  const rows = [
    account({ account_id: "p", current_balance: 500 }),
    account({ account_id: "ats", account_name: "Business Gold", mask: "1000", account_type: "credit", account_subtype: "credit card", current_balance: 900 }),
    account({ account_id: "unknown-business", account_name: "BUS COMPLETE CHK", mask: "8126", current_balance: 70 }),
  ];
  const parts = partitionAccounts(rows, accountEntityMap([]));
  assert.deepEqual(parts.personal.map((x) => x.account_id), ["p"]);
  assert.deepEqual(parts.business.map((x) => x.account_id), ["ats"]);
  assert.deepEqual(parts.unclassified.map((x) => x.account_id), ["unknown-business"]);
  assert.equal(summarizeAccounts(parts.personal).cash, 500);
  assert.equal(summarizeAccounts(rows).cardBalance, 900);
});

test("duplicate and business transactions do not affect personal spend pace", () => {
  const rows = [
    spend({ id: "p", account_id: "personal-1", amount: 100 }),
    spend({ id: "mirror", account_id: "duplicate-1", amount: 100 }),
    spend({ id: "business", account_id: "business-1", entity: "ats", amount: 500 }),
    spend({ id: "override", account_id: "business-1", entity: "personal", amount: 40 }),
  ];
  const scoped = personalSpendRows(rows, new Set(["duplicate-1"]));
  assert.deepEqual(scoped.map((x) => x.id), ["p", "override"]);
  const pace = spendPace(scoped, new Date("2026-12-05T12:00:00Z"));
  assert.equal(pace.yesterdaySpend, 140);
  assert.equal(pace.mtdSpend, 140);
  assert.deepEqual(pace.yesterdayTop.map((x) => x.amount), [100, 40]);
});

test("tax and reimbursable one-offs stay visible but do not inflate recurring spend", () => {
  const regular = spend({ id: "regular", amount: 100 });
  const tax = spend({
    id: "tax",
    amount: 500,
    category_detailed: "GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT",
    domain_tag: "tax_legal",
  });
  const reimbursable = spend({ id: "reimbursable", amount: 250, note: "One-off family reimbursement expected" });
  const pace = spendPace([regular, tax, reimbursable], new Date("2026-12-05T12:00:00Z"));
  assert.equal(pace.yesterdaySpend, 100);
  assert.equal(pace.mtdSpend, 100);
  assert.equal(oneOffReason(tax), "Tax payment");
  assert.equal(oneOffReason(reimbursable), "One-off or reimbursable charge");
});

test("duplicate account heuristic removes one exact mirrored Plaid link", () => {
  const rows = [account({ account_id: "a" }), account({ account_id: "b" })];
  assert.deepEqual([...duplicateAccountIds(rows)], ["b"]);
});
