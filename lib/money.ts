import type { SupabaseClient } from "@supabase/supabase-js";

// Port of Founder OS scripts/finance_summary.py so the dashboard and the 06:05
// Money Brief agree to the dollar. If you change the rules here, change them there.
// No path aliases or non-erasable TS: scripts/hq-push.mjs imports this file directly
// with Node's type stripping, so the nightly snapshot uses the same math as the page.

export const CLIENT_ID = "a1000000-0000-0000-0000-000000000001";

export type Account = {
  account_id: string;
  account_name: string | null;
  mask: string | null;
  account_type: string | null;
  account_subtype: string | null;
  current_balance: number | string | null;
  limit_balance: number | string | null;
  last_updated: string | null;
};

export type SpendRow = {
  id: string;
  account_id: string;
  date: string;
  name: string | null;
  merchant_name: string | null;
  amount: number | string;
  entity: string | null;
  domain_tag: string | null;
  category_detailed: string | null;
  note: string | null;
  flags: { direction?: string } | null;
};

export type AccountEntity = "personal" | "ats" | "lts" | "sag" | "unclassified";

const REVIEWED_BUSINESS_ENTITIES = new Map<string, Exclude<AccountEntity, "personal" | "unclassified">>([
  ["1000", "ats"],
  ["0955", "ats"],
  ["1110", "lts"],
  ["6450", "lts"],
  ["2196", "sag"],
]);

/** Database mappings win; the reviewed seed remains a fail-safe if that table is partial. */
export function accountEntityMap(rows: { mask: string; entity: string }[]) {
  const map = new Map<string, AccountEntity>(REVIEWED_BUSINESS_ENTITIES);
  for (const row of rows) {
    if (row.mask && ["ats", "lts", "sag"].includes(row.entity)) map.set(row.mask, row.entity as AccountEntity);
  }
  return map;
}

/** Unknown accounts with explicit business naming are quarantined instead of called personal. */
export function classifyAccount(a: Account, entities: Map<string, AccountEntity>): AccountEntity {
  const mapped = a.mask ? entities.get(a.mask) : null;
  if (mapped) return mapped;
  const label = a.account_name ?? "";
  return /\b(business|bus|llc|corporate|ats|lts|sag)\b/i.test(label) ? "unclassified" : "personal";
}

export function partitionAccounts(accounts: Account[], entities: Map<string, AccountEntity>) {
  const personal: Account[] = [];
  const business: Account[] = [];
  const unclassified: Account[] = [];
  for (const account of accounts) {
    const entity = classifyAccount(account, entities);
    if (entity === "personal") personal.push(account);
    else if (entity === "unclassified") unclassified.push(account);
    else business.push(account);
  }
  return { personal, business, unclassified };
}

const num = (v: unknown) => Number(v ?? 0) || 0;

/** Account ids that mirror another account (same bank linked twice in Plaid). */
export function duplicateAccountIds(accounts: Account[]): Set<string> {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const a of [...accounts].sort((x, y) => x.account_id.localeCompare(y.account_id))) {
    const key = [a.account_name, a.mask, a.account_subtype, String(a.current_balance)].join("|");
    if (seen.has(key)) dupes.add(a.account_id);
    else seen.add(key);
  }
  return dupes;
}

export function summarizeAccounts(accounts: Account[]) {
  let cash = 0, invest = 0, cardBalance = 0, cardLimitedBalance = 0, cardLimit = 0;
  let locBalance = 0, locLimit = 0, loans = 0;
  const cards: { name: string; mask: string | null; balance: number; limit: number | null }[] = [];

  for (const a of accounts) {
    const type = (a.account_type ?? "").toLowerCase();
    const sub = (a.account_subtype ?? "").toLowerCase();
    const bal = num(a.current_balance);
    const limit = num(a.limit_balance);
    if (type === "depository" && (sub === "checking" || sub === "savings")) cash += bal;
    else if (type === "investment") invest += bal;
    else if (type === "credit") {
      cardBalance += bal;
      // Charge cards (Gold, Platinum) and no-limit cards don't count toward utilization.
      if (sub === "credit card" && limit > 0) {
        cardLimit += limit;
        cardLimitedBalance += bal;
      }
      cards.push({ name: a.account_name ?? "Card", mask: a.mask, balance: bal, limit: limit > 0 ? limit : null });
    } else if (type === "loan" && sub === "line of credit") {
      locBalance += bal;
      locLimit += limit;
    } else if (type === "loan") loans += bal;
  }

  return {
    cash,
    invest,
    cards: cards.sort((x, y) => y.balance - x.balance),
    cardBalance,
    cardUtilization: cardLimit > 0 ? (cardLimitedBalance / cardLimit) * 100 : null,
    cardLimitedBalance,
    cardLimit,
    locBalance,
    locLimit,
    locUtilization: locLimit > 0 ? (locBalance / locLimit) * 100 : null,
    loans,
  };
}

/** A manual_accounts row in Plaid's account shape, so summarizeAccounts treats it like a linked account. */
export function manualAsAccount(m: { id: string; name: string; kind: string; balance: number | string; limit_balance: number | string | null; updated_at: string }): Account {
  const shape: Record<string, [string, string]> = {
    credit: ["credit", "credit card"],
    loan: ["loan", "other"],
    cash: ["depository", "checking"],
    crypto: ["investment", "crypto"],
    other: ["other", "other"],
  };
  const [account_type, account_subtype] = shape[m.kind] ?? shape.other;
  return { account_id: `manual:${m.id}`, account_name: m.name, mask: null, account_type, account_subtype, current_balance: m.balance, limit_balance: m.limit_balance, last_updated: m.updated_at };
}

export function isSpend(r: SpendRow) {
  return (
    r.flags?.direction === "outflow" &&
    r.domain_tag !== "internal_transfer" &&
    r.domain_tag !== "debt_service" &&
    num(r.amount) > 0
  );
}

const ONE_OFF_TAGS = new Set(["one_off", "nonrecurring", "reimbursement", "reimbursable", "family_reimbursement"]);

/**
 * Keep reimbursable and other explicitly non-recurring charges visible without
 * letting them inflate the recurring lifestyle-spend comparison. Tax payments
 * follow the same treatment as the budget view and stay available for review.
 */
export function oneOffReason(r: Pick<SpendRow, "category_detailed" | "domain_tag" | "note">): string | null {
  if (r.category_detailed === "GOVERNMENT_AND_NON_PROFIT_TAX_PAYMENT") return "Tax payment";
  if (r.domain_tag && ONE_OFF_TAGS.has(r.domain_tag.toLowerCase())) return "One-off or reimbursable charge";
  if (r.note && /\b(reimburs(?:e|ed|ement|able)?|one[- ]off|non[- ]?recurring)\b/i.test(r.note)) {
    return "One-off or reimbursable charge";
  }
  return null;
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);
const monthName = (d: Date) => d.toLocaleString("en-US", { month: "long", timeZone: "UTC" });

/** Today's date in Terry's timezone, as a UTC-midnight Date for plain date math. */
export function easternToday(now = new Date()): Date {
  const s = now.toLocaleDateString("en-CA", { timeZone: "America/New_York" }); // YYYY-MM-DD
  return new Date(`${s}T00:00:00Z`);
}

/** Yesterday's spend, and month-to-date through yesterday vs the same days last month. */
export function personalSpendRows(rows: SpendRow[], duplicateIds: Set<string>) {
  return rows.filter((row) => !duplicateIds.has(row.account_id) && row.entity === "personal");
}

export function spendPace(rows: SpendRow[], today: Date) {
  const yesterday = addDays(today, -1);
  const monthStart = new Date(Date.UTC(yesterday.getUTCFullYear(), yesterday.getUTCMonth(), 1));
  const priorStart = new Date(Date.UTC(yesterday.getUTCFullYear(), yesterday.getUTCMonth() - 1, 1));
  const priorEnd = new Date(Math.min(addDays(priorStart, yesterday.getUTCDate() - 1).getTime(), addDays(monthStart, -1).getTime()));

  const spend = rows.filter((row) => isSpend(row) && !oneOffReason(row));
  const total = (lo: Date, hi: Date) =>
    spend.filter((r) => r.date >= iso(lo) && r.date <= iso(hi)).reduce((s, r) => s + num(r.amount), 0);
  const yRows = spend.filter((r) => r.date === iso(yesterday)).sort((a, b) => num(b.amount) - num(a.amount));

  return {
    yesterday: iso(yesterday),
    yesterdaySpend: total(yesterday, yesterday),
    yesterdayTop: yRows.slice(0, 3).map((r) => ({ merchant: r.merchant_name ?? "Unknown", amount: num(r.amount) })),
    monthLabel: monthName(monthStart),
    priorMonthLabel: monthName(priorStart),
    throughDay: yesterday.getUTCDate(),
    mtdSpend: total(monthStart, yesterday),
    priorSamePointSpend: total(priorStart, priorEnd),
  };
}

export type MoneyView = Awaited<ReturnType<typeof computeMoneyView>>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export async function computeMoneyView(sb: SupabaseClient<any, any, any>, now = new Date()) {
  const today = easternToday(now);
  const yesterday = addDays(today, -1);
  const fetchFrom = iso(new Date(Date.UTC(yesterday.getUTCFullYear(), yesterday.getUTCMonth() - 1, 1)));

  const [accountsRes, propsRes, manualRes, snapsRes, latestTxRes, itemsRes, handRes, entitiesRes] = await Promise.all([
    sb.from("plaid_accounts").select("account_id,account_name,mask,account_type,account_subtype,current_balance,limit_balance,last_updated"),
    sb.from("properties").select("address,current_value,debt_balance,debt_in_plaid,last_updated").eq("client_id", CLIENT_ID),
    sb.from("investment_accounts").select("account_name,current_balance,in_plaid").eq("client_id", CLIENT_ID),
    sb.from("net_worth_snapshots").select("snapshot_date,net_worth,cash_available,total_debt,notes").eq("client_id", CLIENT_ID).order("snapshot_date"),
    sb.from("transactions").select("date").order("date", { ascending: false }).limit(1),
    sb.from("plaid_tokens").select("item_id", { count: "exact", head: true }),
    // Hand-entered accounts (Citi, Apple Card, PFCU 6450). Once Plaid links one, plaid_account_id is set and it drops out here.
    sb.from("manual_accounts").select("id,name,kind,entity,balance,limit_balance,updated_at").is("plaid_account_id", null),
    sb.from("account_entities").select("mask,entity"),
  ]);
  for (const r of [accountsRes, propsRes, manualRes, snapsRes, latestTxRes, itemsRes, entitiesRes]) if (r.error) throw new Error(r.error.message);
  // manual_accounts may not exist yet (migration pending): treat as none.
  const hand = (handRes.error ? [] : handRes.data ?? []) as { id: string; name: string; kind: string; entity: string; balance: number | string; limit_balance: number | string | null; updated_at: string }[];

  // Spend rows: page past PostgREST's 1000-row cap.
  const rows: SpendRow[] = [];
  for (;;) {
    const { data, error } = await sb
      .from("transactions_tagged")
      .select("id,account_id,date,name,merchant_name,amount,entity,domain_tag,category_detailed,note,flags")
      .gte("date", fetchFrom)
      .order("date", { ascending: false })
      .order("id")
      .range(rows.length, rows.length + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data as SpendRow[]));
    if (data.length < 1000) break;
  }

  const all = accountsRes.data as Account[];
  const dupIds = duplicateAccountIds(all);
  const accounts = all.filter((a) => !dupIds.has(a.account_id));
  const entities = accountEntityMap((entitiesRes.data ?? []) as { mask: string; entity: string }[]);
  const partitioned = partitionAccounts(accounts, entities);
  const combined = summarizeAccounts([...accounts, ...hand.map(manualAsAccount)]);
  const personalManual = hand.filter((m) => m.entity === "personal").map(manualAsAccount);
  const businessManual = hand.filter((m) => m.entity !== "personal").map(manualAsAccount);
  const personal = summarizeAccounts([...partitioned.personal, ...personalManual]);
  const business = summarizeAccounts([...partitioned.business, ...businessManual]);
  const scopedSpend = personalSpendRows(rows, dupIds);

  const properties = propsRes.data ?? [];
  const realEstateValue = properties.reduce((t, p) => t + num(p.current_value), 0);
  // debt_in_plaid: the property's debt is a Plaid account already counted above (the 58th St HELOC).
  const mortgages = properties.filter((p) => !p.debt_in_plaid).reduce((t, p) => t + num(p.debt_balance), 0);
  const manualInvest = (manualRes.data ?? []).filter((m) => !m.in_plaid).reduce((t, m) => t + num(m.current_balance), 0);
  const investments = combined.invest + manualInvest;

  const grossAssets = combined.cash + investments + realEstateValue;
  const totalDebt = combined.cardBalance + combined.locBalance + combined.loans + mortgages;
  const netWorth = grossAssets - totalDebt;

  const balanceDates = accounts.map((a) => a.last_updated).filter((d): d is string => !!d).sort();
  const balancesAsOf = balanceDates[0] ?? null;
  const newestBalanceAsOf = balanceDates.at(-1) ?? null;
  const propertyValuesAsOf = properties.map((p) => p.last_updated).filter(Boolean).sort()[0] ?? null;
  const staleCutoff = now.getTime() - 48 * 3_600_000;
  const staleAccounts = accounts.filter((a) => !a.last_updated || new Date(a.last_updated).getTime() < staleCutoff);
  const missingBalanceAccounts = accounts.filter((a) => a.current_balance === null);
  const missingPropertyValues = properties.filter((p) => p.current_value === null);
  const isComplete = accounts.length > 0 && properties.length > 0 && missingBalanceAccounts.length === 0 && missingPropertyValues.length === 0;
  const reviewedExceptions = scopedSpend
    .map((row) => ({ row, reason: oneOffReason(row) }))
    .filter(({ row, reason }) => row.note || reason)
    .sort((a, b) => b.row.date.localeCompare(a.row.date) || Number(b.row.amount) - Number(a.row.amount))
    .slice(0, 4)
    .map(({ row, reason }) => ({
      id: row.id,
      date: row.date,
      merchant: row.merchant_name ?? row.name ?? "Transaction",
      amount: num(row.amount),
      note: row.note,
      reason: reason ?? "Reviewed transaction",
      reviewed: !!row.note,
    }));

  return {
    asOf: iso(today),
    netWorth,
    grossAssets,
    totalDebt,
    cash: combined.cash,
    personalCash: personal.cash,
    businessCash: business.cash,
    investments,
    realEstateValue,
    mortgages,
    cards: personal.cards,
    cardBalance: personal.cardBalance,
    cardUtilization: personal.cardUtilization,
    cardLimitedBalance: personal.cardLimitedBalance,
    cardLimit: personal.cardLimit,
    locBalance: personal.locBalance,
    locLimit: personal.locLimit,
    locUtilization: personal.locUtilization,
    loans: personal.loans,
    businessCardBalance: business.cardBalance,
    businessLoans: business.locBalance + business.loans,
    ...spendPace(scopedSpend, today),
    reviewedExceptions,
    snapshots: (snapsRes.data ?? []).map((r) => ({ date: r.snapshot_date as string, netWorth: num(r.net_worth) })),
    // Last snapshot from before today, for "since yesterday".
    previous: (() => {
      const r = (snapsRes.data ?? []).filter((x) => x.snapshot_date < iso(today)).pop();
      return r ? { date: r.snapshot_date as string, netWorth: num(r.net_worth), cash: num(r.cash_available), totalDebt: num(r.total_debt) } : null;
    })(),
    freshness: {
      balancesAsOf,
      newestBalanceAsOf,
      transactionsThrough: (latestTxRes.data?.[0]?.date as string) ?? null,
      propertyValuesAsOf,
    },
    quality: {
      isComplete,
      staleAccountCount: staleAccounts.length,
      staleAccountNames: staleAccounts.slice(0, 4).map((a) => `${a.account_name ?? "Account"}${a.mask ? ` •${a.mask}` : ""}`),
      missingBalanceCount: missingBalanceAccounts.length,
      missingPropertyValueCount: missingPropertyValues.length,
      unclassifiedAccountCount: partitioned.unclassified.length,
      unclassifiedAccountNames: partitioned.unclassified.map((a) => `${a.account_name ?? "Account"}${a.mask ? ` •${a.mask}` : ""}`),
    },
    manualAccounts: hand.map((m) => ({ ...m, balance: num(m.balance), limit_balance: m.limit_balance === null ? null : num(m.limit_balance) })),
    duplicateAccountsHidden: dupIds.size,
    linkedBanks: itemsRes.count ?? 0,
    accountNames: accounts.map((a) => `${a.account_name ?? "Account"}${a.mask ? ` •${a.mask}` : ""}`).sort(),
  };
}

/** Row for public.net_worth_snapshots (upserted on client_id + snapshot_date). */
export function snapshotRow(v: MoneyView) {
  if (!v.quality.isComplete) throw new Error("Refusing to write an incomplete net-worth snapshot");
  return {
    client_id: CLIENT_ID,
    snapshot_date: v.asOf,
    gross_assets: v.grossAssets,
    total_debt: v.totalDebt,
    real_estate_value: v.realEstateValue,
    real_estate_debt: v.mortgages,
    portfolio_value: v.investments,
    cash_available: v.cash,
    notes: `auto (hq-push); scope=combined-v1; Plaid balances + manual property values as of ${v.freshness.propertyValuesAsOf}`,
  };
}
