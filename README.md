# Forge Ahead

[![Apache 2.0 license](https://img.shields.io/badge/license-Apache%202.0-blue.svg?style=flat-square)](LICENSE)

An experimental library of tools to make working with [Atlassian Forge](https://developer.atlassian.com/cloud/forge/overview/) just a little better.

This library (currently) provides:
- **Type definitions** for Forge events, contexts, and responses across all trigger types (product events, scheduled triggers, lifecycle events, web triggers)
- **Auth helpers** to intelligently select between `.asUser()` and `.asApp()` based on available context
- **Manifest utilities** for validating and parsing Forge manifest files
- **Error handling** with typed error classes, RFC 9457 Problem Details, and a `Result` type (via [neverthrow](https://github.com/supermacro/neverthrow))
- **Logging utilities** with sensitive-data truncation and structured output
- **JWT / Forge Remote utilities** for verifying Forge Invocation Tokens (FIT) from remote backends
- **Agent Connector utilities** for building Rovo Agent-to-Agent (A2A) protocol integrations
- **JSON-RPC 2.0 helpers** for remote procedure call patterns
- **Cloud site utilities** for extracting cloud IDs from Atlassian Resource Identifiers (ARIs)
- **CLI tools** like `actiontypes` for generating TypeScript types from action manifests

The library is designed to reduce boilerplate code and improve type safety when building Forge apps.

## Installation

Install via npm:

```bash
npm install forge-ahead
```

## Quick Start

### Generate Rovo Action Types with `actiontypes`

For Rovo Actions,
the Forge Manifest declares Input parameters and their types.
Meanwhile, your function needs to repeat the same parameters & types.
Use the `actiontypes` script to generate the type(s) from the manifest.

1. Write the Forge manifest section for [Rovo Actions](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/). For example, you could copy/paste from [this manifest example](https://developer.atlassian.com/platform/forge/manifest-reference/modules/rovo-action/#example-using-a-hosted-forge-function-).
2. Run `npx actiontypes`. Find newly generated `src/actionpayload.ts`.
3. Type the `payload` parameter in your implementation with the generated Payload type.

### Select the right auth strategy from event context with `getAuthForEvent`

For exploration & debugging,
it can be helpful to wire up an Action (or any function)
to different events.
Unfortunately, some events constrain which auth mechanisms are available.
The `getAuthForEvent` helper automatically selects the right auth strategy.

The priority order is:
1. **Installation event** (`installerAccountId` present) → `asUser(installerAccountId)`
2. **Upgrade event** (`upgraderAccountId` present) → `asUser(upgraderAccountId)`
3. **User context available** (`context.userAccess.enabled === true`) → `asUser()`
4. **Default** (scheduled triggers, web triggers, etc.) → `asApp()`

```typescript
import { getAuthForEvent } from 'forge-ahead';

const authedApi = getAuthForEvent(event);
// Returns asUser() when context available, asApp() as fallback
// Continue with usual Forge request semantics...
const response = await authedApi
  .requestConfluence(
    route`/wiki/api/v2/pages/${id}?body-format=export_view`,
    {
      headers: {
        Accept: "application/json",
      },
    },
  );
```

### Validate JWT tokens in Forge Remote backends with `validateAuthHeader`

When building a [Forge Remote](https://developer.atlassian.com/platform/forge/remote/essentials/) backend, every incoming request carries a Forge Invocation Token (FIT) that must be verified against Atlassian's public JWKS endpoint.

```typescript
import { validateAuthHeader, createJwksKeyStore } from 'forge-ahead';

// Create a reusable key store (do this once at startup for efficiency)
const jwks = await createJwksKeyStore();

export async function handler(req: Request) {
  const result = await validateAuthHeader(req.headers.get('authorization'), { jwks });

  if (result.isErr()) {
    return new Response(JSON.stringify(result.error), { status: result.error.status });
  }

  const payload = result.value;
  // payload.app.id, payload.context.cloudId, etc. are available here
}
```

Other JWT utilities available:
- `parseJwt(token)` — Decode a JWT into header/payload/signature without verification
- `verifyJwt(token, audience, jwks?)` — Verify a token against Atlassian's JWKS
- `verifyAndParseJwt(token, audience, jwks?)` — Verify and return the typed payload
- `isJwtExpired(payload)` — Check if a JWT payload has expired
- `getKeyIdFromToken(token)` — Extract the `kid` from a token header
- `fetchAtlassianJwks()` — Fetch the raw JWKS JSON from Atlassian's CDN

### Error handling with `StandardError` and `Result`

The library uses the [neverthrow](https://github.com/supermacro/neverthrow) `Result<T, E>` pattern throughout, with errors represented as [RFC 9457 Problem Details](https://www.rfc-editor.org/rfc/rfc9457).

```typescript
import { StandardError, err, ok } from 'forge-ahead';
// or, using the dedicated sub-path export:
import { StandardError, err, ok } from 'forge-ahead/errors';

// StandardError.getOrDefault(status) returns a pre-built error for common HTTP status codes
const notFound = StandardError.getOrDefault(404).error('Resource not found');
// notFound is an Err<ProblemDetails> with type, title, status, detail, and timestamp

// Build your own Result-returning functions:
function parseId(raw: unknown): Result<number, ProblemDetails> {
  const n = Number(raw);
  if (isNaN(n)) return StandardError.getOrDefault(400).error('Invalid ID');
  return ok(n);
}
```

The `forge-ahead/errors` sub-path export exposes only the error utilities, useful when you want a lighter import without pulling in the full library.

### Parse and validate Forge manifest files

```typescript
import { parseManifestResult, manifestExists } from 'forge-ahead';

const result = parseManifestResult(); // reads manifest.yml by default
if (result.isErr()) {
  console.error(result.error); // RFC 9457 ProblemDetails with status 404, 415, or 500
  process.exit(1);
}

const manifest = result.value; // Typed Manifest object
console.log(manifest.app.id);
```

`parseManifestResult(path?)` returns:
- `Ok(Manifest)` on success
- `Err` with status `404` if the file is not found
- `Err` with status `500` if the file cannot be read
- `Err` with status `415` if the YAML is invalid

### Logging utilities

```typescript
import { truncateEvents, logContext, logResult } from 'forge-ahead';

export const handler = async (event, context) => {
  // Safe debug logging — masks contextToken and headers automatically
  logContext(context, 'my-handler');

  const result = await doWork(event);

  // Logs success at info level, errors at error level (with full ProblemDetails)
  logResult(result, 'doWork');
};
```

- `truncateEvents(obj)` — Recursively mask `contextToken` and `headers` fields in any JSON object
- `logContext(context, label?)` — Debug-log event context with sensitive data truncated
- `logResult(result, label?)` — Log the outcome of a `Result`-returning operation

### Extract a Cloud ID from an Atlassian ARI

```typescript
import { extractCloudId } from 'forge-ahead';

const result = extractCloudId('ari:cloud:jira::site/89a6b224-3b44-4cef-8e4d-37aff29af277');
if (result.isOk()) {
  console.log(result.value); // "89a6b224-3b44-4cef-8e4d-37aff29af277"
}
```

### JSON-RPC 2.0 utilities

```typescript
import {
  validateJsonRpcRequest,
  createSuccessResponse,
  createErrorResponse,
  isJsonRpcError,
} from 'forge-ahead';

export const handler = async (event) => {
  if (!validateJsonRpcRequest(event.body)) {
    return createErrorResponse(null, -32600, 'Invalid Request');
  }

  const result = await processMethod(event.body.method, event.body.params);
  return createSuccessResponse(event.body.id, result);
};
```

### Agent Connector / A2A protocol utilities

For Rovo agent integrations using the [Agent-to-Agent (A2A) protocol](https://developer.atlassian.com/platform/forge/):

```typescript
import {
  isTerminalState,
  isActiveState,
  isValidTransition,
  getAllowedTransitions,
  formatAgentConnectorTaskResponse,
  isValidAgentConnectorResponse,
} from 'forge-ahead';

// Check task state machine transitions
isValidTransition('submitted', 'working'); // true
getAllowedTransitions('working');           // ['completed', 'failed', 'canceled']
isTerminalState('completed');              // true
```

Types available: `Task`, `TaskState`, `Message`, `MessagePart`, `SendMessageParams`, `GetTaskParams`, `CancelTaskParams`, `AgentConnectorRequest`, `AgentConnectorResponse`, `AdvanceTaskRequest`, `AdvanceTaskResponse`, `AgentContext`, `AgentConnectorDatabaseSchema`, `JiraInstallation`.

### Rovo Action types

```typescript
import type { RovoActionFunction, RovoEvent, RovoResponse } from 'forge-ahead';

export const handler: RovoActionFunction = async (event: RovoEvent): Promise<RovoResponse> => {
  // event contains your action's input payload plus Rovo context
  return 'Done!';
};
```

## Documentation

- **[CONTRIBUTING.md](CONTRIBUTING.md)** - Guidelines for contributing
- **[LICENSE](LICENSE)** - Apache 2.0 license

## Resources

- **Atlassian Forge**: [Official documentation](https://developer.atlassian.com/cloud/forge/overview/)
- **Rovo**: [Learn about Atlassian's AI assistant](https://www.atlassian.com/software/rovo)
- **Community**: Questions? Ask in [the Atlassian developer community](https://community.developer.atlassian.com/c/rovo/138)

## Contributions

Contributions to forge-ahead are welcome!
Please see [CONTRIBUTING.md](CONTRIBUTING.md) for details.

## License

Copyright (c) 2026 Atlassian US., Inc.
Apache 2.0 licensed, see [LICENSE](LICENSE) file.

[![With ❤️ from Atlassian](https://raw.githubusercontent.com/atlassian-internal/oss-assets/master/banner-with-thanks-light.png)](https://www.atlassian.com)
