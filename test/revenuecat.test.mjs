import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { RevenueCatClient, redactSecret } from "../server/client.mjs";
import { createMcpServer } from "../server/mcp.mjs";
import { callTool, getToolList } from "../server/tools.mjs";

describe("revenuecat-mcp", () => {
  it("exposes 8 read-only MCP tools and handles initialize handshake", async () => {
    const tools = getToolList();
    assert.equal(tools.length, 8);
    const server = createMcpServer({
      name: "revenuecat-mcp",
      version: "1.0.0",
      tools,
      onCallTool: () => Promise.resolve({}),
    });

    const init = await server.handleMessage(
      JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-03-26" },
      })
    );
    assert.equal(init.result.serverInfo.name, "revenuecat-mcp");
    assert.equal(init.result.protocolVersion, "2025-03-26");

    const list = await server.handleMessage(
      JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })
    );
    assert.equal(list.result.tools.length, 8);
  });

  it("resolves multi-account profiles from Keychain and env without exposing secrets", async () => {
    const fakeDefault = "sk_default_secret_value_12345";
    const fakeOther = "sk_framenote_secret_value_67890";
    const seenAuth = [];
    const seenUrls = [];

    const client = new RevenueCatClient({
      env: { REVENUECAT_SECRET_KEY: fakeDefault },
      configPath: "/nonexistent/revenuecat-config.json",
      keychainLookup: (svc, acct) =>
        svc === "rudderdeck.revenuecat" && acct === "framenote" ? fakeOther : "",
      listKeychainAccounts: () => ["framenote"],
      fetchImpl: async (url, init) => {
        seenUrls.push(url);
        seenAuth.push(init.headers.Authorization);
        return new Response(JSON.stringify({ items: [{ id: "proj1" }] }), { status: 200 });
      },
    });

    const accounts = await callTool("list_accounts", {}, client);
    const serialized = JSON.stringify(accounts);
    assert.ok(serialized.includes("default"));
    assert.ok(serialized.includes("framenote"));
    assert.ok(!serialized.includes(fakeDefault));
    assert.ok(!serialized.includes(fakeOther));

    await callTool("list_projects", { limit: 10 }, client);
    await callTool(
      "get_overview_metrics",
      { project_id: "proj1", currency: "USD", account: "framenote" },
      client
    );
    await callTool(
      "get_chart_metrics",
      {
        project_id: "proj1",
        chart_name: "mrr",
        start_date: "2026-09-01",
        end_date: "2026-12-01",
        resolution: "month",
      },
      client
    );
    await callTool(
      "list_packages",
      { project_id: "proj1", offering_id: "ofrng123" },
      client
    );

    assert.equal(seenAuth[0], `Bearer ${fakeDefault}`);
    assert.equal(seenAuth[1], `Bearer ${fakeOther}`);
    assert.ok(seenUrls[0].endsWith("/projects?limit=10"));
    assert.ok(seenUrls[1].includes("/projects/proj1/metrics/overview?currency=USD"));
    assert.ok(seenUrls[2].includes("/projects/proj1/charts/mrr?"));
    assert.ok(seenUrls[3].endsWith("/projects/proj1/offerings/ofrng123/packages"));
  });

  it("redacts secrets in HTTP error responses", async () => {
    const secret = "sk_super_secret_token_999999";
    const client = new RevenueCatClient({
      env: { REVENUECAT_SECRET_KEY: secret },
      configPath: "/nonexistent/revenuecat-config.json",
      keychainLookup: () => "",
      listKeychainAccounts: () => [],
      fetchImpl: async () =>
        new Response(JSON.stringify({ message: `Invalid key ${secret}` }), { status: 401 }),
    });

    await assert.rejects(
      () => callTool("list_projects", {}, client),
      (err) => {
        assert.ok(err.message.includes("HTTP 401"));
        assert.ok(!err.message.includes(secret));
        assert.ok(err.message.includes("[REDACTED]"));
        return true;
      }
    );

    assert.equal(redactSecret("bad sk_abcdefghijkl", ""), "bad [REDACTED]");
  });
});
