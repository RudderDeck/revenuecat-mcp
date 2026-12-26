# RevenueCat MCP Server

Zero-dependency **Model Context Protocol (MCP)** server and Antigravity plugin for the **RevenueCat v2 REST API**. Track MRR, 28-day revenue, active subscriptions, trials, time-series charts, apps, offerings, packages, and customer records directly from Claude, Cursor, Claude Code, or Antigravity.

**Documentation:** [rudderdeck.com/mcp/revenuecat](https://rudderdeck.com/mcp/revenuecat?ref=github-revenuecat)

## Features

- **Zero runtime dependencies** — pure Node.js >= 18 ESM (`fetch`, `node:readline`, `node:child_process`, `node:test`).
- **Multi-account macOS Keychain support** — switch between multiple RevenueCat accounts with `account: "framenote"` without putting secret keys in config files.
- **Read-only by default** — all 8 tools perform safe read queries against `https://api.revenuecat.com/v2`.
- **Automatic secret redaction** — API keys (`sk_...`) are stripped from every error message.

## Prerequisites

- **Node.js >= 18.0.0**
- A **RevenueCat v2 Secret API Key** (read permissions for project configuration, charts, and customer info) from **Project Settings → API keys**.

## Quick Install

### Antigravity

```bash
git clone https://github.com/RudderDeck/revenuecat-mcp.git
agy plugin install ./revenuecat-mcp
```

### Claude Desktop

Add to `~/Library/Application Support/Claude/claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "revenuecat": {
      "command": "node",
      "args": ["/path/to/revenuecat-mcp/server/index.mjs"],
      "env": {
        "REVENUECAT_SECRET_KEY": "sk_your_v2_secret_key"
      }
    }
  }
}
```

### Cursor

Add to `~/.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "revenuecat": {
      "command": "node",
      "args": ["/path/to/revenuecat-mcp/server/index.mjs"],
      "env": {
        "REVENUECAT_SECRET_KEY": "sk_your_v2_secret_key"
      }
    }
  }
}
```

### Claude Code

```bash
claude mcp add revenuecat -e REVENUECAT_SECRET_KEY=sk_your_v2_secret_key -- node /path/to/revenuecat-mcp/server/index.mjs
```

## Multi-Account macOS Keychain Setup

Store multiple RevenueCat keys locally in macOS Keychain under service `rudderdeck.revenuecat`:

```bash
security add-generic-password -U -s rudderdeck.revenuecat -a default -w
security add-generic-password -U -s rudderdeck.revenuecat -a framenote -w
```

Pass `account: "framenote"` to any tool call to switch accounts. Alternatively, set `REVENUECAT_SECRET_KEY_<ACCOUNT>` in your environment (e.g. `REVENUECAT_SECRET_KEY_FRAMENOTE`).

## Tools (8)

| Tool | Description | Access |
| --- | --- | --- |
| `list_accounts` | List configured RevenueCat profiles and credential sources (never exposes keys) | Read |
| `list_projects` | List RevenueCat projects accessible to the active API key | Read |
| `get_overview_metrics` | Fetch MRR, 28d revenue, active subscriptions, trials, and customer counts | Read |
| `get_chart_metrics` | Fetch time-series chart metrics (`mrr`, `revenue`, `actives`, `trials`, `churn`) | Read |
| `list_apps` | List iOS, Android, macOS, and Stripe apps inside a project | Read |
| `list_offerings` | Inspect paywall offerings and lookup keys | Read |
| `list_packages` | List packages in an offering to audit Annual vs Lifetime ordering | Read |
| `get_customer` | Look up a customer record, entitlements, and subscriptions | Read |

## Environment Variables

| Variable | Description |
| --- | --- |
| `REVENUECAT_SECRET_KEY` | Primary RevenueCat v2 secret key (`default` profile). |
| `REVENUECAT_SECRET_KEY_<ACCOUNT>` | Optional named profile key (e.g. `REVENUECAT_SECRET_KEY_FRAMENOTE`). |
| `REVENUECAT_DEFAULT_ACCOUNT` | Default account name when `account` is omitted (default: `default`). |
| `REVENUECAT_API_BASE_URL` | Optional API base URL override (default: `https://api.revenuecat.com/v2`). |

## Local Development & Testing

```bash
npm test
```

## License

[MIT](./LICENSE)

<p><sub>Independent open-source project by <a href="https://rudderdeck.com/mcp/revenuecat?ref=github-revenuecat">RudderDeck</a>. Not affiliated with, endorsed by, or sponsored by RevenueCat, Inc. RevenueCat is a trademark of RevenueCat, Inc.</sub></p>
