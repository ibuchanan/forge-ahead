/**
 * Error Handling Patterns with StandardError and neverthrow
 *
 * This file demonstrates best practices for error handling in this project
 * using our StandardError class and the neverthrow library's Result type.
 *
 * Key Principles:
 * - Use StandardError.getOrDefault(code).error(message) to create error Results
 * - Chain operations with .andThen() for sequential operations
 * - Use .map() for transforming success values
 * - Use .mapErr() for transforming error values
 * - Extract values with .match() for handling both success and error cases
 */

import { err, ok, type Result } from "neverthrow";
import { type ProblemDetails, StandardError } from "../util/errors";

// ============================================================================
// PATTERN 1: Basic Error Creation
// ============================================================================

/**
 * Create an error Result using StandardError
 */
function basicErrorCreation(): Result<never, ProblemDetails> {
  // Use StandardError.getOrDefault() to get the appropriate error type
  // Then call .error() to create a Result with ProblemDetails
  return StandardError.getOrDefault(404).error("Resource not found");
}

/**
 * Create an error with optional instance URI for tracing
 */
function errorWithInstance(resourceId: string): Result<never, ProblemDetails> {
  return StandardError.getOrDefault(404).error(
    `Resource ${resourceId} not found`,
    undefined, // timestamp (auto-generated if undefined)
    `/api/resources/${resourceId}`, // instance URI
  );
}

// ============================================================================
// PATTERN 2: File Operations with Error Handling
// ============================================================================

interface FileContent {
  path: string;
  content: string;
  size: number;
}

/**
 * Read a file and return Result
 */
function readFile(path: string): Result<FileContent, ProblemDetails> {
  try {
    // Simulated file reading logic
    if (!path) {
      return StandardError.getOrDefault(416).error("File path is required");
    }

    if (path.includes("..")) {
      return StandardError.getOrDefault(404).error(
        "Path traversal detected",
        undefined,
        path,
      );
    }

    // Success case
    const content = "file contents here";
    return ok({
      path,
      content,
      size: content.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return StandardError.getOrDefault(500).error(
      `Failed to read file: ${message}`,
    );
  }
}

/**
 * Parse file content and return Result
 */
function parseYaml(content: string): Result<unknown, ProblemDetails> {
  try {
    if (!content.trim()) {
      return StandardError.getOrDefault(415).error("Empty file content");
    }

    // Simulated parsing
    const parsed = { data: "parsed content" };
    return ok(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return StandardError.getOrDefault(415).error(`Invalid YAML: ${message}`);
  }
}

// ============================================================================
// PATTERN 3: Chaining Operations with .andThen()
// ============================================================================

/**
 * Chain file operations: read file, then parse it
 */
function readAndParseFile(path: string): Result<unknown, ProblemDetails> {
  return readFile(path)
    .andThen((fileContent) => parseYaml(fileContent.content))
    .mapErr((error) => {
      // Add context to errors if needed
      console.error("File processing failed:", error);
      return error;
    });
}

// ============================================================================
// PATTERN 4: Transforming Success Values with .map()
// ============================================================================

interface ValidationResult {
  valid: boolean;
  errors: string[];
}

/**
 * Transform parsed content into validation result
 */
function validateManifest(
  path: string,
): Result<ValidationResult, ProblemDetails> {
  return readAndParseFile(path).map((parsed) => {
    // Transform success value without changing error type
    const errors: string[] = [];

    // Simulated validation
    if (!parsed) {
      errors.push("Manifest cannot be null");
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  });
}

// ============================================================================
// PATTERN 5: Handling Results with .match()
// ============================================================================

/**
 * Process a file and handle both success and error cases
 */
function processFileWithLogging(path: string): void {
  readAndParseFile(path).match(
    (parsed) => {
      console.log("Successfully parsed file:", parsed);
    },
    (error) => {
      // Error is already a ProblemDetails object
      console.error("Failed to process file:", error);
      process.exit(StandardError.toExitCode(error.status));
    },
  );
}

// ============================================================================
// PATTERN 6: Collecting Multiple Results
// ============================================================================

/**
 * Process multiple files and collect results
 */
function processMultipleFiles(
  paths: string[],
): Result<unknown[], ProblemDetails> {
  const results: unknown[] = [];
  const errors: ProblemDetails[] = [];

  for (const path of paths) {
    readAndParseFile(path).match(
      (parsed) => results.push(parsed),
      (error) => errors.push(error),
    );
  }

  if (errors.length > 0) {
    // Return first error or combine them
    return StandardError.getOrDefault(500).error(
      `Failed to process ${errors.length} file(s): ${errors.map((e) => e.detail).join(", ")}`,
    );
  }

  return ok(results);
}

// ============================================================================
// PATTERN 7: Early Returns in CLI Handlers
// ============================================================================

/**
 * CLI command handler with early returns for errors
 */
async function cliCommand(
  manifestPath: string,
  outputPath: string,
): Promise<void> {
  // Step 1: Read and parse manifest
  const manifestResult = readAndParseFile(manifestPath);
  if (manifestResult.isErr()) {
    const error = manifestResult.error;
    console.error(error);
    process.exit(StandardError.toExitCode(error.status));
  }
  const manifest = manifestResult.value;

  // Step 2: Validate manifest
  const validationResult = validateManifest(manifestPath);
  if (validationResult.isErr()) {
    const error = validationResult.error;
    console.error(error);
    process.exit(StandardError.toExitCode(error.status));
  }
  const validation = validationResult.value;

  if (!validation.valid) {
    const error = StandardError.getOrDefault(415).error(
      `Manifest validation failed: ${validation.errors.join(", ")}`,
    );
    if (error.isErr()) {
      console.error(error.error);
      process.exit(StandardError.toExitCode(error.error.status));
    }
  }

  // Step 3: Process and write output
  console.log("Processing manifest...");
  console.log("Success!");
}

// ============================================================================
// PATTERN 8: Combining Results from Multiple Sources
// ============================================================================

interface Config {
  apiUrl: string;
  timeout: number;
}

/**
 * Load configuration from environment and files
 */
function loadConfig(): Result<Config, ProblemDetails> {
  // Simulated environment variable reading
  const apiUrl = process.env.API_URL;
  if (!apiUrl) {
    return StandardError.getOrDefault(416).error(
      "Missing required environment variable: API_URL",
    );
  }

  // Simulated config file reading
  const configFileResult = readFile("config.yml");
  if (configFileResult.isErr()) {
    return err(configFileResult.error);
  }

  return ok({
    apiUrl,
    timeout: 5000,
  });
}

// ============================================================================
// PATTERN 9: Retry Logic with Results
// ============================================================================

/**
 * Retry an operation that returns a Result
 */
async function withRetry<T>(
  operation: () => Result<T, ProblemDetails>,
  maxAttempts = 3,
): Promise<Result<T, ProblemDetails>> {
  let lastError: ProblemDetails | undefined;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const result = operation();

    if (result.isOk()) {
      return result;
    }

    lastError = result.error;
    console.warn(`Attempt ${attempt} failed:`, lastError.detail);

    if (attempt < maxAttempts) {
      await new Promise((resolve) => setTimeout(resolve, 1000 * attempt));
    }
  }

  return StandardError.getOrDefault(500).error(
    `Operation failed after ${maxAttempts} attempts: ${lastError?.detail}`,
  );
}

// ============================================================================
// PATTERN 10: Type Guards and Validation
// ============================================================================

interface Manifest {
  modules: {
    action?: Record<string, unknown>[];
  };
}

/**
 * Validate that parsed data matches expected structure
 */
function validateManifestStructure(
  data: unknown,
): Result<Manifest, ProblemDetails> {
  if (typeof data !== "object" || data === null) {
    return StandardError.getOrDefault(415).error(
      "Invalid manifest: not a valid object",
    );
  }

  if (!("modules" in data)) {
    return StandardError.getOrDefault(415).error(
      "Invalid manifest: missing 'modules' property",
    );
  }

  // Type assertion after validation
  return ok(data as Manifest);
}

// ============================================================================
// EXPORTS
// ============================================================================

export {
  basicErrorCreation,
  cliCommand,
  errorWithInstance,
  loadConfig,
  processFileWithLogging,
  processMultipleFiles,
  readAndParseFile,
  readFile,
  validateManifest,
  validateManifestStructure,
  withRetry,
};
