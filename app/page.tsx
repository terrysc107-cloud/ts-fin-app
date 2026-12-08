import Link from "next/link";
import { Outfit } from "next/font/google";
import { AlertTriangle, ArrowRight, CalendarDays, CreditCard, House, Landmark, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { getMoneyView, getBudgetView, type MoneyView, type BudgetView } from "@/lib/finance";
import { getHq, type Hq } from "@/lib/hq";
import { NetWorthTrend } from "@/components/money/NetWorthTrend";
import { HqSections } from "@/components/money/HqSections";
import { ConnectBank } from "@/components/money/ConnectBank";
import { BudgetSummary } from "@/components/money/Budget";
import { AppNav } from "@/components/AppNav";
import { BusinessPulseSummary } from "@/components/command/CommandCenterView";
import { getCommandCenter } from "@/lib/command-center";

export const dynamic = "force-dynamic";

const outfit = Outfit({ subsets: ["latin"], display: "swap" });
const usd = (n: number) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(n);
const pct = (n: number | null) => (n === null ? "n/a" : `${n.toFixed(0)}%`);
const day = (d: string | null) =>
  d ? new Date(d.length === 10 ? `${d}T12:00:00Z` : d).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/New_York" }) : "unknown";

function tone(p: number | null) {
  if (p === null || p < 50) return { fg: "var(--m-accent)", bg: "var(--m-accent-soft)" };
  if (p < 70) return { fg: "var(--m-warn)", bg: "var(--m-warn-soft)" };
  return { fg: "var(--m-alert)", bg: "var(--m-alert-soft)" };
}

function Tile({ icon, label, value, children }: { icon: React.ReactNode; label: string; value: string; children?: React.ReactNode }) {
  return (
    <section className="money-card p-5">
      <div className="flex items-center gap-2 text-sm text-[var(--m-muted)]">{icon}<h2>{label}</h2></div>
      <p className="mt-2 text-3xl font-semibold tracking-tight tabular-nums">{value}</p>
      {children}
    </section>
  );
}

function UsageBar({ p }: { p: number | null }) {
  if (p === null) return null;
  const t = tone(p);
  return (
    <div className="mt-3 h-2 rounded-full" style={{ background: t.bg }} role="img" aria-label={`${pct(p)} used`}>
      <div className="h-2 rounded-full" style={{ width: `${Math.min(p, 100)}%`, background: t.fg }} />
    </div>
  );
}

function NextAction({ money, budget }: { money: MoneyView; budget: BudgetView | null }) {
  if (money.quality.staleAccountCount > 0) {
    return (
      <section className="money-card mb-4 border border-[var(--m-warn)] p-5">
        <div className="flex gap-3">
          <RefreshCw size={20} className="mt-0.5 shrink-0 text-[var(--m-warn)]" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--m-warn)]">Next action</p>
            <h2 className="mt-1 text-lg font-semibold">Refresh {money.quality.staleAccountCount} stale account balance{money.quality.staleAccountCount === 1 ? "" : "s"}</h2>
            <p className="mt-1 text-sm text-[var(--m-muted)]">{money.quality.staleAccountNames.join(", ")}. Debt decisions should use current payoff balances.</p>
            <Link href="/assets" className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--m-accent)]">Review accounts <ArrowRight size={16} /></Link>
          </div>
        </div>
      </section>
    );
  }
  if (money.quality.unclassifiedAccountCount > 0) {
    return (
      <section className="money-card mb-4 border border-[var(--m-warn)] p-5">
        <div className="flex gap-3"><AlertTriangle size={20} className="mt-0.5 shrink-0 text-[var(--m-warn)]" /><div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--m-warn)]">Next action</p>
          <h2 className="mt-1 text-lg font-semibold">Confirm which entity owns {money.quality.unclassifiedAccountCount} business account{money.quality.unclassifiedAccountCount === 1 ? "" : "s"}</h2>
          <p className="mt-1 text-sm text-[var(--m-muted)]">They are quarantined from personal totals until classified.</p>
        </div></div>
      </section>
    );
  }
  const over = budget?.lines.filter((line) => line.status === "over").sort((a, b) => b.spent - a.spent)[0];
  if (over) {
    return (
      <section className="money-card mb-4 p-5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--m-warn)]">Next action</p>
        <h2 className="mt-1 text-lg font-semibold">Review {over.label.toLowerCase()}</h2>
        <p className="mt-1 text-sm text-[var(--m-muted)]">{usd(over.spent)} spent against a {usd(over.budget)} monthly line.</p>
        <Link href="/budget" className="mt-3 inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--m-accent)]">Open budget <ArrowRight size={16} /></Link>
      </section>
    );
  }
  return (
    <section className="money-card mb-4 p-5">
      <div className="flex gap-3"><ShieldCheck size={20} className="mt-0.5 shrink-0 text-[var(--m-accent)]" /><div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[var(--m-accent)]">Next action</p>
        <h2 className="mt-1 text-lg font-semibold">Keep the cash floor protected</h2>
        <p className="mt-1 text-sm text-[var(--m-muted)]">Review current card payoff balances before sending extra debt payments.</p>
      </div></div>
    </section>
  );
}

function MoneySection({ v }: { v: MoneyView }) {
  const trend = [...v.snapshots.filter((s) => s.date !== v.asOf), { date: v.asOf, netWorth: v.netWorth }];
  const monthDiff = v.mtdSpend - v.priorSamePointSpend;
  const lt = tone(v.locUtilization);
  const ct = tone(v.cardUtilization);
  const since = v.previous ? v.netWorth - v.previous.netWorth : null;

  return (
    <>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <Tile icon={<Wallet size={16} />} label="Personal cash" value={usd(v.personalCash)}>
          <p className="mt-2 text-sm text-[var(--m-muted)]">Checking and savings only. Business cash is separate.</p>
        </Tile>
        <Tile icon={<CalendarDays size={16} />} label={`${v.monthLabel} personal spending`} value={usd(v.mtdSpend)}>
          <p className="mt-2 text-sm text-[var(--m-muted)]">
            {usd(v.priorSamePointSpend)} by day {v.throughDay} last month. <span style={{ color: monthDiff <= 0 ? "var(--m-accent)" : "var(--m-warn)" }}>{usd(Math.abs(monthDiff))} {monthDiff <= 0 ? "less" : "more"}</span>
          </p>
          <p className="mt-2 text-sm text-[var(--m-muted)]">Yesterday: <span className="font-medium text-[var(--m-ink)]">{usd(v.yesterdaySpend)}</span></p>
        </Tile>
        <Tile icon={<CreditCard size={16} />} label="Personal card debt" value={usd(v.cardBalance)}>
          <p className="mt-2 text-sm text-[var(--m-muted)]">Limited cards: {usd(v.cardLimitedBalance)} of {usd(v.cardLimit)}, <span style={{ color: ct.fg }}>{pct(v.cardUtilization)} used</span></p>
          <UsageBar p={v.cardUtilization} />
          <details className="mt-3 text-sm">
            <summary className="min-h-11 cursor-pointer py-3 font-semibold text-[var(--m-accent)]">Show card balances</summary>
            <ul className="space-y-2">
              {v.cards.filter((card) => card.balance).map((card) => (
                <li key={`${card.name}${card.mask}`} className="flex justify-between gap-3">
                  <span className="truncate">{card.name} <span className="text-[var(--m-muted)]">•{card.mask}</span></span>
                  <span className="tabular-nums">{usd(card.balance)}</span>
                </li>
              ))}
            </ul>
          </details>
        </Tile>
        <Tile icon={<Landmark size={16} />} label="Personal lines of credit" value={usd(v.locBalance)}>
          <p className="mt-2 text-sm text-[var(--m-muted)]">{usd(v.locBalance)} of {usd(v.locLimit)}, <span style={{ color: lt.fg }}>{pct(v.locUtilization)} used</span></p>
          <UsageBar p={v.locUtilization} />
          {v.loans > 0 && <p className="mt-3 text-sm text-[var(--m-muted)]">Other personal loans: {usd(v.loans)}</p>}
        </Tile>
      </div>

      <section className="money-card mt-4 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><p className="text-sm text-[var(--m-muted)]">Combined net worth</p><p className="mt-1 text-4xl font-semibold tracking-tight tabular-nums sm:text-5xl">{usd(v.netWorth)}</p></div>
          <span className="rounded-full bg-[var(--m-accent-soft)] px-3 py-1 text-xs font-semibold text-[var(--m-accent)]">Personal + businesses</span>
        </div>
        {since !== null && v.previous && <p className="mt-1 text-sm" style={{ color: since >= 0 ? "var(--m-accent)" : "var(--m-warn)" }}>{since >= 0 ? "Up" : "Down"} {usd(Math.abs(since))} since {day(v.previous.date)}</p>}
        <dl className="mt-4 grid grid-cols-2 gap-4 text-sm"><div><dt className="text-[var(--m-muted)]">What you own</dt><dd className="text-lg font-medium tabular-nums">{usd(v.grossAssets)}</dd></div><div><dt className="text-[var(--m-muted)]">What you owe</dt><dd className="text-lg font-medium tabular-nums">{usd(v.totalDebt)}</dd></div></dl>
        <div className="mt-5"><NetWorthTrend points={trend} /></div>
      </section>

      <section className="money-card mt-4 p-5 text-sm">
        <div className="flex items-center gap-2 text-[var(--m-muted)]"><House size={16} /><h2>Real estate and investments</h2></div>
        <dl className="mt-3 grid grid-cols-3 gap-3"><div><dt className="text-[var(--m-muted)]">Property</dt><dd className="font-medium tabular-nums">{usd(v.realEstateValue)}</dd></div><div><dt className="text-[var(--m-muted)]">Mortgages</dt><dd className="font-medium tabular-nums">{usd(v.mortgages)}</dd></div><div><dt className="text-[var(--m-muted)]">Investments</dt><dd className="font-medium tabular-nums">{usd(v.investments)}</dd></div></dl>
        <p className="mt-3 rounded-xl px-3 py-2" style={{ background: "var(--m-warn-soft)", color: "var(--m-warn)" }}>Property values and mortgage balances were last entered {day(v.freshness.propertyValuesAsOf)}.</p>
      </section>

      <section className="money-card mt-4 p-5 text-sm">
        <h2 className="font-semibold">Entity separation</h2>
        <p className="mt-1 text-[var(--m-muted)]">Personal tiles exclude mapped business accounts. Combined net worth still includes the full ecosystem.</p>
        <dl className="mt-3 grid grid-cols-3 gap-3"><div><dt className="text-[var(--m-muted)]">Business cash</dt><dd className="font-medium tabular-nums">{usd(v.businessCash)}</dd></div><div><dt className="text-[var(--m-muted)]">Business cards</dt><dd className="font-medium tabular-nums">{usd(v.businessCardBalance)}</dd></div><div><dt className="text-[var(--m-muted)]">Business loans</dt><dd className="font-medium tabular-nums">{usd(v.businessLoans)}</dd></div></dl>
      </section>

      {v.reviewedExceptions.length > 0 && (
        <section className="money-card mt-4 p-5">
          <div className="flex items-center justify-between gap-3"><div><p className="text-sm text-[var(--m-muted)]">Outside the recurring budget</p><h2 className="font-semibold">Unusual activity</h2></div><Link href="/transactions" className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-[var(--m-accent)]">Review <ArrowRight size={15} /></Link></div>
          <ul className="mt-2 divide-y divide-[var(--m-line)] text-sm">
            {v.reviewedExceptions.map((item) => (
              <li key={item.id} className="py-3"><div className="flex justify-between gap-3"><span className="font-medium">{item.merchant}</span><span className="shrink-0 tabular-nums">{usd(item.amount)}</span></div><p className="mt-1 text-xs text-[var(--m-muted)]">{item.note ?? `${item.reason} excluded from recurring lifestyle spend. Tap the transaction to record the reimbursement or one-off context.`}</p></li>
            ))}
          </ul>
        </section>
      )}

      <section id="data-quality" className="mt-4 rounded-2xl border border-[var(--m-line)] p-4 text-sm text-[var(--m-muted)]">
        <p>Balance coverage: {day(v.freshness.balancesAsOf)} to {day(v.freshness.newestBalanceAsOf)}. Transactions through {day(v.freshness.transactionsThrough)}.</p>
        <p className="mt-1">{v.duplicateAccountsHidden} mirrored account{v.duplicateAccountsHidden === 1 ? "" : "s"} hidden from balances and spending.</p>
        {v.quality.unclassifiedAccountCount > 0 && <p className="mt-1 text-[var(--m-warn)]">Excluded pending entity confirmation: {v.quality.unclassifiedAccountNames.join(", ")}.</p>}
        {!v.quality.isComplete && <p className="mt-1 text-[var(--m-alert)]">Some source values are missing; the combined position is partial and no snapshot will be written.</p>}
        <Link href="/reports" className="mt-2 inline-flex min-h-11 items-center gap-1 font-semibold text-[var(--m-accent)]">Open spending reports <ArrowRight size={16} /></Link>
      </section>

      <ConnectBank linkedBanks={v.linkedBanks} accountNames={v.accountNames} />
    </>
  );
}

async function settle<T>(p: Promise<T>): Promise<{ data: T | null; error: string | null }> {
  try { return { data: await p, error: null }; }
  catch (error) { return { data: null, error: error instanceof Error ? error.message : String(error) }; }
}

export default async function Page() {
  const now = new Date();
  const [money, budget, hq, command] = await Promise.all([settle(getMoneyView(now)), settle<BudgetView>(getBudgetView(now)), settle<Hq>(getHq()), settle(getCommandCenter(now))]);
  const monthLabel = now.toLocaleDateString("en-US", { month: "long", timeZone: "America/New_York" });

  return (
    <div className={`money min-h-[100dvh] ${outfit.className}`}>
      <div className="mx-auto max-w-xl px-4 pb-28 pt-8 md:max-w-3xl md:pb-16">
        <header className="flex items-end justify-between gap-3"><div><p className="text-sm text-[var(--m-muted)]">Your money, prioritized</p><h1 className="text-xl font-semibold">North Star Finance</h1></div><p className="text-sm text-[var(--m-muted)]">{now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: "America/New_York" })}</p></header>
        <AppNav current="/" />

        <main>
          {money.data ? (
            <section id="money" aria-labelledby="money-heading">
              <div className="mb-3"><p className="text-sm text-[var(--m-muted)]">Decision view</p><h2 id="money-heading" className="text-lg font-semibold">Personal money</h2></div>
              <NextAction money={money.data} budget={budget.data} />
              <MoneySection v={money.data} />
            </section>
          ) : (
            <section className="money-card p-6" role="alert"><h2 className="text-lg font-semibold">Money data is temporarily unavailable</h2><p className="mt-2 text-sm text-[var(--m-muted)]">No balances are being treated as zero. Try again after the next bank sync.</p></section>
          )}

          <section id="budget" className="mt-8" aria-labelledby="budget-heading"><h2 id="budget-heading" className="mb-3 text-lg font-semibold">Budget</h2>{budget.data ? <BudgetSummary b={budget.data} monthLabel={monthLabel} /> : <p className="money-card p-5 text-sm text-[var(--m-muted)]">Budget data is temporarily unavailable.</p>}</section>

          <section id="business" className="mt-8" aria-labelledby="business-heading"><h2 id="business-heading" className="mb-3 text-lg font-semibold">Businesses</h2>{command.data ? <BusinessPulseSummary data={command.data} /> : <p className="money-card p-5 text-sm text-[var(--m-muted)]">Business source health is temporarily unavailable. Personal money remains separate.</p>}</section>

          <HqSections hq={hq.data} now={now} />
          {hq.error && <p className="mt-4 text-sm text-[var(--m-muted)]">Today and Ventures are temporarily unavailable.</p>}
        </main>
      </div>
    </div>
  );
}
