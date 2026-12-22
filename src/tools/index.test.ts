/**
 * Registry tests: what the DEFAULT registry holds, what MBA_TOOLSET=full
 * adds, and the "one count, one place" rule.
 *
 * The expected default count is deliberately NOT written in this file.
 * It is read from the README "Tool catalog" sentence, the single place
 * the package states it, and compared with the registry.
 */

import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildRegistry, resolveToolset, toolDefinitions } from "./index.js";

const PKG_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../..",
);

const names = (toolset: "core" | "full", platform = "") =>
  buildRegistry({ toolset, platform }).map((m) => m.definition.name);

const DEFAULT_TOOLS = [
  "get_recommendations",
  "get_bundle_for_cart",
  "score_cross_sell",
  "analyze_basket",
  "get_opportunities",
  "explain_opportunity",
];

// Tools that write or spend hosted compute, then tools tied to a
// module the 2026-11 focus plan switches off.
const EXTENDED_TOOLS = [
  "triage_opportunity", // writes store data
  "mine_hui_itemsets", // hosted mining job
  "get_weekly_plan", // weekly plan page
  "execute_weekly_plan_action", // weekly plan page
  "find_substitutes", // substitutions
  "get_rationale", // rationale
  "propose_subscription_bundle", // insights extras
  "score_return_risk", // insights extras
  "predict_reorder", // B2B
  "forecast_bundle", // forecasts
  "get_forecast_alerts", // forecasts
  "get_drift_alerts", // drift
  "explain_drift", // drift
];

describe("default registry", () => {
  it("holds exactly the core tools, in discovery order", () => {
    expect(names("core")).toEqual(DEFAULT_TOOLS);
  });

  it("is read-only: every tool says readOnlyHint true and none is destructive", () => {
    for (const mod of buildRegistry({ toolset: "core" })) {
      const { name, annotations } = mod.definition;
      expect(annotations.readOnlyHint, `${name} readOnlyHint`).toBe(true);
      expect(annotations.destructiveHint, `${name} destructiveHint`).toBe(false);
      expect(annotations.title, `${name} title`).not.toBe("");
    }
  });

  it("keeps the tools that write or start hosted jobs out", () => {
    const core = names("core");
    expect(core).not.toContain("triage_opportunity");
    expect(core).not.toContain("execute_weekly_plan_action");
    expect(core).not.toContain("mine_hui_itemsets");
  });

  it("holds no extended tool", () => {
    const core = names("core");
    for (const tool of EXTENDED_TOOLS) {
      expect(core, `${tool} must not be in the default registry`).not.toContain(tool);
    }
  });

  it("is what the server registers when MBA_TOOLSET is unset", () => {
    // The vitest env does not set MBA_TOOLSET, so the module-level
    // registry is the default one.
    expect(process.env.MBA_TOOLSET).toBeUndefined();
    expect(toolDefinitions.map((d) => d.name)).toEqual(DEFAULT_TOOLS);
  });
});

describe("MBA_TOOLSET=full", () => {
  it("adds the extended tools after the default ones; nothing is deleted", () => {
    expect(names("full")).toEqual([...DEFAULT_TOOLS, ...EXTENDED_TOOLS]);
  });

  it("still hides predict_reorder on a platform without the route", () => {
    expect(names("full", "orocommerce")).not.toContain("predict_reorder");
    expect(names("full", "shopify")).toContain("predict_reorder");
  });

  it("marks the tools that write as not read-only", () => {
    const byName = new Map(
      buildRegistry({ toolset: "full" }).map((m) => [
        m.definition.name,
        m.definition.annotations,
      ]),
    );
    expect(byName.get("triage_opportunity")).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
    expect(byName.get("execute_weekly_plan_action")).toMatchObject({
      readOnlyHint: false,
      destructiveHint: true,
    });
    expect(byName.get("mine_hui_itemsets")).toMatchObject({ readOnlyHint: false });
  });

  it("every tool has a unique name", () => {
    const all = names("full");
    expect(new Set(all).size).toBe(all.length);
  });

  it("resolves the option: only 'full' opts in", () => {
    expect(resolveToolset(undefined)).toBe("core");
    expect(resolveToolset("")).toBe("core");
    expect(resolveToolset("core")).toBe("core");
    expect(resolveToolset("everything")).toBe("core");
    expect(resolveToolset("full")).toBe("full");
    expect(resolveToolset(" FULL ")).toBe("full");
  });
});

describe("one tool count, stated in one place", () => {
  const COUNT_RE = /\b(\d+)[- ]tools?\b/g;

  it("the README Tool catalog states the default count and it matches the registry", () => {
    const readme = readFileSync(path.join(PKG_ROOT, "README.md"), "utf8");
    const stated = [...readme.matchAll(COUNT_RE)];
    expect(stated, "README must state the count exactly once").toHaveLength(1);
    expect(readme).toContain(
      `**The default registry has ${stated[0]![1]} tools.**`,
    );
    expect(Number(stated[0]![1])).toBe(names("core").length);
  });

  it("no other file in the package states a tool count", () => {
    const SKIP_DIRS = new Set(["node_modules", "dist", "coverage", ".git"]);
    // CHANGELOG entries are release history and keep the counts that
    // were true when they shipped.
    const SKIP_FILES = new Set(["README.md", "CHANGELOG.md", "package-lock.json"]);
    const offenders: string[] = [];
    const walk = (dir: string): void => {
      for (const entry of readdirSync(dir)) {
        const full = path.join(dir, entry);
        // statSync follows the node_modules symlink a worktree may use.
        if (SKIP_DIRS.has(entry)) continue;
        if (statSync(full).isDirectory()) {
          walk(full);
          continue;
        }
        if (dir === PKG_ROOT && SKIP_FILES.has(entry)) continue;
        if (!/\.(md|ts|json|ya?ml|toml)$/.test(entry)) continue;
        const text = readFileSync(full, "utf8");
        for (const m of text.matchAll(COUNT_RE)) {
          offenders.push(`${path.relative(PKG_ROOT, full)}: "${m[0]}"`);
        }
      }
    };
    walk(PKG_ROOT);
    expect(offenders).toEqual([]);
  });
});
