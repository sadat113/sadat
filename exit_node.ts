// Experimental HTTP relay handler for Deno-compatible runtimes.
// Configure EXIT_NODE_PSK as a runtime environment secret. Never hard-code it.

const STRIP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "proxy-connection",
  "proxy-authorization",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-forwarded-port",
  "x-real-ip",
  "forwarded",
  "via",
]);

type DenoEnvRuntime = {
  env?: {
    get?: (name: string) => string | undefined;
  };
};

function getConfiguredPsk(): string | undefined {
  const runtime = globalThis as typeof globalThis & { Deno?: DenoEnvRuntime };
  try {
    const value = runtime.Deno?.env?.get?.("EXIT_NODE_PSK")?.trim();
    return value || undefined;
  } catch {
    // Missing env permission or unavailable environment: fail closed.
    return undefined;
  }
}

function decodeBase64ToBytes(input: string): Uint8Array {
  const bin = atob(input);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function encodeBytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function sanitizeHeaders(h: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (!h || typeof h !== "object") return out;
  for (const [k, v] of Object.entries(h as Record<string, unknown>)) {
    if (!k || STRIP_HEADERS.has(k.toLowerCase())) continue;
    out[k] = String(v ?? "");
  }
  return out;
}

export default async function (req: Request): Promise<Response> {
  const psk = getConfiguredPsk();
  if (!psk) {
    return Response.json(
      { e: "exit_node_misconfigured", message: "EXIT_NODE_PSK is not configured." },
      { status: 503 },
    );
  }

  try {
    if (req.method !== "POST") {
      return Response.json({ e: "method_not_allowed" }, { status: 405 });
    }

    const body = await req.json();
    if (!body || typeof body !== "object") {
      return Response.json({ e: "bad_json" }, { status: 400 });
    }

    const k = String((body as any).k ?? "");
    const u = String((body as any).u ?? "");
    const m = String((body as any).m ?? "GET").toUpperCase();
    const h = sanitizeHeaders((body as any).h);
    const b64 = (body as any).b;

    if (k !== psk) {
      return Response.json({ e: "unauthorized" }, { status: 401 });
    }
    if (!/^https?:\\/\\//i.test(u)) {
      return Response.json({ e: "bad_url" }, { status: 400 });
    }

    // Refuse a request that loops back to this same endpoint.
    try {
      const requestUrl = new URL(req.url);
      const destinationUrl = new URL(u);
      if (
        requestUrl.host === destinationUrl.host &&
        requestUrl.protocol === destinationUrl.protocol
      ) {
        return Response.json({ e: "exit_node_loop_refused" }, { status: 400 });
      }
    } catch {
      return Response.json({ e: "bad_url" }, { status: 400 });
    }

    let payload: Uint8Array | undefined;
    if (typeof b64 === "string" && b64.length > 0) {
      payload = decodeBase64ToBytes(b64);
    }

    const response = await fetch(u, {
      method: m,
      headers: h,
      body: payload,
      redirect: "manual",
    });

    const data = new Uint8Array(await response.arrayBuffer());
    const responseHeaders: Record<string, string> = {};
    response.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower === "content-encoding" || lower === "content-length") return;
      responseHeaders[key] = value;
    });

    return Response.json({
      s: response.status,
      h: responseHeaders,
      b: encodeBytesToBase64(data),
    });
  } catch {
    // Do not echo untrusted upstream or runtime error details to callers.
    return Response.json({ e: "upstream_request_failed" }, { status: 502 });
  }
}
