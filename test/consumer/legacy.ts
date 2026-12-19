import type { AgentRunner, AgentStreamEvent as Legacy } from 'agentfootprint';
import type { AgentStreamEvent, StreamableRunner } from '../../dist/react/index.mjs';

// Check both directions against the actual callback release.
declare const runner: AgentRunner;
declare const oldEvent: Legacy;
declare const newEvent: AgentStreamEvent;
const callback: StreamableRunner = runner;
const current: AgentStreamEvent = oldEvent;
const original: Legacy = newEvent;
void [callback, current, original];
