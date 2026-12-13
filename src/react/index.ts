/**
 * agentfootprint-frontend/react — React hooks + components for running
 * agentfootprint runners inside a React app.
 *
 * Entry point:
 *   import { useAgentStream } from 'agentfootprint-frontend/react';
 *
 */

export { useAgentStream } from './useAgentStream';
export type {
  StreamableRunner,
  AgentTurnResult,
  AgentStreamStatus,
  CapturedTurn,
  UseAgentStreamOptions,
  UseAgentStreamReturn,
} from './useAgentStream';

export type { AgentStreamEvent } from './events';
export { streamRunner, type TokenRunner } from './streamRunner';
