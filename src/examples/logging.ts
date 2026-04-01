/**
 * Logging Examples
 *
 * This file demonstrates best practices for using the logging utilities
 * in Forge functions. It shows how to safely log events, contexts, and
 * results while protecting sensitive data.
 */

import { ok, err, type Result } from "neverthrow";
import { truncateEvents, logContext, logResult } from "../forge/logging";
import type { LifecycleFunction } from "../forge/triggers/lifecycle";
import type { ScheduledFunction } from "../forge/triggers/scheduled";
import type { WebtriggerFunction } from "../forge/triggers/webtrigger";
import { buildSuccessResponse } from "../forge/triggers/webtrigger";
import { ProblemDetails } from "../util/errors";
import type { JSONValue } from "../forge/types";

// ============================================================================
// Example 1: Lifecycle Event with Full Logging
// ============================================================================

/**
 * Installation handler demonstrating complete logging workflow
 *
 * Shows:
 * - Logging context at the start
 * - Truncating sensitive request data
 * - Logging operation results
 */
export const install: LifecycleFunction = async (request, context) => {
  // Log the context to see which site is installing the app
  logContext(context as unknown as JSONValue, "Installation");
  // Output: "Debug: Installation context: {"cloudId":"...", "moduleKey":"..."}"

  // Safely log the installation request (contextToken will be truncated)
  console.debug(
    "Installation request:",
    JSON.stringify(truncateEvents(request as unknown as JSONValue)),
  );
  // Output: "Debug: Installation request: {"contextToken":"eyJ...VCJ9", ...}"

  // Perform the installation logic
  const setupResult = await setupAppForNewInstallation(context);

  // Log the result with a descriptive label
  logResult(setupResult, "Installation");
  // Success output: "Info: Installation result: Success"
  // Error output: "Error: Installation result: {type, title, status, detail, timestamp}"
};

// ============================================================================
// Example 2: Scheduled Trigger with Different Result Scenarios
// ============================================================================

/**
 * Daily data sync scheduled trigger
 *
 * Shows:
 * - Logging context for scheduled events
 * - Handling success and error results
 * - Using labels to distinguish different operations
 */
export const dailyDataSync: ScheduledFunction = async (event, context) => {
  // Log context with a descriptive label
  logContext(context as unknown as JSONValue, "Daily sync");
  // Output: "Debug: Daily sync context: {...}"

  // First operation: Fetch data from external API
  const fetchResult = await fetchExternalData();
  logResult(fetchResult, "Data fetch");
  // Success: "Info: Data fetch result: Success"
  // Error: "Error: Data fetch result: {ProblemDetails object}"

  // Only proceed if fetch succeeded
  if (fetchResult.isErr()) {
    return;
  }

  // Second operation: Store the data
  const storeResult = await storeDataInForge(fetchResult.value);
  logResult(storeResult, "Data storage");
  // Success: "Info: Data storage result: Success"
  // Error: "Error: Data storage result: {ProblemDetails object}"
};

// ============================================================================
// Example 3: WebTrigger with Request Logging
// ============================================================================

/**
 * WebTrigger handler for webhook events
 *
 * Shows:
 * - Logging context with dynamic labels (method + path)
 * - Truncating request headers and tokens
 * - Logging results in functions that return values
 */
export const webhookHandler: WebtriggerFunction = async (request, context) => {
  // Create a dynamic label from the request
  const requestLabel = `${request.method} ${request.path}`;

  // Log context with the request info
  logContext(context as unknown as JSONValue, requestLabel);
  // Output: "Debug: POST /webhook context: {...}"

  // Safely log the full request (headers will be masked)
  console.debug("Request details:", JSON.stringify(truncateEvents(request as unknown as JSONValue)));
  // Output: "Request details: {
  //   "method": "POST",
  //   "path": "/webhook",
  //   "contextToken": "eyJ...VCJ9",
  //   "headers": {"...": "..."},
  //   "body": "..."
  // }"

  // Process the webhook
  const processResult = await processWebhookPayload(request);

  // Log the result
  logResult(processResult, "Webhook processing");
  // Success: "Info: Webhook processing result: Success"
  // Error: "Error: Webhook processing result: {ProblemDetails object}"

  // WebTriggers return a response, not void
  return processResult.match(
    (data) => buildSuccessResponse(data),
    (error) => ({
      statusCode: error.status,
      statusText: error.title,
      headers: { "Content-Type": ["application/json"] },
      body: JSON.stringify(error),
    }),
  );
};

// ============================================================================
// Example 4: Using logResult Without Labels
// ============================================================================

/**
 * Simple operation where labels aren't needed
 *
 * Shows:
 * - Using logResult without a label for simple cases
 * - Default output when no label is provided
 */
export const simpleOperation: LifecycleFunction = async (request, context) => {
  // Log context without label
  logContext(context as unknown as JSONValue);
  // Output: "Debug: Context: {...}"

  // Perform operation
  const result = await doSomething();

  // Log result without label
  logResult(result);
  // Success: "Info: Result: Success"
  // Error: "Error: Result: {ProblemDetails object}"
};

// ============================================================================
// Example 5: Multiple Operations with Different Labels
// ============================================================================

/**
 * Complex handler with multiple steps
 *
 * Shows:
 * - Using different labels for different operations
 * - How labels help track which operation succeeded/failed
 */
export const complexOperation: ScheduledFunction = async (event, context) => {
  logContext(context as unknown as JSONValue, "Complex operation");

  // Step 1: Validate configuration
  const validationResult = await validateConfig();
  logResult(validationResult, "Config validation");
  // "Info: Config validation result: Success" or
  // "Error: Config validation result: {ProblemDetails}"

  if (validationResult.isErr()) {
    return;
  }

  // Step 2: Process items
  const processingResult = await processItems();
  logResult(processingResult, "Item processing");
  // "Info: Item processing result: Success" or
  // "Error: Item processing result: {ProblemDetails}"

  if (processingResult.isErr()) {
    return;
  }

  // Step 3: Send notifications
  const notificationResult = await sendNotifications();
  logResult(notificationResult, "Notifications");
  // "Info: Notifications result: Success" or
  // "Error: Notifications result: {ProblemDetails}"
};

// ============================================================================
// Helper Functions (Mock Implementations)
// ============================================================================

async function setupAppForNewInstallation(_context: unknown) {
  // Simulate successful setup
  return ok(undefined);
}

async function fetchExternalData() {
  // Simulate data fetch
  return ok({ data: [1, 2, 3] });
}

async function storeDataInForge(_data: unknown) {
  // Simulate storage
  return ok(undefined);
}

async function processWebhookPayload(
  _request: unknown,
): Promise<Result<{ received: boolean; processed: boolean }, ProblemDetails>> {
  // Simulate webhook processing
  return ok({ received: true, processed: true });
}

async function doSomething() {
  return ok(undefined);
}

async function validateConfig() {
  // Simulate validation failure
  return err({
    type: "https://example.com/problems/invalid-config",
    title: "Invalid Configuration",
    status: 400,
    detail: "Missing required configuration parameter: apiKey",
    timestamp: new Date().toISOString(),
  });
}

async function processItems() {
  return ok({ itemsProcessed: 42 });
}

async function sendNotifications() {
  return ok({ notificationsSent: 10 });
}
