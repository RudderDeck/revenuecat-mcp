const ACCOUNT_PROP = {
  type: "string",
  description:
    'Optional named account profile (matches macOS Keychain account under service "rudderdeck.revenuecat" or REVENUECAT_SECRET_KEY_<ACCOUNT>). Defaults to "default".',
};

const PROJECT_ID_PROP = {
  type: "string",
  description: "RevenueCat project ID (e.g. proj1234abcd). Discover via list_projects.",
};

const TOOLS = [
  {
    name: "list_accounts",
    description:
      "List configured RevenueCat account profiles detected from environment variables, macOS Keychain (rudderdeck.revenuecat), or ~/.revenuecat/config.json. Never exposes secret keys.",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false,
    },
  },
  {
    name: "list_projects",
    description: "List RevenueCat projects accessible to the active secret API key.",
    inputSchema: {
      type: "object",
      properties: {
        account: ACCOUNT_PROP,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        starting_after: { type: "string" },
      },
      additionalProperties: false,
    },
  },
  {
    name: "get_overview_metrics",
    description:
      "Fetch RevenueCat v2 overview metrics (MRR, 28d revenue, active subscriptions, active trials, active users, new customers) for a project.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        currency: {
          type: "string",
          description: "Optional ISO 4217 currency code (e.g. USD, EUR, JPY).",
        },
        account: ACCOUNT_PROP,
      },
      required: ["project_id"],
      additionalProperties: false,
    },
  },
  {
    name: "get_chart_metrics",
    description:
      "Fetch time-series chart metrics from RevenueCat v2 (e.g. revenue, mrr, actives, trials, churn, conversion_to_paying) for a project and date range.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        chart_name: {
          type: "string",
          description:
            "Chart identifier such as revenue, mrr, actives, trials, trial_conversion_rate, churn, or customers_new.",
        },
        start_date: {
          type: "string",
          description: "Optional start date in YYYY-MM-DD format.",
        },
        end_date: {
          type: "string",
          description: "Optional end date in YYYY-MM-DD format.",
        },
        resolution: {
          type: "string",
          enum: ["day", "week", "month"],
          description: "Aggregation bucket size.",
        },
        currency: { type: "string" },
        account: ACCOUNT_PROP,
      },
      required: ["project_id", "chart_name"],
      additionalProperties: false,
    },
  },
  {
    name: "list_apps",
    description: "List iOS, Android, macOS, and Stripe apps configured inside a RevenueCat project.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        starting_after: { type: "string" },
        account: ACCOUNT_PROP,
      },
      required: ["project_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_offerings",
    description: "Inspect paywall offerings and lookup keys inside a RevenueCat project.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        limit: { type: "integer", minimum: 1, maximum: 100 },
        starting_after: { type: "string" },
        account: ACCOUNT_PROP,
      },
      required: ["project_id"],
      additionalProperties: false,
    },
  },
  {
    name: "list_packages",
    description: "List packages belonging to a RevenueCat offering (to audit ordering and Annual vs Lifetime anchoring).",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        offering_id: {
          type: "string",
          description: "RevenueCat offering ID (discover via list_offerings).",
        },
        limit: { type: "integer", minimum: 1, maximum: 100 },
        starting_after: { type: "string" },
        account: ACCOUNT_PROP,
      },
      required: ["project_id", "offering_id"],
      additionalProperties: false,
    },
  },
  {
    name: "get_customer",
    description: "Look up a customer record, active entitlements, and subscriptions by customer ID.",
    inputSchema: {
      type: "object",
      properties: {
        project_id: PROJECT_ID_PROP,
        customer_id: {
          type: "string",
          description: "RevenueCat app user / customer ID.",
        },
        account: ACCOUNT_PROP,
      },
      required: ["project_id", "customer_id"],
      additionalProperties: false,
    },
  },
];

function requireString(args, key) {
  const val = args?.[key];
  if (typeof val !== "string" || val.trim() === "") {
    throw new Error(`Missing required string argument "${key}".`);
  }
  return val.trim();
}

export function getToolList() {
  return TOOLS;
}

export async function callTool(name, args = {}, client) {
  const account = typeof args?.account === "string" ? args.account.trim() : undefined;

  switch (name) {
    case "list_accounts":
      return client.listAccounts();

    case "list_projects":
      return client.request("/projects", {
        account,
        query: { limit: args.limit, starting_after: args.starting_after },
      });

    case "get_overview_metrics": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      return client.request(`/projects/${projectId}/metrics/overview`, {
        account,
        query: { currency: args.currency },
      });
    }

    case "get_chart_metrics": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      const chartName = encodeURIComponent(requireString(args, "chart_name"));
      return client.request(`/projects/${projectId}/charts/${chartName}`, {
        account,
        query: {
          start_date: args.start_date,
          end_date: args.end_date,
          resolution: args.resolution,
          currency: args.currency,
        },
      });
    }

    case "list_apps": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      return client.request(`/projects/${projectId}/apps`, {
        account,
        query: { limit: args.limit, starting_after: args.starting_after },
      });
    }

    case "list_offerings": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      return client.request(`/projects/${projectId}/offerings`, {
        account,
        query: { limit: args.limit, starting_after: args.starting_after },
      });
    }

    case "list_packages": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      const offeringId = encodeURIComponent(requireString(args, "offering_id"));
      return client.request(`/projects/${projectId}/offerings/${offeringId}/packages`, {
        account,
        query: { limit: args.limit, starting_after: args.starting_after },
      });
    }

    case "get_customer": {
      const projectId = encodeURIComponent(requireString(args, "project_id"));
      const customerId = encodeURIComponent(requireString(args, "customer_id"));
      return client.request(`/projects/${projectId}/customers/${customerId}`, { account });
    }

    default: {
      const err = new Error(`Unknown tool: ${name}`);
      err.code = "UNKNOWN_TOOL";
      throw err;
    }
  }
}
