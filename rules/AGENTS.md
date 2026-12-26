# RevenueCat MCP Plugin Guidelines

- Call `list_accounts` first when multiple RevenueCat profiles exist, then pass `account` explicitly to follow-up calls.
- Call `list_projects` first when the exact `project_id` is unknown.
- All tools in this server are read-only against the RevenueCat v2 REST API.
- Never print, log, or echo `REVENUECAT_SECRET_KEY` or any `sk_` API key value.
