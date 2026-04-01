/**
 * forge-ahead Rovo protocol module – public API.
 *
 * Re-exports the Agent2Agent (A2A) protocol types and utilities, together
 * with the lightweight Rovo action runtime types.
 *
 * Import via the `forge-ahead/rovo` entry point:
 *
 *   import {
 *     RovoActionFunction,
 *     RovoEvent,
 *     RovoResponse,
 *     TaskState,
 *     isTerminalState,
 *     createForgeKvsStore,
 *   } from "forge-ahead/rovo";
 *
 * This module intentionally has no dependency on Forge runtime APIs
 * (`@forge/api`, `@forge/kvs`, etc.), making it suitable for use in
 * non-Forge backends (e.g. a Forge Remote express server) and easy to
 * fork into a standalone A2A protocol library.
 */

// ---------------------------------------------------------------------------
// Rovo action runtime types
// Lightweight types for implementing Rovo action handler functions.
// The heavy codegen utilities (generateTypeScript, readActionsResult, etc.)
// remain in the root export and are not included here.
// ---------------------------------------------------------------------------
export type {
  RovoActionFunction,
  RovoContext,
  RovoEvent,
  RovoResponse,
} from "./action";

// ---------------------------------------------------------------------------
// Agent2Agent (A2A) protocol – task lifecycle types and state machine
// ---------------------------------------------------------------------------
export type {
  AdvanceTaskRequest,
  AdvanceTaskResponse,
  AgentConnectorDatabaseSchema,
  AgentConnectorRequest,
  AgentConnectorResponse,
  AgentContext,
  CancelTaskParams,
  GetTaskParams,
  JiraInstallation,
  Message,
  MessagePart,
  SendMessageParams,
  Task,
  TaskState,
} from "./agentConnector";

export {
  ACTIVE_TASK_STATES,
  TERMINAL_TASK_STATES,
  TASK_STATE_TRANSITIONS,
  formatAgentConnectorTaskResponse,
  getAllowedTransitions,
  isActiveState,
  isTerminalState,
  isValidAgentConnectorResponse,
  isValidTransition,
} from "./agentConnector";

// ---------------------------------------------------------------------------
// JSON-RPC 2.0 types (re-exported from agentConnector for convenience)
// ---------------------------------------------------------------------------
export type { JsonRpcRequest, JsonRpcResponse } from "../util/jsonrpc";
export { isJsonRpcError } from "../util/jsonrpc";
