# ts-fin-app handoff

## Checkpoint — 2026-12-08 05:25 EST (Hermes): T-144 review build complete, production unchanged
- Scope: finished the local finance-dashboard polish on `feat/unified-command-center`. Personal tiles now exclude mapped business accounts and quarantine business-named unknown accounts; duplicate Plaid mirrors are excluded from personal spending; one-off, tax, and reimbursable activity remains reviewable without inflating recurring spend; incomplete source data cannot write a net-worth snapshot.
- Interface: phone-first bottom navigation, explicit personal-versus-combined money labels, entity-separation and source-quality disclosures, one prioritized next action, compact budget/business summaries, missing-data states, and accessible focus/reduced-motion behavior.
- Verification: `npm test` 13/13; `check-budget`, `check-tags`, and `check-reports` passed; `npx tsc --noEmit` passed; `npm run build` passed all 11 generated pages/15 routes; `hq-push --dry-run` passed all four sections; local production-mode `/` and `/budget` returned 200; a 390×844 Chrome render completed.
- Safety: no production deployment, database write, migration, account change, or finance categorization was performed. The build reads the existing mappings and tags only.
- Next: Terry reviews the branch preview. Merge/deploy remains a separate decision; current production is unchanged.

## Checkpoint — 2026-11-27 22:15 EST (Claude Code): reviewed 8fc4724, rewards tracker PLAN sent, nothing built
- Active task: (1) review unmerged commit 8fc4724 on `feat/unified-command-center` (Business Pulse on home + /business page; local only, not pushed, not deployed; live is still the 10/02 build). (2) Plan a credit card rewards tracker (/rewards + home tile). Terry's rule: plan first, wait for OK.
- Review result: code is safe to merge. tsc clean, `next build` OK (11 routes), lint clean, `npm test` 7/7, check-budget / check-tags / check-reports ok, hq-push --dry-run 4/4 ok. Playwright 390x844: `/` light and `/business` dark render, no horizontal scroll, only console error is favicon 404.
- Caveats before it goes live: Vercel has NONE of the 9 new env vars (ATS_SUPABASE_*, SPD_SUPABASE_*, POSTIZ_*, LTS_RENTAL_*), so ATS / SPD / Social would show "Needs connection" in production. Social numbers look wrong (followers 0, "+5%" on nearly every metric, a timestamp one day in the future). LTS Rentals has no LTS_RENTAL_ACCESS_TOKEN, so it shows the North Star fallback. Page <title> is still "Terry HQ" while the h1 is "North Star Command Center".
- PRE-EXISTING BUG (also on main and live, not from 8fc4724): check-against-brief is 4/7. Home spend tile shows yesterday $291 / month so far $55,542; the Money Brief says $146 / $32,833. Cause: founder-os finance_summary.py drops transactions from mirrored duplicate accounts (dup_ids); lib/money.ts getMoneyView computes dupIds for balances but never filters the spend rows with them. Not fixed; waiting for Terry.
- Rewards investigation: 7 credit cards, all in Plaid now (manual_accounts is empty; no Apple Card): Amex Platinum 2004, Amex Business Gold 1000 (ATS), Bonvoy Amex 5006, Venture X 7327, Citi AAdvantage 3735, Citi Simplicity 5517 (no rewards), Chase 1110 "T. SCOTT JR" (LTS, product unknown). Plan: 2 tables (reward_programs, reward_cards with jsonb rates), pure math in lib/rewards.ts, scripts/check-rewards.mjs. Not written yet.
- Git: branch feat/unified-command-center @ 8fc4724, clean except untracked .ai/. Nothing committed, pushed, deployed or migrated this session.
- Next: Terry answers the plan questions (Chase 1110 product, refunds netted or skipped, business cards included) and says go; then build. Separately: his OK to fix the spend double-count, and his call on adding the business keys to Vercel before merging 8fc4724.

## Update — 2026-10-02 18:10 EDT: migrations APPLIED, pushed, founder-os done
- Terry: "apply" then "commit and push when migration is done and yes change founder os".
- Applied to acouuzcc: 20261003000000_tagging_and_manual, 20261004000000_rent, 20261005000000_transactions_removed_at (view now hides removed rows).
- Fixed: ENTITY_TONE moved from the client TagSheet into lib/tags.ts (server component couldn't dot into a client module → /transactions 500).
- QA after migration: /transactions and /reports 200; Playwright round-trip tagged Lyft → LTS + property_ops, chip persisted after reload, showed under the LTS filter, Reset cleared it; 0 page errors, no horizontal scroll. hq-push --dry-run: money/tags/today/ventures ok. tsc + build clean.
- Pushed: main 5ef154c (app) + 796166a (removed_at migration). Vercel deploys from push; verify ts-fin-app.vercel.app/transactions on the phone.
- founder-os: 5A/5B/5C done, tested, pushed (see founder-os handoff).
- Next for Terry: add the Citi/Apple/PFCU 6450 balances under Assets; add units under Rent; tag VIP Cabinets ($4,082, personal Plat) to LTS + a property; "always tag" Lowe's.

## Handoff — 2026-10-02 evening (Claude Code): personal finance app, phases 0–4 BUILT, migrations NOT applied
- Terry: "build this into a real personal finance app ... match spend category ... business or personal ... track and monitor my spend and net worth and assets rent etc". Plan at ~/.claude/plans/i-dont-want-you-dazzling-sundae.md (approved). Decisions: single user + Vercel SSO; overrides in a table founder-os will respect; manual accounts for Citi/Apple/PFCU 6450.
- NEW migrations (files only, NOT applied; need Terry's go): `supabase/migrations/20261003000000_tagging_and_manual.sql` (account_entities seeded w/ 5 masks, transaction_overrides, tag_rules, budget_lines seeded from the old BUDGET array, manual_accounts, view `transactions_tagged` with security_invoker) and `20261004000000_rent.sql` (property_units, rent_ledger, renovation_costs). RLS on, no policies.
- NEW pages: /transactions (feed by month, entity pills, search, "Check" filter, tap row → bottom-sheet TagSheet: entity / domain_tag / budget line / property / note / "always tag X like this"; rules list w/ delete), /reports (personal by default; entity tabs; 6-mo trend bars; by category → merchants → drill rows), /assets (net worth + trend, Plaid list, manual accounts add/edit/remove, properties editable incl. debt_in_plaid, investments & crypto add/edit), /rent (units per property, rent due vs received w/ Mark paid, vacancy, renovation costs = typed + card spend tagged to the property), /budget (edit monthly amounts + lumpy). Shared `components/Shell.tsx` + `components/AppNav.tsx`; home keeps anchor pills beneath the app nav.
- Writes: Next server actions in `app/actions.ts` (setOverride, saveRule, deleteRule, upsertManualAccount, deleteManualAccount, updateProperty, upsertInvestment, updateBudgetLine, upsertUnit, deleteUnit, recordRent, addRenovationCost, deleteRenovationCost). /api/db stays read-only.
- Logic: `lib/tags.ts` (entities, domain tags, matchRule/applyRules), `lib/budget.ts` (DEFAULT_BUDGET rows + compileLines; computeBudget honors entity + budget_key overrides, takes DB rows), `lib/reports.ts` (isSpendRow/byCategory/byEntity/byMerchant/trend/samePoint), `lib/tagged.ts` (fetchTagged, tagChoices, fetchRules, month helpers), `lib/finance.ts` (budgetRows, businessMasks; getBudgetView reads transactions_tagged with fallback to raw transactions until the migration lands), `lib/money.ts` (manual_accounts folded into summarizeAccounts via manualAsAccount; tolerant if table missing). `scripts/hq-push.mjs` gained a `tags` section that materializes rules hourly (ignoreDuplicates so manual tags win).
- Home spend tile still reads categorized_transactions on purpose (keeps check-against-brief green until founder-os 5A).
- Checks: tsc clean; `next build` OK (10 routes); check-budget / check-tags / check-reports ok; check-against-brief 7/7 ok after clearing a stale .next/cache/fetch-cache (the stale numbers were pre-existing, not from this work); Playwright 390×844 light+dark: /, /assets, /rent, /budget render with 0 console errors and no horizontal scroll; /transactions and /reports 500 until the view exists ("Could not find the table 'public.transactions_tagged'"). hq-push dry run NOT re-run (tags section will error until migration).
- Git: main, all of this UNCOMMITTED and unpushed. Nothing deployed.
- founder-os PHASE 5 (PROPOSAL ONLY, nothing edited): 5A finance_categorize.run() reads transaction_overrides and applies domain_tag/entity (+flags fix) before upsert; 5B entity_for() reads account_entities w/ config.yaml fallback; 5C plaid_sync honors Plaid `removed` via a new transactions.removed_at column. Needs Terry's yes.
- NEXT (Terry): (1) say "apply" → I apply both migrations to acouuzccqkcpyrckrgwg via Supabase MCP, then re-QA /transactions and /reports and the tag round-trip; (2) commit + push main (deploys); (3) decide on founder-os 5A so the Money Brief respects tags. Then populate: add Citi Simplicity/AAdvantage/Apple/PFCU 6450 under Assets, add units under Rent.

## Handoff — 2026-10-01 13:40 EDT (Claude Code): MERGED + LIVE, Plaid keys + Connect a bank
- Terry: "merge and add in keys with the cli for vercel".
- main fast-forwarded locally to 60a0524 (rebuild + HQ + connect-bank). **NOT pushed to GitHub**: auto mode denied setting up git credentials. origin/main is still 1c05389, so Terry must run `git push origin main` from ~/code/ts-fin-app.
- Production deployed via `vercel deploy --prod` from local main: https://ts-fin-app.vercel.app shows Terry HQ. Unauthenticated returns 302 (SSO protection = all).
- Plaid keys added with the Vercel CLI as sensitive vars on Production and all Preview branches: PLAID_CLIENT_ID, PLAID_SECRET, PLAID_ENV (=production), values from founder-os config.yaml. CLI quirk: preview needs an empty branch arg (`vercel env add NAME preview "" --value ...`).
- New: "Connect a bank" card on the home page. lib/plaid.ts plus /api/plaid/link-token and /api/plaid/exchange; the exchange inserts into public.plaid_tokens with an empty cursor, and Founder OS syncs it at 02:00. Plaid's Link script is loaded on demand (no npm dependency).
- Checks: tsc clean; build OK; the link-token POST on preview and on prod returned a link-production token. Exchange is NOT end-to-end tested (that needs a real bank link, which is a billed Plaid item). Visual check at 390 was not possible: the Playwright MCP browser was held by another session and no CLI browser was installed. The rendered HTML was verified ("8 bank logins connected", 20 accounts).
- Risk: OAuth banks (Chase, BofA, Wells, etc.) need a redirect URI registered in the Plaid dashboard; without one, Link may fail for them. Non-OAuth banks work.
- SECURITY NOTE: during this session a failed sed redaction printed the Plaid client_id and secret into the Claude session transcript (local only). Optional: rotate the secret in the Plaid dashboard, then update founder-os config.yaml and the Vercel env.

## Handoff — 2026-10-01 01:05 EDT (Claude Code): Terry HQ (Money + Today + Ventures)
- Terry chose "build all 3 sections" and confirmed the $75K on 2120 N 58th IS the HELOC.
- Migration `20261001010000_hq_status_and_heloc.sql` APPLIED: properties.debt_in_plaid (true only for 2120 N 58th) and the new table public.hq_status (RLS, service only). Net worth is now $1,780,759 (+$75,000).
- `scripts/hq-push.mjs` runs hourly via **launchd `com.terry.hq-push`** (~/Library/LaunchAgents/com.terry.hq-push.plist, log ~/Library/Logs/hq-push.log). It upserts today's net_worth_snapshots row, plus hq_status `today` (from the Hermes command dashboard at 127.0.0.1:9120, all cron jobs.json files, and launchctl gateway state) and `ventures` (terry-os core.sweep and deadlines). Calendar links are stripped. Sections fail independently.
- Money math moved to `lib/money.ts` (no aliases, erasable TS) so Node 24 imports it directly. `lib/finance.ts` is now a server-only wrapper.
- Checks: tsc clean; build OK; check-against-brief 7/7; `hq-push` dry run then a real run all ok; the launchd first run logged money/today/ventures ok and exited 0; Playwright at 390 light/dark had 0 console errors; the preview fetched via `vercel curl` shows all 3 sections; unauthenticated preview returns 302.
- Commit bc0e1c9 on rebuild/live-data (local, NOT pushed). Preview: https://ts-fin-kessy7yb7-terrysc107-9627s-projects.vercel.app
- Notes/risks: the Mac must be awake for hourly updates (the page warns when data is 3h+ stale). The net worth snapshot now comes from hq-push, so the founder-os snapshot edit is no longer needed. ventures.json is missing ts-fin-app, founder-os and atspd-website. Notion property values (e.g. 58th St $325K) differ from Supabase properties ($300K); not reconciled.

## Update — 2026-10-01 00:55 EDT: production leak CLOSED (Terry asked)
- Vercel project ts-fin-app ssoProtection set from all_except_custom_domains to **all** (via `vercel api` PATCH; the MCP connector is read-only and got a 403).
- Verified unauthenticated: ts-fin-app.vercel.app `/` and `/api/recurring-spend`, the project alias, and the preview all return 302 to Vercel login.
- Nothing on this Mac (~/.hermes, ~/code, ~/north-star-os) references these URLs, so nothing broke.
- Blocker 1 below is resolved. Merge is still Terry's call.

## Handoff — 2026-10-01 00:20 EDT (Claude Code): overnight live-data rebuild

### Active task / goal
Run `.ai/REBUILD-PLAN.md`: turn the dashboard into Terry's live, phone-first money view on the `public` tables.

### Status by phase
- **Phase 1 (live data): DONE.**
  - The migration `supabase/migrations/20261001000000_public_wealth_tables.sql` was APPLIED to acouuzccqkcpyrckrgwg. It copies properties (6), goals (10), investment_accounts (5), net_worth_snapshots (1), income_streams (18), ai_insights (11), context_store (180) into `public`. Row counts match north_star. RLS is on with no policies, so only the service role can read. It is additive only; north_star is untouched.
  - `investment_accounts.in_plaid` is set for M1 and both ThinkorSwim accounts so they aren't counted twice. `net_worth_snapshots` has a unique (client_id, snapshot_date).
  - Deviation from this repo's CLAUDE.md ("don't duplicate north_star into public"): approved in the plan. The migration lives in this repo, not north-star-os, because it touches only `public`.
  - New home `/` is server-rendered from `lib/finance.ts`, a port of Founder OS `finance_summary.py`.
  - Legacy modules moved to `/details`. Their browser reads go through `/api/db`, a read-only proxy that replays the query with the service role. It allowlists tables and ops; `plaid_tokens` is not readable. It pages past the 1000-row cap.
  - Transaction tabs exclude TRANSFER_IN/OUT, LOAN_PAYMENTS and LOAN_DISBURSEMENTS. September spend reads $27,847, against $27,506 in the Brief; the gap is refunds. Before the fix it was ~$108K.
  - Single sync owner: deleted `app/api/plaid/sync` and the vercel.json cron.
- **Phase 2 (automatic net worth): HALF.** The dashboard computes live net worth with the plan's formula and shows a trend from snapshots. The nightly snapshot writer in Founder OS was **NOT done**: auto mode denied edits to ~/code/founder-os (shared/live job). See founder-os handoff for the ready design.
- **Phase 3:** the phone-first home is DONE. The Plaid Link button was **NOT done**: Vercel has no PLAID_CLIENT_ID/PLAID_SECRET and the guardrail says don't push secrets.

### Checks run (exact results)
- `npx tsc --noEmit`: clean. `npm run build`: compiled, all routes OK.
- `node scripts/check-against-brief.mjs http://localhost:3417`: 7/7 ok (cash $46,335; cards $53,650; limit cards $20,795 of $53,200; LOC $123,414 of $175,500; yesterday $40; Sept MTD $27,506; Aug same point $42,447).
- Preview fetched via `vercel curl` shows identical numbers, so the Vercel env points at acouuzcc.
- Playwright at 390px, light and dark: renders correctly, no console errors except a missing favicon 404. `/details` at 1280 loads live data; Sept P&L shows income $57,882 and spend $27,847.
- `/api/db`: the allowed query works; `plaid_tokens` and `delete` are rejected with 400; paging returned 3,549 rows with 3,549 unique.
- Unauthenticated POST to the preview's `/api/db` returns 401 (Vercel SSO).
- `npm run lint`: NOT run. ESLint was never configured; it prompts for setup.

### Git
- Branch `rebuild/live-data`, commit 649e0c2. **Local only, not pushed.** main is untouched @1c05389.
- Preview: https://ts-fin-dxz9kbcol-terrysc107-9627s-projects.vercel.app (Vercel login required)
- Untracked: `.ai/`. `.env.local` (gitignored) was written from founder-os config for local dev.

### Blockers / risks (Terry)
1. **SECURITY, live now (predates this work):** production `https://ts-fin-app.vercel.app` is PUBLIC (protection = all_except_custom_domains, which leaves the production domain open). Its `/api/recurring-spend` returns real transaction data to anyone, and `/api/ask-northstar` and `/api/quarterly-report` also run with the service role. Fix: Vercel → ts-fin-app → Settings → Deployment Protection → protect all deployments including production. Or pause the prod deployment. **Do NOT merge this branch until production is protected or the app has its own login**; otherwise the new home and `/api/db` go public.
2. **Possible net worth double count:** the March snapshot note says "HELOC on 2120 N 58th = $70K". If that property's $75K debt_balance IS the HELOC (Plaid reports it at $117,696 as a line of credit), net worth is understated by ~$75K. Terry should confirm what that $75K is.
3. Property values and mortgage balances are from Mar 29 / May 17. Need Terry's update.
4. A second Plaid touchpoint exists: pg_cron `weekly-plaid-balance-sync` (Sun 06:00) calls the `fetch-balances` edge function. It wasn't changed. Edge functions `create-link-token`, `exchange-token`, `fetch-balances` and `finance-chat` have verify_jwt=false.
5. Legacy `/details` quirks that predate this work: "Vacancy alert: 6 units vacant" counts rented units; the P&L tables overflow on desktop.

### Next step
Terry: (1) protect production in Vercel; (2) answer the HELOC question and update property values; (3) approve the founder-os snapshot edit (or make it himself); (4) look at the preview on his phone and decide on push/merge.

<!-- AUTO-STATE (regenerated by claude_handoff.sh — safe to ignore, safe to delete) -->

_Current repo state, refreshed automatically. This block is replaced, never appended —
it is not a handoff. Real checkpoints live above, newest first._

- Updated: 2026-11-27 22:04:26 EST
- Branch: feat/unified-command-center
- Last commit: 8fc4724 feat: add unified North Star command center
- Working tree: 1 uncommitted file(s)

<!-- END AUTO-STATE -->

---
## Handoff — 2026-10-02 (Claude Code): live budget bars (built, NOT deployed)
- Terry asked for line-item budgets in Terry HQ that update with Plaid so he can check before spending.
- Added: lib/budget.ts (budget lines with amounts from Jan–Sep 2026 averages; pure bucketing logic), getBudgetView in lib/finance.ts, components/money/Budget.tsx, a Budget tab and section at the top of page.tsx, and scripts/check-budget.mjs.
- Checks: tsc clean; `node scripts/check-budget.mjs` ok; `next build` ok; screenshots at 390px in light and dark are fine with no horizontal scroll.
- The production deploy was BLOCKED by the auto mode classifier, so Terry runs `vercel deploy --prod` himself. Nothing is committed (5 files).
- Known gap: founder-os plaid_sync ignores Plaid `removed`, so there are 199 stale pending transactions since May. The budget counts only pending rows from the last 7 days. The real fix is in plaid_sync and needs Terry's OK, because it is the live job.
- Bars refresh once a day (02:00 sync). A midday or 5pm sync would need a change to the launchd schedule (Terry's call).
- 2026-10-02: 9f2abea PUSHED by Terry (gh re-authenticated, setup-git done); Vercel production deploy Ready. Budget is LIVE on ts-fin-app.vercel.app. Rides/Uber Eats were mostly a former partner's Amex card, which Terry is cancelling; reimbursements go out as transfers, which the budget does not count.
