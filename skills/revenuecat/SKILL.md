---
name: revenuecat
description: Workflows for querying RevenueCat v2 subscription metrics, MRR, active trials, chart trends, offerings, packages, and customers using the revenuecat MCP server.
---

# RevenueCat MCP Workflows

1. Call `list_accounts` to verify configured accounts and Keychain profiles.
2. Call `list_projects` to retrieve exact `project_id` values.
3. Call `get_overview_metrics` for live MRR, 28-day revenue, active subscriptions, trials, and customer counts.
4. Call `get_chart_metrics` (e.g. `chart_name: "mrr"`, `"revenue"`, `"trials"`, `"churn"`) to diagnose growth or drop-off trends.
5. Call `list_offerings` and `list_packages` to audit paywall structure and confirm recurring plans lead over one-time lifetime options.
