# Changelog

All notable changes to `@marketbasketanalysis/mcp`.

## 0.8.0 (2026-11-12, not yet published)

The default tool set is read-only.

- **Breaking for hosts that call them by default:** `triage_opportunity`
  and `mine_hui_itemsets` leave the default registry and join the
  extended set (`MBA_TOOLSET=full`). The default registry is now
  `get_recommendations`, `get_bundle_for_cart`, `score_cross_sell`,
  `analyze_basket`, `get_opportunities`, `explain_opportunity`. The
  count is stated in the README Tool catalog.
  - `triage_opportunity` writes store data (it can archive a rule) and
    its only guard is a `confirm` flag the model sets itself.
  - `mine_hui_itemsets` changes no store data, but each call uploads
    an order payload that the hosted plane stores for 24 hours, spends
    hosted mining compute against a per-store hourly limit, and can
    enqueue an async job. That is not read-only in effect.
- Every tool now carries MCP tool annotations (`title`,
  `readOnlyHint`, `destructiveHint`, `idempotentHint`,
  `openWorldHint`). Every default tool says `readOnlyHint: true` and
  `destructiveHint: false`; `src/tools/index.test.ts` fails if a tool
  without them enters the default registry. The two tools that write
  (`triage_opportunity`, `execute_weekly_plan_action`) say
  `destructiveHint: true`.
- Carried from the unreleased work before this entry: tools tied to a
  switched-off product module (`get_weekly_plan`,
  `execute_weekly_plan_action`, `find_substitutes`, `get_rationale`,
  `propose_subscription_bundle`, `score_return_risk`,
  `predict_reorder`, `forecast_bundle`, `get_forecast_alerts`,
  `get_drift_alerts`, `explain_drift`) stay in the code and register
  with `MBA_TOOLSET=full`. For a host on 0.7.1, the default
  `tools/list` goes from the full toolset to the read-only set in one
  step.
- `get_opportunities` and the server instructions point at
  `explain_opportunity` as the follow-up, not `triage_opportunity`.
- Listing metadata: `server.json` `repository` names the public repo
  `48x-ai/marketbasketanalysis-mcp` (0.7.1's registry entry points at
  the private monorepo), `smithery.yaml` `github` does the same, and
  descriptions lead with "frequently bought together and bundles,
  ranked by profit from your own orders". API and MCP access are part
  of the Plus plan.
- The hosted endpoint runs without `MBA_TOOLSET`, so after its next
  deploy it serves the read-only set only.

Release steps (for a human; nothing here is published or deployed by
this change):

1. Merge to main once `scripts/ci-local.sh` is green.
2. Confirm the version reads 0.8.0 in `package.json`, `src/index.ts`,
   `src/http.ts`, and `server.json` (top-level `version` and
   `packages[0].version`).
3. In `packages/mcp`: `npm run typecheck`, `npm test`, `npm run build`.
4. Publish to npm per `docs/RELEASE.md` (tag `mcp-v0.8.0`). Verify
   with a cold `npx -y @marketbasketanalysis/mcp`: the startup line
   reports the README Tool catalog count.
5. Re-export `packages/mcp` into the public mirror
   `48x-ai/marketbasketanalysis-mcp`, then run its
   `publish-registry.yml` workflow so the official MCP Registry serves
   0.8.0 with the public repository link.
6. Build the hosted image locally, then deploy Fly app
   `marketbasketanalysis-mcp`. Check `/healthz` (version 0.8.0, the
   README count) and run `npm run e2e:mcp` in `tools/e2e`.
7. Work through "Open items after 0.8.0" in `REGISTRY-SUBMISSIONS.md`
   (Glama claim and re-scan, Smithery re-sync, registry check).

## 0.7.1 (2026-09-02)

Restores the documented cold install one-liner.

- New bin `mcp` -> `dist/index.js`. npm 9+ auto-selects a bin only when
  its name matches the unscoped package name, so with multiple bins and
  none named `mcp`, `npx -y @marketbasketanalysis/mcp` failed cold with
  "could not determine executable to run". Every listing and the README
  promise exactly that command. Existing bins unchanged.
- `repository` now points at the public standalone repo
  (48x-ai/marketbasketanalysis-mcp); 0.7.0's npm page linked the private
  monorepo, which 404s for visitors.

## 0.7.0 (2026-08-11)

Hosted streamable-HTTP endpoint.

- New entrypoint `src/http.ts` (bin: `mba-mcp-http`) serving the same
  19-tool registry over MCP streamable HTTP, deployed as Fly app
  `marketbasketanalysis-mcp` at
  `https://mcp.marketbasketanalysis.com/mcp`. Stateless
  server-per-request; JSON responses (no SSE); `/healthz` probe.
- Multi-tenant auth: the per-store key arrives per request as
  `Authorization: Bearer mba_live_...` and flows through an
  AsyncLocalStorage request scope (`runWithRequestScope` /
  `activeContext()` in `lib/api.ts`), so concurrent requests with
  different keys cannot bleed. The stdio path is unchanged (startup
  singleton).
- Unauthenticated requests can initialize and list tools (directory
  crawlers see the full toolset); every unauthenticated tools/call
  returns the standard missing-key reply, now worded per transport.
- `X-MBA-Base` override is allowlisted to MBA-operated planes so the
  public endpoint cannot be used as a key-forwarding proxy; self-hosted
  WooCommerce/Magento stores keep using the npm package over stdio.
  `X-MBA-Platform` header mirrors MBA_PLATFORM for path mapping.
- `server.json` gains the `remotes` entry for the hosted endpoint.
- package.json author updated to 48x.ai LLC <brian@48x.ai>.

## 0.6.0 (2026-08-05)

First public release.

- Published to npm under the `marketbasketanalysis` org:
  `npx -y @marketbasketanalysis/mcp` starts the server with 19
  agent-callable tools.
- Listed on the official MCP Registry as
  `io.github.48x-ai/marketbasketanalysis-mcp` (status: active).
- Per-platform path resolution (`resolvePlatformPath` in `lib/api.ts`):
  tool files write canonical hosted-plane paths and the server rewrites
  them for self-hosted backends, so 10 of the 19 tools work against
  WooCommerce (`wp-json/marketbasketanalysis/v1`) and Magento
  (`V1/marketbasketanalysis`, rationale under `V1/mba`) in addition to
  the hosted plane (Shopify, BigCommerce, OroCommerce).
- The 9 merchant-ops tools (opportunities, triage, weekly plan, drift
  and forecast alerts, both explain tools, hosted HUI mining) exist only
  on the hosted plane; on self-hosted platforms they now return a clear
  "not available on this platform" error before any network call
  instead of an opaque upstream 404.
- `predict_reorder` registers on Shopify, BigCommerce, WooCommerce, and
  Magento (hidden on OroCommerce, which has no reorder route), with the
  "accounts" vs "customers" resource-segment difference mapped per
  platform.
- `server.json` migrated to the current MCP Registry schema
  (2025-09-29, camelCase), with environment variable metadata for
  `MBA_API_KEY`, `MBA_API_BASE`, and `MBA_PLATFORM`.
- Packaging fix: bin entries normalized from `./dist/index.js` to
  `dist/index.js`; npm 11 silently removed the `./`-prefixed entries at
  publish time, which would have shipped a package `npx` could not run.
</content>
