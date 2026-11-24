import "server-only";

import { unstable_cache } from "next/cache";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createServerClient, CLIENT_ID } from "@/lib/supabase";
import { aggregateContributions, finiteNumber, loadAllPages, publicSourceError, summarizeSettledChannels } from "@/lib/command-center-utils";

export type SourceStatus = "live" | "partial" | "needs_connection" | "error";
export type SourceResult<T> = {
  status: SourceStatus;
  source: string;
  updatedAt: string | null;
  freshness: string;
  error?: string;
  metrics: T;
};

type NullableNumber = number | null;
export type AtsMetrics = { activeCohorts: NullableNumber; activeEnrollments: NullableNumber; leads30d: NullableNumber; tuitionPayments30d: NullableNumber; openTuitionReceivable: NullableNumber; unpaidPayroll: NullableNumber; unpaidExpenses: NullableNumber };
export type SpdMetrics = { totalUsers: NullableNumber; newUsers30d: NullableNumber; wau: NullableNumber; truePaid: NullableNumber; onTrial: NullableNumber; revenue30d: NullableNumber; netPaidMovement30d: NullableNumber; expiring14d: NullableNumber; openQuestionDefects: NullableNumber };
export type LeadTestingMetrics = { openJobs: NullableNumber; upcomingAppointments: NullableNumber; payments30d: NullableNumber; openInvoices: NullableNumber; openReceivable: NullableNumber; currentCertificates: NullableNumber; expiringCertificates: NullableNumber };
export type RentalMetrics = { propertyCount: NullableNumber; portfolioValue: NullableNumber; occupiedUnits: NullableNumber; totalUnits: NullableNumber; monthlyRent: NullableNumber; pendingApprovals: NullableNumber; portalUrl: string | null };
export type SocialMetricName = "reach" | "views" | "likes" | "comments" | "shares" | "followers";
export type SocialValue = { value: NullableNumber; percentageChange: NullableNumber };
export type SocialChannel = { name: string; platform: string | null; integrationId: string; updatedAt: string | null; metrics: Record<SocialMetricName, SocialValue> };
export type SocialBusiness = { key: "ats" | "spd" | "lts"; label: string; channels: SocialChannel[]; metrics: Record<SocialMetricName, SocialValue> };
export type SocialMetrics = { connectedChannels: NullableNumber; businesses: SocialBusiness[] };
export type CommandCenter = { generatedAt: string; ats: SourceResult<AtsMetrics>; spd: SourceResult<SpdMetrics>; leadTesting: SourceResult<LeadTestingMetrics>; rentals: SourceResult<RentalMetrics>; social: SourceResult<SocialMetrics> };

const emptyAts = (): AtsMetrics => ({ activeCohorts: null, activeEnrollments: null, leads30d: null, tuitionPayments30d: null, openTuitionReceivable: null, unpaidPayroll: null, unpaidExpenses: null });
const emptySpd = (): SpdMetrics => ({ totalUsers: null, newUsers30d: null, wau: null, truePaid: null, onTrial: null, revenue30d: null, netPaidMovement30d: null, expiring14d: null, openQuestionDefects: null });
const emptyLeads = (): LeadTestingMetrics => ({ openJobs: null, upcomingAppointments: null, payments30d: null, openInvoices: null, openReceivable: null, currentCertificates: null, expiringCertificates: null });
const emptyRentals = (): RentalMetrics => ({ propertyCount: null, portfolioValue: null, occupiedUnits: null, totalUnits: null, monthlyRent: null, pendingApprovals: null, portalUrl: process.env.LTS_RENTAL_PORTAL_URL || null });
const metricNames: SocialMetricName[] = ["reach", "views", "likes", "comments", "shares", "followers"];
const blankSocialValues = () => Object.fromEntries(metricNames.map((name) => [name, { value: null, percentageChange: null }])) as Record<SocialMetricName, SocialValue>;
const emptySocial = (): SocialMetrics => ({ connectedChannels: null, businesses: (["ats", "spd", "lts"] as const).map((key) => ({ key, label: key === "ats" ? "Aseptic Technical Solutions" : key === "spd" ? "SPD Cert Prep" : "LTS Lead Testing", channels: [], metrics: blankSocialValues() })) });
const iso = (d: Date) => d.toISOString();
const dollars = (cents: unknown) => { const value = finiteNumber(cents); return value === null ? 0 : value / 100; };
const sum = <T>(rows: T[] | null, pick: (row: T) => number) => (rows || []).reduce((total, row) => total + pick(row), 0);
function client(url?: string, key?: string) { return url && key ? createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } }) : null; }
function fail<T>(source: string, metrics: T, e: unknown): SourceResult<T> { console.error(`[command-center] ${source}`, e); return { status: "error", source, updatedAt: null, freshness: "Unavailable", error: publicSourceError(source), metrics }; }
function requireOk(results: { error: { message: string } | null }[]) { const failed = results.find((result) => result.error); if (failed?.error) throw new Error(failed.error.message); }

export async function loadAts(now = new Date()): Promise<SourceResult<AtsMetrics>> {
  try {
    const sb = client(process.env.ATS_SUPABASE_URL, process.env.ATS_SUPABASE_SERVICE_ROLE_KEY);
    if (!sb) return { status: "needs_connection", source: "ATS Supabase", updatedAt: null, freshness: "Connector not configured", metrics: emptyAts() };
    const since = iso(new Date(now.getTime() - 30 * 864e5));
    const [cohorts, enrollments, leads, accounts, payments] = await Promise.all([
      sb.from("cohorts").select("id", { count: "exact", head: true }).eq("status", "active"),
      sb.from("enrollments").select("id", { count: "exact", head: true }).eq("status", "active"),
      sb.from("leads").select("id", { count: "exact", head: true }).gte("created_at", since),
      loadAllPages((from, to) => sb.from("tuition_accounts").select("id,tuition_cents").eq("status", "open").range(from, to)),
      loadAllPages((from, to) => sb.from("tuition_payments").select("account_id,amount_cents,paid_on").eq("status", "completed").range(from, to)),
    ]);
    requireOk([cohorts, enrollments, leads]);
    const [payrollResult, expensesResult] = await Promise.allSettled([
      loadAllPages((from, to) => sb.from("payroll_entries").select("amount_cents").is("paid_on", null).is("voided_at", null).range(from, to)),
      loadAllPages((from, to) => sb.from("staff_expenses").select("amount_cents").is("voided_at", null).range(from, to)),
    ]);
    const payroll = payrollResult.status === "fulfilled" ? payrollResult.value : null;
    const expenses = expensesResult.status === "fulfilled" ? expensesResult.value : null;
    const openIds = new Set(accounts.map((row) => row.id));
    const paidToOpen = sum(payments, (row) => openIds.has(row.account_id) ? finiteNumber(row.amount_cents) ?? 0 : 0);
    const payments30d = sum(payments, (row) => row.paid_on && new Date(row.paid_on) >= new Date(since) ? finiteNumber(row.amount_cents) ?? 0 : 0);
    const optionalErrors = [!payroll ? "payroll" : null, !expenses ? "expenses" : null].filter(Boolean);
    return { status: optionalErrors.length ? "partial" : "live", source: "ATS Supabase", updatedAt: iso(now), freshness: optionalErrors.length ? `Live required metrics; ${optionalErrors.join(" and ")} unavailable` : "Live query", error: optionalErrors.length ? `Optional ${optionalErrors.join(" and ")} metrics unavailable.` : undefined, metrics: { activeCohorts: cohorts.count || 0, activeEnrollments: enrollments.count || 0, leads30d: leads.count || 0, tuitionPayments30d: dollars(payments30d), openTuitionReceivable: dollars(Math.max(0, sum(accounts, (row) => finiteNumber(row.tuition_cents) ?? 0) - paidToOpen)), unpaidPayroll: !payroll ? null : dollars(sum(payroll, (row) => finiteNumber(row.amount_cents) ?? 0)), unpaidExpenses: !expenses ? null : dollars(sum(expenses, (row) => finiteNumber(row.amount_cents) ?? 0)) } };
  } catch (e) { return fail("ATS Supabase", emptyAts(), e); }
}

export async function loadSpd(): Promise<SourceResult<SpdMetrics>> {
  try {
    const sb = client(process.env.SPD_SUPABASE_URL, process.env.SPD_SUPABASE_SERVICE_ROLE_KEY);
    if (!sb) return { status: "needs_connection", source: "SPD metrics snapshots", updatedAt: null, freshness: "Connector not configured", metrics: emptySpd() };
    const { data, error } = await sb.schema("public").from("metrics_snapshots").select("captured_on,total_users,new_users_30d,wau,true_paid,on_trial,ledger_30d_cents,net_paid_movement_30d,expiring_14d,open_question_defects,created_at").order("captured_on", { ascending: false }).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (error) throw new Error(error.message);
    if (!data) return { status: "partial", source: "SPD metrics snapshots", updatedAt: null, freshness: "No snapshot available", metrics: emptySpd() };
    const metrics = { totalUsers: finiteNumber(data.total_users), newUsers30d: finiteNumber(data.new_users_30d), wau: finiteNumber(data.wau), truePaid: finiteNumber(data.true_paid), onTrial: finiteNumber(data.on_trial), revenue30d: finiteNumber(data.ledger_30d_cents) === null ? null : dollars(data.ledger_30d_cents), netPaidMovement30d: finiteNumber(data.net_paid_movement_30d), expiring14d: finiteNumber(data.expiring_14d), openQuestionDefects: finiteNumber(data.open_question_defects) };
    const hasMetrics = Object.values(metrics).some((value) => value !== null);
    return { status: hasMetrics ? "live" : "partial", source: "SPD metrics snapshots", updatedAt: data.created_at || data.captured_on, freshness: hasMetrics ? `Snapshot ${data.captured_on}` : "Snapshot contains no valid metrics", error: hasMetrics ? undefined : "SPD metrics snapshot is incomplete.", metrics };
  } catch (e) { return fail("SPD metrics snapshots", emptySpd(), e); }
}

export async function loadLeadTesting(now = new Date()): Promise<SourceResult<LeadTestingMetrics>> {
  try {
    const sb = createServerClient(); const since = iso(new Date(now.getTime() - 30 * 864e5)); const today = iso(now).slice(0, 10); const soon = iso(new Date(now.getTime() + 60 * 864e5)).slice(0, 10);
    const [jobs, appts, payments, invoices, certs, expiring] = await Promise.all([
      sb.from("lts_jobs").select("id", { count: "exact", head: true }).is("closed_at", null),
      sb.from("lts_appointments").select("id", { count: "exact", head: true }).gte("starts_at", iso(now)).neq("status", "cancelled"),
      loadAllPages((from, to) => sb.from("lts_payments").select("amount_cents").eq("status", "completed").gte("paid_at", since).range(from, to)),
      loadAllPages((from, to) => sb.from("lts_invoices").select("amount_cents").in("status", ["open", "sent", "overdue"]).range(from, to)),
      sb.from("lts_certificate_metadata").select("id", { count: "exact", head: true }).eq("status", "current"),
      sb.from("lts_certificate_metadata").select("id", { count: "exact", head: true }).eq("status", "current").gte("expires_on", today).lte("expires_on", soon),
    ]);
    requireOk([jobs, appts, certs, expiring]);
    return { status: "live", source: "North Star · LTS Lead Testing", updatedAt: iso(now), freshness: "Live query", metrics: { openJobs: jobs.count || 0, upcomingAppointments: appts.count || 0, payments30d: dollars(sum(payments, (row) => finiteNumber(row.amount_cents) ?? 0)), openInvoices: invoices.length, openReceivable: dollars(sum(invoices, (row) => finiteNumber(row.amount_cents) ?? 0)), currentCertificates: certs.count || 0, expiringCertificates: expiring.count || 0 } };
  } catch (e) { return fail("North Star · LTS Lead Testing", emptyLeads(), e); }
}

async function portalJson(path: string) {
  const base = process.env.LTS_RENTAL_SUPABASE_URL!; const headers = { apikey: process.env.LTS_RENTAL_SUPABASE_ANON_KEY!, Authorization: `Bearer ${process.env.LTS_RENTAL_ACCESS_TOKEN!}` };
  const response = await fetch(`${base}/rest/v1/${path}`, { headers, cache: "no-store" });
  if (!response.ok) throw new Error(`Rental portal ${response.status}`); return response.json();
}
export async function loadRentals(now = new Date()): Promise<SourceResult<RentalMetrics>> {
  const portalUrl = process.env.LTS_RENTAL_PORTAL_URL || null;
  if (process.env.LTS_RENTAL_ACCESS_TOKEN && process.env.LTS_RENTAL_SUPABASE_URL && process.env.LTS_RENTAL_SUPABASE_ANON_KEY) {
    try {
      const [dashboard, units, approvals] = await Promise.all([portalJson("v_executive_dashboard?select=total_properties,total_units,occupied_units,vacant_units,rent_due_mtd,rent_collected_mtd,total_outstanding,needs_owner_approval"), portalJson("v_property_units_owner?select=property_id,lease_id,unit_status"), portalJson("v_approval_queue?select=id" )]);
      const d = dashboard[0] || {}; const unitRows = units as Record<string, unknown>[];
      const unitLeaseDataAvailable = unitRows.length > 0 && unitRows.some((unit) => "lease_id" in unit || "unit_status" in unit);
      const rentalMetrics = { propertyCount: finiteNumber(d.total_properties), portfolioValue: null, occupiedUnits: unitLeaseDataAvailable ? unitRows.filter((unit) => Boolean(unit.lease_id) || String(unit.unit_status).toLowerCase() === "occupied").length : finiteNumber(d.occupied_units), totalUnits: unitLeaseDataAvailable ? unitRows.length : finiteNumber(d.total_units), monthlyRent: finiteNumber(d.rent_due_mtd), pendingApprovals: finiteNumber(d.needs_owner_approval) ?? (Array.isArray(approvals) ? approvals.length : null), portalUrl };
      const hasMetrics = [rentalMetrics.propertyCount, rentalMetrics.occupiedUnits, rentalMetrics.totalUnits, rentalMetrics.monthlyRent, rentalMetrics.pendingApprovals].some((value) => value !== null);
      return { status: hasMetrics ? "live" : "partial", source: "Isabel rental portal", updatedAt: iso(now), freshness: hasMetrics ? "Live portal query" : "Portal returned no valid metrics", error: hasMetrics ? undefined : "Isabel rental metrics are incomplete.", metrics: rentalMetrics };
    } catch (e) { return fail("Isabel rental portal", { ...emptyRentals(), portalUrl }, e); }
  }
  try {
    const data = await loadAllPages((from, to) => createServerClient().from("properties").select("current_value").eq("client_id", CLIENT_ID).range(from, to));
    return { status: "needs_connection", source: "North Star fallback", updatedAt: iso(now), freshness: "Property summary only", error: "Connect Isabel's live portal for occupancy, rent, and approvals.", metrics: { ...emptyRentals(), propertyCount: data.length, portfolioValue: sum(data, (row) => finiteNumber(row.current_value) ?? 0), portalUrl } };
  } catch (e) {
    console.error("[command-center] North Star rental fallback", e);
    return { status: "needs_connection", source: "North Star fallback", updatedAt: null, freshness: "Property summary unavailable", error: "Connect Isabel's live portal. Property summary unavailable.", metrics: { ...emptyRentals(), portalUrl } };
  }
}

type PostizIntegration = { id?: string; _id?: string; name?: string; identifier?: string; provider?: string; type?: string };
type AnalyticsRow = { label?: string; percentageChange?: number; data?: { total?: number; date?: string }[] };
const postizFetch = unstable_cache(async (path: string) => { const response = await fetch(`${(process.env.POSTIZ_API_URL || "https://api.postiz.com").replace(/\/$/, "")}/public/v1${path}`, { headers: { Authorization: process.env.POSTIZ_API_KEY || "" } }); if (!response.ok) throw new Error(`Postiz ${response.status}`); return response.json(); }, ["postiz-command-center"], { revalidate: 3600 });
function socialKey(name: string): SocialBusiness["key"] | null { const n = name.toLowerCase(); return n.includes("aseptic technical") ? "ats" : n.includes("spd cert prep") ? "spd" : n.includes("lts lead testing") ? "lts" : null; }
function normalizeMetric(label = ""): SocialMetricName | null { const l = label.toLowerCase(); return metricNames.find((name) => l.includes(name)) || (l.includes("impression") ? "views" : null); }
export async function loadSocial(now = new Date()): Promise<SourceResult<SocialMetrics>> {
  try {
    if (!process.env.POSTIZ_API_KEY) return { status: "needs_connection", source: "Postiz public API", updatedAt: null, freshness: "Connector not configured", metrics: emptySocial() };
    const raw = await postizFetch("/integrations"); const integrations: PostizIntegration[] = Array.isArray(raw) ? raw : raw.integrations || raw.data || [];
    const relevant = integrations.map((integration) => ({ integration, key: socialKey(integration.name || "") })).filter((item): item is { integration: PostizIntegration; key: SocialBusiness["key"] } => Boolean(item.key));
    const settled = await Promise.allSettled(relevant.map(async ({ integration, key }) => { const id = String(integration.id || integration._id || ""); const rows: AnalyticsRow[] = await postizFetch(`/analytics/${encodeURIComponent(id)}?date=30`); const metrics = blankSocialValues(); let updatedAt: string | null = null; for (const row of rows) { const metric = normalizeMetric(row.label); if (!metric) continue; const latest = [...(row.data || [])].sort((a, b) => String(b.date).localeCompare(String(a.date)))[0]; metrics[metric] = { value: finiteNumber(latest?.total), percentageChange: finiteNumber(row.percentageChange) }; if (latest?.date && (!updatedAt || latest.date > updatedAt)) updatedAt = latest.date; } return { key, channel: { name: integration.name || "Connected channel", platform: integration.provider || integration.type || integration.identifier || null, integrationId: id, updatedAt, metrics } satisfies SocialChannel }; }));
    const summary = summarizeSettledChannels(settled);
    if (summary.failedCount) console.error(`[command-center] Postiz analytics failed for ${summary.failedCount} channel(s)`);
    const metrics = emptySocial(); metrics.connectedChannels = relevant.length; for (const { key, channel } of summary.successful) metrics.businesses.find((business) => business.key === key)!.channels.push(channel);
    for (const business of metrics.businesses) for (const name of metricNames) business.metrics[name] = aggregateContributions(business.channels.map((channel) => channel.metrics[name]));
    const hasAnyMetric = summary.successful.some(({ channel }) => metricNames.some((name) => channel.metrics[name].value !== null));
    const status = relevant.length === 0 ? "partial" : summary.status === "error" ? "error" : hasAnyMetric ? summary.status : "partial";
    return { status, source: "Postiz public API · 30 days", updatedAt: summary.successful.map((a) => a.channel.updatedAt).filter(Boolean).sort().at(-1) || iso(now), freshness: summary.failedCount ? `Cached up to 1 hour; ${summary.failedCount} channel${summary.failedCount === 1 ? "" : "s"} unavailable` : "Cached up to 1 hour", error: summary.failedCount ? `${summary.failedCount} social channel${summary.failedCount === 1 ? "" : "s"} unavailable.` : !hasAnyMetric && relevant.length ? "Postiz returned no valid metrics." : undefined, metrics };
  } catch (e) { return fail("Postiz public API", emptySocial(), e); }
}

export async function getCommandCenter(now = new Date()): Promise<CommandCenter> {
  const results = await Promise.allSettled([loadAts(now), loadSpd(), loadLeadTesting(now), loadRentals(now), loadSocial(now)]);
  const resolved = <T,>(index: number, source: string, metrics: T): SourceResult<T> => {
    const result = results[index];
    return result.status === "fulfilled" ? result.value as SourceResult<T> : fail(source, metrics, result.reason);
  };
  return { generatedAt: iso(now), ats: resolved(0, "ATS Supabase", emptyAts()), spd: resolved(1, "SPD metrics snapshots", emptySpd()), leadTesting: resolved(2, "North Star · LTS Lead Testing", emptyLeads()), rentals: resolved(3, "Isabel rental portal", emptyRentals()), social: resolved(4, "Postiz public API", emptySocial()) };
}
