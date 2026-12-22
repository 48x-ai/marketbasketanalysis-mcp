# Installing the MarketBasketAnalysis MCP server

This file is written for an AI coding agent (Cline, Claude Code, Cursor)
setting the server up on a user's machine. Everything here is
copy-pasteable. There is no build step and nothing to clone.

## What this server is

`@marketbasketanalysis/mcp` is a thin client for the MarketBasketAnalysis
data plane. Its default tools are read-only and cover product
recommendations, bundle building, cross-sell scoring and ranked
opportunities over an ecommerce store's real order history. The README
[Tool catalog](README.md#tool-catalog) lists them and states the count
(shown as `<N>` below). It works
against Shopify, BigCommerce, WooCommerce, Magento and OroCommerce
backends.

## Install (stdio, the normal path)

Do NOT clone this repository. The server ships on npm and runs through
`npx`, so no local checkout, install or build is needed:

```
npx -y @marketbasketanalysis/mcp
```

A correct run prints one line to stderr and then waits on stdio:

```
[mba-mcp] started; no API key configured; <N> tools registered
```

Seeing that line means the install worked. The process does not exit on
its own; that is normal for a stdio MCP server.

## Client configuration

Add this to the MCP settings file of the host you are configuring
(`cline_mcp_settings.json` for Cline, `claude_desktop_config.json` for
Claude Desktop, `~/.cursor/mcp.json` for Cursor):

```json
{
  "mcpServers": {
    "marketbasketanalysis": {
      "command": "npx",
      "args": ["-y", "@marketbasketanalysis/mcp"],
      "env": {
        "MBA_API_KEY": "mba_live_YOUR_KEY_HERE"
      }
    }
  }
}
```

Then restart the host so it picks up the new server.

## The API key

`MBA_API_KEY` is optional for setup and required for real data.

- Without a key the server starts normally and registers the default tools, so
  a host can connect and list them. Every tool call returns a
  "no API key configured" reply instead of store data.
- With a key the startup line names the resolved backend instead:
  `[mba-mcp] started; apiBase=https://app.marketbasketanalysis.com; <N> tools registered`

The user mints a key themselves in their store's MarketBasketAnalysis
admin, on the API keys page. Keys start with `mba_live_`. API access is
part of the Plus plan. The Free plan has no API access: a Free store's
key authenticates and every data call answers HTTP 402 `tier_required`
until the store upgrades to Plus. Do not invent, guess or generate a
key: if the user does not have one, finish the install without it and
tell them where to get one.

## Verifying the install

1. Run `npx -y @marketbasketanalysis/mcp` and confirm the startup line
   above appears.
2. Restart the MCP host and confirm `marketbasketanalysis` is connected
   and lists the default tools in the README Tool catalog.
3. If the user supplied a key, ask the agent to run a tool, for example:
   "Use marketbasketanalysis to find what customers also buy with
   product 8472918765."

## Hosted alternative (remote MCP hosts)

For hosts that speak streamable HTTP rather than stdio, point them at:

```
https://mcp.marketbasketanalysis.com/mcp
```

Auth is the same key, sent as `Authorization: Bearer mba_live_...`.

## Troubleshooting

- `could not determine executable to run`: the host is pinned to a
  version older than 0.7.1. Use `@marketbasketanalysis/mcp@latest`.
- Node version: requires Node 18 or newer. `node -v` to check.
- No output at all: the startup line goes to stderr, not stdout. Some
  wrappers hide stderr.
- Tools list but return "no API key configured": expected without a key.
  See the API key section above.
- A tool call answers HTTP 402 `tier_required`: the store is on the Free
  plan. API access needs the Plus plan.

## Links

- npm: https://www.npmjs.com/package/@marketbasketanalysis/mcp
- MCP Registry: `io.github.48x-ai/marketbasketanalysis-mcp`
- Docs: https://www.marketbasketanalysis.com/docs/mcp
