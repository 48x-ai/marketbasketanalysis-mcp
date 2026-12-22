/**
 * Tool registry. Adding a new tool: implement it in its own file
 * under src/tools/, then add it to `coreModules` (default registry)
 * or `extendedModules` (behind MBA_TOOLSET=full) below.
 *
 * The default tool count is stated in one place only: the "Tools"
 * section of README.md. Do not repeat the number anywhere else in
 * this package; link to that section instead.
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ApiError } from "../lib/api.js";
import * as getRecommendations from "./getRecommendations.js";
import * as getBundleForCart from "./getBundleForCart.js";
import * as scoreCrossSell from "./scoreCrossSell.js";
import * as analyzeBasket from "./analyzeBasket.js";
import * as predictReorder from "./predictReorder.js";
import * as proposeSubscriptionBundle from "./proposeSubscriptionBundle.js";
import * as findSubstitutes from "./findSubstitutes.js";
import * as scoreReturnRisk from "./scoreReturnRisk.js";
import * as getRationale from "./getRationale.js";
import * as getWeeklyPlan from "./getWeeklyPlan.js";
import * as executeWeeklyPlanAction from "./executeWeeklyPlanAction.js";
import * as forecastBundle from "./forecastBundle.js";
import * as getOpportunities from "./getOpportunities.js";
import * as explainOpportunity from "./explainOpportunity.js";
import * as triageOpportunity from "./triageOpportunity.js";
import * as mineHuiItemsets from "./mineHuiItemsets.js";
import * as getDriftAlerts from "./getDriftAlerts.js";
import * as explainDrift from "./explainDrift.js";
import * as getForecastAlerts from "./getForecastAlerts.js";

export interface ToolModule {
  definition: {
    name: string;
    description: string;
    inputSchema: object;
    /**
     * MCP tool annotations (spec 2025-03-26 and later). Every tool
     * states them. Every tool in the DEFAULT registry is read-only:
     * readOnlyHint true, destructiveHint false. index.test.ts enforces
     * that, so a tool that writes cannot enter the default set.
     */
    annotations: {
      title: string;
      readOnlyHint: boolean;
      destructiveHint: boolean;
      idempotentHint: boolean;
      openWorldHint: boolean;
    };
  };
  handler: (args: Record<string, unknown>) => Promise<CallToolResult>;
}

/**
 * Platforms recognized by MBA_PLATFORM. Empty / unset is treated as
 * the legacy default ("any") so existing installs don't lose tools
 * on upgrade.
 *
 * predict_reorder is gated at registration time to the backends that
 * actually implement reorder predictions. All four below ship the
 * endpoint; they disagree on its URL, which is why the path is resolved
 * per platform in lib/accounts.ts (reorderPredictionsPath) rather than
 * hardcoded. OroCommerce does not implement it at all, so the tool
 * stays hidden there instead of surfacing an opaque 404 an agent can't
 * recover from.
 */
const platform = (process.env.MBA_PLATFORM ?? "").trim().toLowerCase();
const REORDER_PLATFORMS = new Set(["shopify", "bigcommerce", "woocommerce", "magento"]);

/**
 * The DEFAULT registry: READ-ONLY tools backed by the core product
 * loop (recommendations, bundles for a cart, opportunities). This is
 * what a host lists unless the operator opts into the full set.
 *
 * Rule (0.8.0): a tool belongs here only if it is a GET against the
 * store's data plane that changes nothing and starts no hosted job.
 * Anything that writes store data, or spends hosted compute, goes in
 * `extendedModules`.
 *
 * The list order is the order tools appear in the agent's
 * tool-discovery list.
 */
const coreModules: ToolModule[] = [
  // Discovery agent role
  getRecommendations,
  // Bundle agent role
  getBundleForCart,
  // Insight agent role
  scoreCrossSell,
  analyzeBasket,
  // Merchant operations (ranked opportunities and the evidence)
  getOpportunities,
  explainOpportunity,
];

/**
 * Tools outside the default registry. They are NOT deleted: they come
 * back with MBA_TOOLSET=full. Two reasons a tool lives here:
 *
 *   1. It is not read-only. triage_opportunity changes store data (it
 *      can archive a rule) and its only guard is a confirm flag the
 *      model sets itself. mine_hui_itemsets changes no store data, but
 *      each call uploads an order payload that the hosted plane stores
 *      for 24 hours, spends hosted mining compute against a per-store
 *      hourly limit, and can enqueue an async job.
 *   2. Its product module is switched off by the 2026-11 focus plan
 *      (docs/FOCUS-2026-11.md, Flags table). Each of those entries
 *      names the flag that owns its module.
 */
const extendedModules: ToolModule[] = [
  triageOpportunity, // writes: activate / pause / archive (confirm-gated)
  mineHuiItemsets, // hosted compute + stored payload (Plus)
  getWeeklyPlan, // WEEKLY_PLAN_PAGE_ENABLED (the plan folds into Home)
  executeWeeklyPlanAction, // WEEKLY_PLAN_PAGE_ENABLED
  findSubstitutes, // SUBSTITUTIONS_ENABLED
  getRationale, // RATIONALE_QUEUE_ENABLED / RATIONALE_ANALYTICS_ENABLED
  proposeSubscriptionBundle, // INSIGHTS_EXTRAS_ENABLED (subscription insights)
  scoreReturnRisk, // INSIGHTS_EXTRAS_ENABLED (returns insights)
  predictReorder, // B2B_ENABLED (B2B reorder cadence)
  forecastBundle, // FORECASTS_ENABLED
  getForecastAlerts, // FORECASTS_ENABLED
  getDriftAlerts, // DRIFT_ALERTS_ENABLED
  explainDrift, // DRIFT_ALERTS_ENABLED
];

export type Toolset = "core" | "full";

/**
 * The one option that controls the registry: MBA_TOOLSET.
 *   unset / "core" -> the default registry (core tools only)
 *   "full"         -> core tools plus every extended tool
 * Any other value falls back to "core".
 */
export function resolveToolset(raw: string | undefined): Toolset {
  return (raw ?? "").trim().toLowerCase() === "full" ? "full" : "core";
}

/**
 * Build a registry. Pure (no env reads) so tests can build both sets.
 * `platform` is the normalized MBA_PLATFORM value ("" when unset).
 */
export function buildRegistry(options: {
  toolset: Toolset;
  platform?: string;
}): ToolModule[] {
  const platformName = options.platform ?? "";
  const reorderVisible =
    platformName === "" || REORDER_PLATFORMS.has(platformName);
  const all =
    options.toolset === "full"
      ? [...coreModules, ...extendedModules]
      : coreModules;
  return all.filter(
    (m) => m.definition.name !== "predict_reorder" || reorderVisible,
  );
}

const modules: ToolModule[] = buildRegistry({
  toolset: resolveToolset(process.env.MBA_TOOLSET),
  platform,
});

export const toolDefinitions = modules.map((m) => m.definition);

/**
 * Dispatches an MCP tools/call to the matching handler. Any thrown
 * error is converted into a sanitized `isError: true` reply so a
 * stray bug or upstream surprise can't crash the MCP host's
 * JSON-RPC connection. ApiError messages are surfaced verbatim (they
 * are already sanitized, see lib/api.ts), anything else is mapped to
 * a generic "internal error" so we don't leak arbitrary stack traces
 * or library messages to the agent. Same protective principle we
 * applied in PR #7 for upstream error bodies.
 */
export async function dispatch(
  name: string,
  args: Record<string, unknown>,
): Promise<CallToolResult> {
  const mod = modules.find((m) => m.definition.name === name);
  if (!mod) {
    return {
      content: [{ type: "text" as const, text: `Unknown tool: ${name}` }],
      isError: true,
    };
  }
  try {
    return await mod.handler(args);
  } catch (e) {
    const sanitized =
      e instanceof ApiError ? e.message : "An internal error occurred.";
    // Surface to ops via stderr, never to the agent.
    console.error(`[mba-mcp] dispatch error tool=${name}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
    return {
      content: [{ type: "text" as const, text: `Error: ${sanitized}` }],
      isError: true,
    };
  }
}
