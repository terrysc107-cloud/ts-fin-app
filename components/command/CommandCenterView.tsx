import Link from "next/link";
import { ArrowRight, Building2, GraduationCap, Home, ShieldCheck } from "lucide-react";
import type { CommandCenter, SourceResult } from "@/lib/command-center";

const number = (value: number | null) => value === null ? "Unavailable" : new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 }).format(value);
const money = (value: number | null) => value === null ? "Unavailable" : new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);
const compact = (value: number | null) => value === null ? "—" : new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 }).format(value);
const statusLabel = { live: "Live", partial: "Partial", needs_connection: "Needs connection", error: "Unavailable" } as const;
const statusColor = { live: "var(--m-accent)", partial: "var(--m-warn)", needs_connection: "var(--m-warn)", error: "var(--m-alert)" } as const;
const statusBackground = { live: "var(--m-accent-soft)", partial: "var(--m-warn-soft)", needs_connection: "var(--m-warn-soft)", error: "var(--m-alert-soft)" } as const;

function Status({ source }: { source: SourceResult<unknown> }) {
  return <span className="rounded-full px-2 py-1 text-xs font-medium" style={{ color: statusColor[source.status], background: statusBackground[source.status] }}>{statusLabel[source.status]}</span>;
}
function DetailLink({ href, label }: { href?: string | null; label: string }) {
  const safeHref = href && (href.startsWith("/") && !href.startsWith("//") || (() => { try { return new URL(href).protocol === "https:"; } catch { return false; } })()) ? href : null;
  const external = safeHref?.startsWith("https:");
  return safeHref ? <a href={safeHref} className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-[var(--m-accent)]" target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer" : undefined}>{label}<ArrowRight size={15} /></a> : null;
}
function PulseCard({ title, source, icon, metrics, href, linkLabel = "Open details" }: { title: string; source: SourceResult<unknown>; icon: React.ReactNode; metrics: [string, string][]; href?: string | null; linkLabel?: string }) {
  return <article className="money-card p-5">
    <div className="flex items-start justify-between gap-3"><div className="flex items-center gap-2"><span className="text-[var(--m-accent)]">{icon}</span><h2 className="font-semibold">{title}</h2></div><Status source={source} /></div>
    <dl className="mt-5 grid grid-cols-2 gap-4">{metrics.map(([label, value]) => <div key={label}><dt className="text-xs text-[var(--m-muted)]">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{value}</dd></div>)}</dl>
    {source.error && <p className="mt-4 text-sm text-[var(--m-warn)]" role={source.status === "error" ? "alert" : undefined}>{source.error}</p>}
    <DetailLink href={href} label={linkLabel} />
  </article>;
}

export function BusinessPulse({ data, compactView = false }: { data: CommandCenter; compactView?: boolean }) {
  const atsUrl = process.env.ATS_DASHBOARD_URL || null; const spdUrl = process.env.SPD_DASHBOARD_URL || null; const ltsUrl = process.env.LTS_LEAD_TESTING_URL || null;
  const atsMetrics: [string, string][] = compactView ? [["Active students", number(data.ats.metrics.activeEnrollments)], ["30d tuition", money(data.ats.metrics.tuitionPayments30d)]] : [["Active enrollments", number(data.ats.metrics.activeEnrollments)], ["Active cohorts", number(data.ats.metrics.activeCohorts)], ["Leads · 30d", number(data.ats.metrics.leads30d)], ["Tuition · 30d", money(data.ats.metrics.tuitionPayments30d)], ["Open receivable", money(data.ats.metrics.openTuitionReceivable)]];
  const spdMetrics: [string, string][] = compactView ? [["Paid", number(data.spd.metrics.truePaid)], ["30d revenue", money(data.spd.metrics.revenue30d)]] : [["Total users", number(data.spd.metrics.totalUsers)], ["New users · 30d", number(data.spd.metrics.newUsers30d)], ["Weekly active", number(data.spd.metrics.wau)], ["Paid", number(data.spd.metrics.truePaid)], ["On trial", number(data.spd.metrics.onTrial)], ["Revenue · 30d", money(data.spd.metrics.revenue30d)], ["Net paid movement", number(data.spd.metrics.netPaidMovement30d)], ["Expiring · 14d", number(data.spd.metrics.expiring14d)], ["Open question defects", number(data.spd.metrics.openQuestionDefects)]];
  const leadMetrics: [string, string][] = compactView ? [["Open jobs", number(data.leadTesting.metrics.openJobs)], ["30d collected", money(data.leadTesting.metrics.payments30d)]] : [["Open jobs", number(data.leadTesting.metrics.openJobs)], ["Upcoming appointments", number(data.leadTesting.metrics.upcomingAppointments)], ["Collected · 30d", money(data.leadTesting.metrics.payments30d)], ["Open invoices", number(data.leadTesting.metrics.openInvoices)], ["Open receivable", money(data.leadTesting.metrics.openReceivable)], ["Current certificates", number(data.leadTesting.metrics.currentCertificates)], ["Expiring certificates", number(data.leadTesting.metrics.expiringCertificates)]];
  const rentalMetrics: [string, string][] = compactView ? [["Properties", number(data.rentals.metrics.propertyCount)], ["Portfolio value", money(data.rentals.metrics.portfolioValue)]] : [["Properties", number(data.rentals.metrics.propertyCount)], ["Portfolio value", money(data.rentals.metrics.portfolioValue)], ["Occupied units", number(data.rentals.metrics.occupiedUnits)], ["Total units", number(data.rentals.metrics.totalUnits)], ["Rent due · MTD", money(data.rentals.metrics.monthlyRent)], ["Owner approvals", number(data.rentals.metrics.pendingApprovals)]];
  return <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
    <PulseCard title="ATS" source={data.ats} icon={<GraduationCap size={19} />} href={compactView ? "/business" : atsUrl} metrics={atsMetrics} />
    <PulseCard title="SPD Cert Prep" source={data.spd} icon={<ShieldCheck size={19} />} href={compactView ? "/business" : spdUrl} metrics={spdMetrics} />
    <PulseCard title="LTS Lead Testing" source={data.leadTesting} icon={<Building2 size={19} />} href={compactView ? "/business" : ltsUrl} metrics={leadMetrics} />
    <PulseCard title="LTS Rentals" source={data.rentals} icon={<Home size={19} />} href={compactView ? "/business" : data.rentals.metrics.portalUrl} linkLabel={data.rentals.status === "needs_connection" ? "Connect Isabel's live portal" : "Open rental portal"} metrics={rentalMetrics} />
  </div>;
}

export function BusinessPulseSummary({ data }: { data: CommandCenter }) {
  const sources = [
    { label: "ATS", source: data.ats, metric: number(data.ats.metrics.activeEnrollments), metricLabel: "active" },
    { label: "SPD", source: data.spd, metric: number(data.spd.metrics.truePaid), metricLabel: "paid" },
    { label: "Lead Testing", source: data.leadTesting, metric: number(data.leadTesting.metrics.openJobs), metricLabel: "open jobs" },
    { label: "Rentals", source: data.rentals, metric: number(data.rentals.metrics.propertyCount), metricLabel: "properties" },
  ];
  const issues = sources.filter(({ source }) => source.status !== "live").length;
  return (
    <section className="money-card p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm text-[var(--m-muted)]">Business pulse</p>
          <h2 className="mt-1 text-lg font-semibold">{issues ? `${issues} source${issues === 1 ? "" : "s"} need attention` : "All four businesses reporting"}</h2>
        </div>
        <Link href="/business" className="inline-flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-[var(--m-accent)]">
          Open <ArrowRight size={15} />
        </Link>
      </div>
      <ul className="mt-3 grid grid-cols-2 gap-2 text-sm">
        {sources.map(({ label, source, metric, metricLabel }) => (
          <li key={label} className="rounded-xl border border-[var(--m-line)] px-3 py-2.5">
            <div className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full" style={{ background: statusColor[source.status] }} aria-hidden="true" />
              <span className="font-medium">{label}</span>
            </div>
            <p className="mt-1 text-xs text-[var(--m-muted)]">{metric} {metricLabel}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function CommandCenterView({ data }: { data: CommandCenter }) {
  return <>
    <section aria-labelledby="pulse-heading"><h2 id="pulse-heading" className="mb-3 text-lg font-semibold">Business pulse</h2><BusinessPulse data={data} /></section>
    <section className="mt-8" aria-labelledby="social-heading"><div className="mb-3 flex items-end justify-between"><div><p className="text-sm text-[var(--m-muted)]">Last 30 days</p><h2 id="social-heading" className="text-lg font-semibold">Social performance</h2></div><Status source={data.social} /></div>
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">{data.social.metrics.businesses.map((business) => <article key={business.key} className="money-card p-5"><h3 className="font-semibold">{business.label}</h3><p className="mt-1 text-xs text-[var(--m-muted)]">{business.channels.length ? `${business.channels.length} connected channel${business.channels.length === 1 ? "" : "s"}` : "No relevant channel found"}</p><dl className="mt-4 grid grid-cols-3 gap-3">{(["reach", "views", "followers"] as const).map((name) => <div key={name}><dt className="capitalize text-xs text-[var(--m-muted)]">{name}</dt><dd className="mt-1 text-lg font-semibold tabular-nums">{compact(business.metrics[name].value)}</dd>{business.metrics[name].percentageChange !== null && <p className="text-xs text-[var(--m-muted)]">{business.metrics[name].percentageChange! >= 0 ? "+" : ""}{business.metrics[name].percentageChange}%</p>}</div>)}</dl><p className="mt-4 text-xs text-[var(--m-muted)]">{business.channels.map((channel) => [channel.name, channel.platform].filter(Boolean).join(" · ")).join("; ") || "Metrics unavailable"}</p></article>)}</div>
    </section>
    <section className="mt-8" aria-labelledby="health-heading"><h2 id="health-heading" className="mb-3 text-lg font-semibold">Source health &amp; freshness</h2><div className="money-card divide-y divide-[var(--m-line)] px-5">{([data.ats, data.spd, data.leadTesting, data.rentals, data.social] as SourceResult<unknown>[]).map((source) => <div key={source.source} className="flex items-start justify-between gap-4 py-4"><div><p className="font-medium">{source.source}</p><p className="mt-1 text-xs text-[var(--m-muted)]">{source.freshness}{source.updatedAt ? ` · ${new Date(source.updatedAt).toLocaleString("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" })}` : ""}</p>{source.error && source.status === "error" && <p className="mt-1 text-xs text-[var(--m-alert)]">{source.error}</p>}</div><Status source={source} /></div>)}</div></section>
  </>;
}
