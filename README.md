# agentfootprint-frontend

React streaming bindings for developers building chat interfaces on [agentfootprint](https://www.npmjs.com/package/agentfootprint) runners. Import `agentfootprint-frontend/react` for the React hook and adapter.

[Install](#install) · [React hook](#react--useagentstream) · [Runner contract](#typing--streamablerunner)

| Subpath | Status | Use |
|---|---|---|
| `agentfootprint-frontend/react` | ✅ shipped | `useAgentStream()` hook and `streamRunner()` adapter |
| `agentfootprint-frontend/vue` | planned | `useAgentStream()` composable |
| `agentfootprint-frontend/angular` | planned | `AgentStreamService` signals |
| `agentfootprint-frontend/nextjs` | planned | SSE route handler, streaming Response helper |

The React entry requires React 18 or later. AgentFootprint is a required peer.

## Install

```sh
npm install agentfootprint-frontend agentfootprint react
```

## React — `useAgentStream()`

Use `streamRunner(agent)` with AgentFootprint 21.9.0. It adapts the agent’s subscription API and string results to the hook.
The adapter forwards only token events during a run or resume. It keeps the checkpoint
in memory while a question is open. Sending another message leaves the question
visible. Answer it with `resume(input)` or explicitly discard it with `reset()`.
Give each conversation a dedicated agent. Before discarding a paused or active
conversation, call `reset()` and remount the component for the next conversation.
Unmounting alone leaves a pending checkpoint with its owner. Keep model credentials on your server.
Pass AgentFootprint 1.10.0 callback runners returning `{ content }` directly.
Use Node 22 or later to develop against the current agent.

```tsx
import { streamRunner, useAgentStream } from 'agentfootprint-frontend/react';
import { Agent } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { useMemo } from 'react';

export function Chat() {
  // One dedicated runner per conversation. This offline example provides one reply.
  const runner = useMemo(() => streamRunner(Agent.create({
    provider: mock({ replies: ['Hello'] }),
    model: 'example',
  }).build()), []);
  const { send, streaming, lastResult, status, error } = useAgentStream(runner);

  return (
    <div>
      {lastResult && <div className="assistant">{lastResult.content}</div>}
      {streaming && <div className="assistant">{streaming}<span className="cursor">|</span></div>}
      {status === 'error' && <div className="error">{error?.message}</div>}
      <input
        onKeyDown={(e) => e.key === 'Enter' && send(e.currentTarget.value)}
        disabled={status === 'running' || status === 'paused'}
      />
    </div>
  );
}
```

### Returned state

| Field | Type | When it changes |
|---|---|---|
| `streaming` | `string` | Accumulates each token; resets to `''` at turn end |
| `status` | `'idle' \| 'running' \| 'done' \| 'paused' \| 'error'` | Transitions at turn boundaries |
| `events` | `readonly AgentStreamEvent[]` | All events for the current turn; cleared at next `send()` |
| `lastResult` | `CapturedTurn \| null` | Final content + optional execution snapshot; persists across idle time |
| `pauseQuestion` | `string \| null` | Set when the agent pauses for human input |
| `error` | `Error \| null` | Captured from `runner.run()` throws |

### Actions

| Fn | Does |
|---|---|
| `send(message)` | Start a new turn. Ignore another send while busy or awaiting native input. |
| `resume(input)` | Continue a paused turn with human input. |
| `cancel()` | Abort the in-flight turn via `AbortSignal`. |
| `reset()` | Clear local state and discard the native question. The next send waits for cleanup. |

### Optional trace export

The hook captures a snapshot, narrative and spec only when the runner supplies
the corresponding methods. The text adapter below supplies none. The hook
requests snapshot redaction by default. AgentFootprint 1.10.0 ignores that
option. Review and redact every field under your application’s policy before
sharing a trace with a viewer or support team.

## Pause / resume pattern

With the native adapter, reset calls `agent.abandonPause()` after the
active turn settles. A cleanup failure appears in `error`. If the signal is
already aborted before resume, the checkpoint stays available. Once the
adapter hands an answer to the agent, it will never replay it automatically.
If that call fails, reset before starting over. The agent may have already
accepted the answer. Use the answer format your workflow expects. This example uses text.

```tsx
const { resume, pauseQuestion, status } = useAgentStream(runner);

{status === 'paused' && (
  <div>
    <div>Agent is asking: {pauseQuestion}</div>
    <button onClick={() => resume('Approve')}>Approve</button>
    <button onClick={() => resume('Deny')}>Deny</button>
  </div>
)}
```

## Typing — `StreamableRunner`

Import `StreamableRunner` and `AgentStreamEvent` from `agentfootprint-frontend/react`.
A callback runner implements `run(message, { signal, onEvent })`. Each event reaches
`events` and `onEvent` unchanged. Only tokens append text to `streaming`.
A completed or paused turn must return an object with a string `content` field.
Raw callback events can include private tool results and thinking text.

The native adapter privately retains the checkpoint while paused. It exposes
only the question, tokens and final text. It provides no trace export.

## License

MIT
