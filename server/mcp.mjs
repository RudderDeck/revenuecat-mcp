import readline from "node:readline";

const SUPPORTED_PROTOCOL_VERSIONS = new Set(["2025-03-26", "2024-11-05"]);
const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

function jsonRpcResult(id, result) {
  return { jsonrpc: "2.0", id, result };
}

function jsonRpcError(id, code, message, data) {
  const error = { code, message };
  if (data !== undefined) {
    error.data = data;
  }
  return { jsonrpc: "2.0", id, error };
}

export function createMcpServer({ name, version, tools, onCallTool }) {
  async function handleMessage(rawLine) {
    const trimmed = String(rawLine ?? "").trim();
    if (trimmed === "") {
      return null;
    }

    let message;
    try {
      message = JSON.parse(trimmed);
    } catch {
      return jsonRpcError(null, -32700, "Parse error: invalid JSON.");
    }

    if (message === null || typeof message !== "object" || Array.isArray(message)) {
      return jsonRpcError(null, -32600, "Invalid Request: expected a JSON-RPC object.");
    }

    const hasId = Object.prototype.hasOwnProperty.call(message, "id");
    const id = hasId ? message.id : null;
    const method = message.method;

    if (!hasId) {
      return null;
    }

    if (message.jsonrpc !== "2.0" || typeof method !== "string" || method === "") {
      return jsonRpcError(id, -32600, "Invalid Request.");
    }

    switch (method) {
      case "initialize": {
        const requestedVersion = message.params?.protocolVersion;
        const protocolVersion =
          typeof requestedVersion === "string" &&
          SUPPORTED_PROTOCOL_VERSIONS.has(requestedVersion)
            ? requestedVersion
            : DEFAULT_PROTOCOL_VERSION;

        return jsonRpcResult(id, {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name, version },
        });
      }

      case "ping":
        return jsonRpcResult(id, {});

      case "tools/list":
        return jsonRpcResult(id, { tools });

      case "tools/call": {
        const params = message.params;
        if (!params || typeof params !== "object" || typeof params.name !== "string") {
          return jsonRpcError(
            id,
            -32602,
            'Invalid params: "name" must be a non-empty string.'
          );
        }

        try {
          const result = await onCallTool(params.name, params.arguments ?? {});
          const text =
            typeof result === "string" ? result : JSON.stringify(result, null, 2);
          return jsonRpcResult(id, {
            content: [{ type: "text", text }],
            isError: false,
          });
        } catch (err) {
          if (err && typeof err === "object" && err.code === "UNKNOWN_TOOL") {
            return jsonRpcError(id, -32602, err.message);
          }
          const messageText = err instanceof Error ? err.message : String(err);
          return jsonRpcResult(id, {
            content: [{ type: "text", text: messageText }],
            isError: true,
          });
        }
      }

      default:
        return jsonRpcError(id, -32601, `Method not found: ${method}`);
    }
  }

  function start(inputStream, outputStream) {
    const rl = readline.createInterface({ input: inputStream, crlfDelay: Infinity });
    const writeResponse = (response) => {
      if (response !== null && !outputStream.writableEnded) {
        outputStream.write(`${JSON.stringify(response)}\n`);
      }
    };

    let queue = Promise.resolve();
    rl.on("line", (line) => {
      queue = queue
        .then(async () => {
          const response = await handleMessage(line);
          writeResponse(response);
        })
        .catch((err) => {
          const fallbackMessage = err instanceof Error ? err.message : String(err);
          writeResponse(jsonRpcError(null, -32603, fallbackMessage));
        });
    });

    return {
      close: () => rl.close(),
      flush: () => queue,
    };
  }

  return { handleMessage, start };
}
