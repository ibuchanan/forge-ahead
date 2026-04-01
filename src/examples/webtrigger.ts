/**
 * WebTrigger Handler Patterns
 *
 * This file demonstrates best practices for building WebTrigger handlers
 * using StandardError, neverthrow Results, and RFC 9457 ProblemDetails.
 *
 * WebTriggers allow you to expose your Forge app via HTTP endpoints.
 * These patterns show how to handle requests, validate input, and return
 * proper error responses.
 *
 * Key Patterns Demonstrated:
 * - Method-based routing (GET, POST, PUT, DELETE)
 * - Query parameter extraction and validation
 * - JSON body parsing with error handling
 * - Async operations and error handling
 * - Request tracing with headers
 * - Status code selection (2xx, 4xx, 5xx)
 */

import { StandardError } from "../util/errors";
import type {
  WebtriggerFunction,
  WebtriggerEvent,
} from "../forge/triggers/webtrigger";
import {
  buildSuccessResponse,
  buildErrorResponse,
  extractClientHeaders,
} from "../forge/triggers/webtrigger";

// ============================================================================
// PATTERN 1: Simple GET Handler
// ============================================================================

/**
 * Simple GET handler that echoes back request information
 *
 * This is the most basic pattern - just validate the method and return data.
 *
 * @example
 * ```typescript
 * // GET /webhook?name=alice
 * {
 *   "message": "Hello from webtrigger",
 *   "method": "GET",
 *   "path": "/webhook",
 *   "moduleKey": "my-trigger"
 * }
 * ```
 */
export const simpleGetHandler: WebtriggerFunction = (request, context) => {
  if (request.method !== "GET") {
    return buildErrorResponse(
      StandardError.getOrDefault(405).error(
        `Method ${request.method} not allowed`,
      )._unsafeUnwrapErr(),
    );
  }

  return buildSuccessResponse({
    message: "Hello from webtrigger",
    method: request.method,
    path: request.path,
    moduleKey: request.context.moduleKey,
  });
};

// ============================================================================
// PATTERN 2: Query Parameter Extraction and Validation
// ============================================================================

/**
 * Handler that processes query parameters with validation
 *
 * Query parameters are arrays (Record<string, string[]>). Always check if
 * they exist before accessing them. This pattern validates both presence
 * and type of parameters.
 *
 * @example
 * ```typescript
 * // GET /webhook?name=alice&age=30
 * { "greeting": "Hello, alice (age 30)!" }
 *
 * // GET /webhook (missing name)
 * HTTP 416: "Missing required parameter: name"
 *
 * // GET /webhook?name=alice&age=invalid
 * HTTP 416: "Parameter 'age' must be a number"
 * ```
 */
export const queryParameterHandler: WebtriggerFunction = (request, context) => {
  // Extract query parameters (they are arrays)
  const nameParam = request.queryParameters.name?.[0];
  const ageParam = request.queryParameters.age?.[0];

  // Validate required parameters
  if (!nameParam) {
    return buildErrorResponse(
      StandardError.getOrDefault(416).error("Missing required parameter: name")
        ._unsafeUnwrapErr(),
    );
  }

  // Validate parameter format
  const age = ageParam ? Number.parseInt(ageParam, 10) : null;
  if (ageParam && Number.isNaN(age || 0)) {
    return buildErrorResponse(
      StandardError.getOrDefault(416).error("Parameter 'age' must be a number")
        ._unsafeUnwrapErr(),
    );
  }

  return buildSuccessResponse({
    greeting: `Hello, ${nameParam}${age ? ` (age ${age})` : ""}!`,
  });
};

// ============================================================================
// PATTERN 3: POST Handler with JSON Body Parsing
// ============================================================================

/**
 * POST handler that parses JSON body with error handling
 *
 * Always validate:
 * 1. HTTP method (POST in this case)
 * 2. Request body exists
 * 3. Body is valid JSON
 * 4. Parsed data matches expected structure
 *
 * Return different status codes:
 * - 405 (Method Not Allowed) for wrong HTTP method
 * - 416 (Range Not Satisfiable) for validation errors
 * - 415 (Unsupported Media Type) for invalid JSON
 * - 201 (Created) on success
 *
 * @example
 * ```typescript
 * // POST /webhook
 * // Body: { "name": "alice", "email": "alice@example.com" }
 * HTTP 201: { "received": {...}, "timestamp": "2024-02-18T..." }
 *
 * // POST /webhook (no body)
 * HTTP 416: "Request body is required"
 *
 * // POST /webhook
 * // Body: invalid json
 * HTTP 415: "Invalid JSON in request body: ..."
 * ```
 */
export const jsonBodyHandler: WebtriggerFunction = (request, context) => {
  if (request.method !== "POST") {
    return buildErrorResponse(
      StandardError.getOrDefault(405).error("This endpoint requires POST")
        ._unsafeUnwrapErr(),
    );
  }

  if (!request.body) {
    return buildErrorResponse(
      StandardError.getOrDefault(416).error("Request body is required")._unsafeUnwrapErr(),
    );
  }

  try {
    const data = JSON.parse(request.body);

    // Validate parsed data structure
    if (!data.name || !data.email) {
      return buildErrorResponse(
        StandardError.getOrDefault(416).error(
          "Request body must contain 'name' and 'email' fields",
        )._unsafeUnwrapErr(),
      );
    }

    return buildSuccessResponse(
      {
        received: data,
        timestamp: new Date().toISOString(),
      },
      201,
      "Created",
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return buildErrorResponse(
      StandardError.getOrDefault(415).error(
        `Invalid JSON in request body: ${message}`,
      )._unsafeUnwrapErr(),
    );
  }
};

// ============================================================================
// PATTERN 4: RESTful HTTP Method Routing
// ============================================================================

/**
 * Handler with HTTP method routing (GET, POST, PUT, DELETE)
 *
 * This pattern implements REST conventions:
 * - GET: Read a resource (requires id parameter)
 * - POST: Create a resource (requires body)
 * - PUT: Update a resource (requires id parameter)
 * - DELETE: Delete a resource (requires id parameter)
 *
 * Different operations use appropriate status codes:
 * - 200 (OK) for successful GET, POST, PUT
 * - 201 (Created) could also be used for POST
 * - 204 (No Content) for DELETE (no response body)
 * - 405 (Method Not Allowed) for unsupported methods
 *
 * @example
 * ```typescript
 * // GET /resource?id=123
 * { "action": "read", "id": "123" }
 *
 * // POST /resource
 * // Body: { "name": "test" }
 * HTTP 201: { "action": "create", "data": "{...}" }
 *
 * // PUT /resource?id=123
 * { "action": "update", "id": "123" }
 *
 * // DELETE /resource?id=123
 * HTTP 204: (empty)
 * ```
 */
export const routedHandler: WebtriggerFunction = (request, context) => {
  switch (request.method) {
    case "GET": {
      const id = request.queryParameters.id?.[0];
      if (!id) {
        return buildErrorResponse(
          StandardError.getOrDefault(416).error("Missing id parameter")._unsafeUnwrapErr(),
        );
      }
      return buildSuccessResponse({ action: "read", id });
    }

    case "POST": {
      if (!request.body) {
        return buildErrorResponse(
          StandardError.getOrDefault(416).error("Request body required")._unsafeUnwrapErr(),
        );
      }
      return buildSuccessResponse(
        { action: "create", data: request.body },
        201,
        "Created",
      );
    }

    case "PUT": {
      const id = request.queryParameters.id?.[0];
      if (!id) {
        return buildErrorResponse(
          StandardError.getOrDefault(416).error("Missing id parameter")._unsafeUnwrapErr(),
        );
      }
      return buildSuccessResponse({ action: "update", id });
    }

    case "DELETE": {
      const id = request.queryParameters.id?.[0];
      if (!id) {
        return buildErrorResponse(
          StandardError.getOrDefault(416).error("Missing id parameter")._unsafeUnwrapErr(),
        );
      }
      return buildSuccessResponse({}, 204, "No Content");
    }

    default:
      return buildErrorResponse(
        StandardError.getOrDefault(405).error(
          `Method ${request.method} not allowed`,
        )._unsafeUnwrapErr(),
      );
  }
};

// ============================================================================
// PATTERN 5: Async Operations with Error Handling
// ============================================================================

/**
 * Async handler that performs asynchronous operations
 *
 * WebTrigger handlers can be async and return Promise<WebtriggerResponse>.
 * This pattern shows how to:
 * 1. Await async operations (API calls, database queries)
 * 2. Handle Promise rejections in try/catch
 * 3. Return timestamps for audit trails
 *
 * @example
 * ```typescript
 * // GET /async?id=123
 * {
 *   "message": "Operation completed",
 *   "result": { "id": "123", "data": "..." },
 *   "completedAt": "2024-02-18T..."
 * }
 *
 * // GET /async?id=invalid
 * HTTP 500: "Async operation failed: ..."
 * ```
 */
export const asyncHandler: WebtriggerFunction = async (request, context) => {
  try {
    // Simulate async operation (e.g., API call, database query)
    const result = await simulateAsyncWork(request.queryParameters.id?.[0]);

    return buildSuccessResponse({
      message: "Operation completed",
      result,
      completedAt: new Date().toISOString(),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return buildErrorResponse(
      StandardError.getOrDefault(500).error(
        `Async operation failed: ${message}`,
      )._unsafeUnwrapErr(),
    );
  }
};

// ============================================================================
// PATTERN 6: Request Tracing with Headers
// ============================================================================

/**
 * Handler that uses client headers for request tracing
 *
 * The Forge platform includes several useful headers for tracing:
 * - atl-traceid: Unique request ID for this request
 * - user-agent: Client making the request
 * - atl-edge-true-client-ip: Originating client IP
 * - atl-edge-ip-tags: IP classification (enterprise, etc.)
 *
 * Use extractClientHeaders() to get only the client headers, not
 * infrastructure headers. Log the trace ID with all requests for debugging.
 *
 * @example
 * ```typescript
 * // GET /traced
 * {
 *   "message": "Request traced",
 *   "traceId": "e3b0c44298fc1c14...",
 *   "moduleKey": "my-trigger",
 *   "cloudId": "abc123..."
 * }
 * ```
 */
export const tracedHandler: WebtriggerFunction = (request, context) => {
  const clientHeaders = extractClientHeaders(request);
  const traceId = clientHeaders["atl-traceid"]?.[0] || "unknown";

  // Log request for debugging
  console.debug(`[${traceId}] Received ${request.method} ${request.path}`);

  return buildSuccessResponse({
    message: "Request traced",
    traceId,
    moduleKey: request.context.moduleKey,
    cloudId: request.context.cloudId,
  });
};

// ============================================================================
// PATTERN 7: Multiple Query Parameters and Filtering
// ============================================================================

/**
 * Handler that processes multiple query parameters (e.g., filters)
 *
 * Query parameters that appear multiple times create arrays:
 * - ?tag=urgent&tag=bug&tag=frontend creates tag: ["urgent", "bug", "frontend"]
 * - ?name=alice creates name: ["alice"]
 *
 * This pattern shows how to:
 * 1. Extract and use array parameters
 * 2. Provide defaults for optional parameters
 * 3. Validate numeric ranges
 *
 * @example
 * ```typescript
 * // GET /filter?tag=urgent&tag=bug&status=open&limit=50
 * {
 *   "filters": {
 *     "tags": ["urgent", "bug"],
 *     "status": "open",
 *     "limit": 50
 *   },
 *   "message": "Filtering by 2 tags, status: open, limit: 50"
 * }
 *
 * // GET /filter?limit=500 (exceeds max)
 * HTTP 416: "Limit must be between 1 and 100"
 * ```
 */
export const multiParamHandler: WebtriggerFunction = (request, context) => {
  // Get multiple values for the same parameter
  const tags = request.queryParameters.tag || [];
  const status = request.queryParameters.status?.[0] || "all";
  const limit = Number.parseInt(request.queryParameters.limit?.[0] || "10", 10);

  if (limit < 1 || limit > 100) {
    return buildErrorResponse(
      StandardError.getOrDefault(416).error("Limit must be between 1 and 100")
        ._unsafeUnwrapErr(),
    );
  }

  return buildSuccessResponse({
    filters: {
      tags,
      status,
      limit,
    },
    message: `Filtering by ${tags.length} tags, status: ${status}, limit: ${limit}`,
  });
};

// ============================================================================
// PATTERN 8: Dynamic Status Codes
// ============================================================================

/**
 * Handler that returns different status codes based on logic
 *
 * HTTP status codes communicate the outcome:
 * - 200 (OK): Default success
 * - 201 (Created): Resource was created
 * - 202 (Accepted): Request accepted for async processing
 * - 204 (No Content): Success with no response body
 * - 400 (Bad Request): Client provided invalid input
 * - 404 (Not Found): Requested resource doesn't exist
 * - 500 (Internal Server Error): Server-side failure
 *
 * Choose the most appropriate code for each scenario.
 *
 * @example
 * ```typescript
 * // GET /?action=created
 * HTTP 201: { "action": "created", "message": "Resource created" }
 *
 * // GET /?action=accepted
 * HTTP 202: { "action": "accepted", "message": "Request accepted..." }
 *
 * // GET /?action=no-content
 * HTTP 204: (empty)
 *
 * // GET /?action=not-found
 * HTTP 404: ProblemDetails with "Resource not found"
 * ```
 */
export const conditionalStatusHandler: WebtriggerFunction = (
  request,
  context,
) => {
  const action = request.queryParameters.action?.[0];

  switch (action) {
    case "created":
      return buildSuccessResponse(
        { action, message: "Resource created" },
        201,
        "Created",
      );

    case "accepted":
      return buildSuccessResponse(
        { action, message: "Request accepted for processing" },
        202,
        "Accepted",
      );

    case "no-content":
      return buildSuccessResponse({}, 204, "No Content");

    case "bad-request":
      return buildErrorResponse(
        StandardError.getOrDefault(400).error("Bad request example")._unsafeUnwrapErr(),
      );

    case "not-found":
      return buildErrorResponse(
        StandardError.getOrDefault(404).error("Resource not found")._unsafeUnwrapErr(),
      );

    case "server-error":
      return buildErrorResponse(
        StandardError.getOrDefault(500).error("Internal server error")._unsafeUnwrapErr(),
      );

    default:
      return buildSuccessResponse({
        action: "default",
        message: "Default handler",
      });
  }
};

// ============================================================================
// PATTERN 9: Production-Ready Error Handling
// ============================================================================

/**
 * Handler with comprehensive error handling and logging
 *
 * This is a production-ready pattern that:
 * 1. Validates method and content-type
 * 2. Uses custom error classes for specific error types
 * 3. Logs at different levels (info, warn, error)
 * 4. Maps error types to appropriate HTTP codes
 * 5. Includes detailed error messages for debugging
 *
 * Logging strategy:
 * - console.info: Successful operations
 * - console.warn: Invalid input from client
 * - console.error: Server-side failures
 *
 * @example
 * ```typescript
 * // POST /robust (valid)
 * { "received": {...}, "processed": true }
 *
 * // PATCH /robust (unsupported method)
 * HTTP 405: "Method PATCH not supported"
 *
 * // POST /robust with Content-Type: text/plain
 * HTTP 415: "Content-Type must be application/json"
 *
 * // POST /robust with invalid data
 * HTTP 416: (custom ValidationError message)
 *
 * // POST /robust with server error
 * HTTP 500: "Request processing failed: ..."
 * ```
 */
export const robustHandler: WebtriggerFunction = async (request, context) => {
  try {
    // Validate request method
    if (!["GET", "POST"].includes(request.method)) {
      console.warn(`Unsupported method: ${request.method}`);
      return buildErrorResponse(
        StandardError.getOrDefault(405).error(
          `Method ${request.method} not supported`,
        )._unsafeUnwrapErr(),
      );
    }

    // Validate content type for POST
    if (request.method === "POST") {
      const contentType = request.headers["content-type"]?.[0];
      if (!contentType?.includes("application/json")) {
        console.warn(`Invalid content-type: ${contentType}`);
        return buildErrorResponse(
          StandardError.getOrDefault(415).error(
            "Content-Type must be application/json",
          )._unsafeUnwrapErr(),
        );
      }
    }

    // Process request
    const result = await processWebRequest(request);

    console.info(`Successfully processed ${request.method} ${request.path}`);
    return buildSuccessResponse(result as object);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`Handler error: ${message}`);

    // Determine appropriate error code
    if (err instanceof ValidationError) {
      return buildErrorResponse(
        StandardError.getOrDefault(416).error(message)._unsafeUnwrapErr(),
      );
    }

    // Default to 500 for unknown errors
    return buildErrorResponse(
      StandardError.getOrDefault(500).error(
        `Request processing failed: ${message}`,
      )._unsafeUnwrapErr(),
    );
  }
};

// ============================================================================
// Helper Functions and Classes
// ============================================================================

/**
 * Simulate an asynchronous operation (API call, database query, etc.)
 *
 * In real code, this would be an actual async operation.
 */
async function simulateAsyncWork(id?: string): Promise<unknown> {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve({ id, data: "async result" });
    }, 100);
  });
}

/**
 * Process a web request
 *
 * In real code, this would contain your business logic.
 */
async function processWebRequest(request: WebtriggerEvent): Promise<unknown> {
  if (request.method === "POST" && request.body) {
    const data = JSON.parse(request.body);
    return { received: data, processed: true };
  }
  return { processed: true };
}

/**
 * Custom error class for validation failures
 *
 * Using custom error classes allows you to handle different error types
 * differently in your handler's catch block.
 */
class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

