# Experimental HTTP Relay Handler

A small TypeScript request-relay handler designed for Deno-compatible runtimes. It accepts authenticated JSON requests, forwards an HTTP(S) request, and returns the upstream status, headers, and response body.

This is an experimental component, not a production-ready general-purpose proxy or a security-audited service.

## Runtime requirements

- A Deno-compatible runtime with Web-standard `Request`, `Response`, and `fetch`.
- A runtime secret named `EXIT_NODE_PSK`.
- Environment-variable access enabled for that secret only.

## Configure the secret

Set `EXIT_NODE_PSK` in the hosting provider's secret/environment settings. Do not place a real value in this repository, source code, deployment manifest, issue, or client-visible README.

For a local Deno run, provide the secret through the environment and grant access only to this variable:

```bash
deno run --allow-net --allow-env=EXIT_NODE_PSK exit_node.ts
```

The handler intentionally returns HTTP 503 when the secret is missing or inaccessible. It does not fall back to a built-in default.

## Request contract

The handler accepts POST requests with a JSON object containing:

| Field | Purpose |
|---|---|
| `k` | Shared access credential |
| `u` | HTTP or HTTPS destination URL |
| `m` | HTTP method (defaults to GET) |
| `h` | Optional request headers |
| `b` | Optional base64-encoded request body |

The response contains the upstream status, filtered response headers, and a base64-encoded response body.

## Security considerations

- **Rotate any credential that has ever been committed.** Removing it from the latest source does not remove it from Git history.
- Use a unique, high-entropy secret and keep it in the host's secret manager.
- Authentication alone does not make a relay safe for public exposure. Add destination host allow-lists, request-size limits, rate limits, outbound network restrictions, and monitoring before any production deployment.
- Do not expose the shared credential in public client builds or public configuration files.
- Use HTTPS and review the destination policy carefully. The sample accepts HTTP and HTTPS URLs and should not be deployed as an unrestricted public service.
- Do not use this sample to access systems or data without authorization.

## Project status

Personal engineering experiment. Automated tests, deployment checks, host-specific adapters, abuse controls, and an independent security review are not included in this repository yet.
