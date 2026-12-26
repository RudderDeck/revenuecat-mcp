import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const DEFAULT_BASE_URL = "https://api.revenuecat.com/v2";
const KEYCHAIN_SERVICE = "rudderdeck.revenuecat";

function normalizeEnvValue(raw) {
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || /^\$\{[A-Z0-9_]+\}$/.test(trimmed)) return "";
  return trimmed;
}

function accountToEnvSuffix(account) {
  return account.toUpperCase().replace(/[^A-Z0-9]+/g, "_").replace(/^_|_$/g, "");
}

export function redactSecret(message, secret) {
  let text = String(message ?? "");
  if (secret && secret.length >= 6) {
    text = text.split(secret).join("[REDACTED]");
  }
  text = text.replace(/\bsk_[A-Za-z0-9_-]{8,}\b/g, "[REDACTED]");
  return text;
}

function defaultKeychainLookup(service, account) {
  if (process.platform !== "darwin") return "";
  try {
    return execFileSync(
      "security",
      ["find-generic-password", "-s", service, "-a", account, "-w"],
      { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }
    ).trim();
  } catch {
    return "";
  }
}

function defaultListKeychainAccounts(service) {
  if (process.platform !== "darwin") return [];
  try {
    const out = execFileSync("security", ["dump-keychain"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    });
    const accounts = new Set();
    const blocks = out.split("keychain:");
    for (const block of blocks) {
      if (!block.includes(`"svce"<blob>="${service}"`)) continue;
      const match = block.match(/"acct"<blob>="([^"]+)"/);
      if (match && match[1]) accounts.add(match[1]);
    }
    return [...accounts].sort();
  } catch {
    return [];
  }
}

function readConfigFile(configPath) {
  try {
    if (!fs.existsSync(configPath)) return "";
    const data = JSON.parse(fs.readFileSync(configPath, "utf8"));
    return typeof data?.secret_key === "string" ? data.secret_key.trim() : "";
  } catch {
    return "";
  }
}

export class RevenueCatClient {
  constructor(options = {}) {
    this.env = options.env ?? process.env;
    this.baseUrl = (normalizeEnvValue(options.baseUrl ?? this.env.REVENUECAT_API_BASE_URL) || DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.defaultAccount = normalizeEnvValue(options.defaultAccount ?? this.env.REVENUECAT_DEFAULT_ACCOUNT) || "default";
    this.secretKeyOverride = normalizeEnvValue(options.secretKey);
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.keychainService = options.keychainService ?? KEYCHAIN_SERVICE;
    this.keychainLookup = options.keychainLookup ?? defaultKeychainLookup;
    this.listKeychainAccounts = options.listKeychainAccounts ?? defaultListKeychainAccounts;
    this.configPath = options.configPath ?? path.join(os.homedir(), ".revenuecat", "config.json");
  }

  resolveSecret(account) {
    const target = (account || this.defaultAccount).trim();
    const suffix = accountToEnvSuffix(target);

    if (suffix && suffix !== "DEFAULT") {
      const scoped = normalizeEnvValue(this.env[`REVENUECAT_SECRET_KEY_${suffix}`]);
      if (scoped) return { key: scoped, source: `env:REVENUECAT_SECRET_KEY_${suffix}`, account: target };
    }

    const kcScoped = normalizeEnvValue(this.keychainLookup(this.keychainService, target));
    if (kcScoped) return { key: kcScoped, source: `keychain:${this.keychainService}:${target}`, account: target };

    if (target === this.defaultAccount || target === "default") {
      if (this.secretKeyOverride) {
        return { key: this.secretKeyOverride, source: "env:REVENUECAT_SECRET_KEY", account: target };
      }
      const envDefault = normalizeEnvValue(this.env.REVENUECAT_SECRET_KEY);
      if (envDefault) {
        return { key: envDefault, source: "env:REVENUECAT_SECRET_KEY", account: target };
      }
      const fileKey = readConfigFile(this.configPath);
      if (fileKey) {
        return { key: fileKey, source: `file:${this.configPath}`, account: target };
      }
    }

    throw new Error(
      `No RevenueCat secret key found for account "${target}". ` +
        `Set REVENUECAT_SECRET_KEY (or REVENUECAT_SECRET_KEY_${suffix}), or add it to macOS Keychain via: ` +
        `security add-generic-password -U -s ${this.keychainService} -a ${target} -w`
    );
  }

  listAccounts() {
    const found = new Map();

    for (const [k, v] of Object.entries(this.env)) {
      if (k === "REVENUECAT_SECRET_KEY" && normalizeEnvValue(v)) {
        found.set("default", { account: "default", source: "env:REVENUECAT_SECRET_KEY" });
      } else if (k.startsWith("REVENUECAT_SECRET_KEY_") && normalizeEnvValue(v)) {
        const name = k.slice("REVENUECAT_SECRET_KEY_".length).toLowerCase();
        found.set(name, { account: name, source: `env:${k}` });
      }
    }

    for (const acct of this.listKeychainAccounts(this.keychainService)) {
      found.set(acct, { account: acct, source: `keychain:${this.keychainService}:${acct}` });
    }

    if (!found.has("default") && readConfigFile(this.configPath)) {
      found.set("default", { account: "default", source: `file:${this.configPath}` });
    }

    return {
      keychainService: this.keychainService,
      defaultAccount: this.defaultAccount,
      accounts: [...found.values()],
    };
  }

  async request(apiPath, { query, account } = {}) {
    const { key, account: resolvedAccount } = this.resolveSecret(account);
    const url = new URL(`${this.baseUrl}${apiPath.startsWith("/") ? apiPath : `/${apiPath}`}`);
    if (query && typeof query === "object") {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== "") {
          url.searchParams.set(k, String(v));
        }
      }
    }

    let response;
    try {
      response = await this.fetchImpl(url.toString(), {
        method: "GET",
        headers: {
          Authorization: `Bearer ${key}`,
          Accept: "application/json",
        },
      });
    } catch (err) {
      throw new Error(
        `RevenueCat request failed for account "${resolvedAccount}": ${redactSecret(
          err instanceof Error ? err.message : String(err),
          key
        )}`
      );
    }

    const rawText = await response.text();
    let parsed;
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      parsed = rawText;
    }

    if (!response.ok) {
      const apiMsg =
        parsed && typeof parsed === "object" && typeof parsed.message === "string"
          ? parsed.message
          : typeof parsed === "string" && parsed.trim()
            ? parsed.trim().slice(0, 300)
            : response.statusText;
      throw new Error(
        `RevenueCat API HTTP ${response.status} (account "${resolvedAccount}"): ${redactSecret(apiMsg, key)}`
      );
    }

    return parsed;
  }
}
