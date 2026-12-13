# agentfootprint-frontend

React streaming bindings for developers building chat interfaces on [agentfootprint](https://www.npmjs.com/package/agentfootprint) runners. **Only `agentfootprint-frontend/react` is exported in 0.1.0.** The other framework entries below are plans, not installable imports.

[Install](#install) · [React hook](#react--useagentstream) · [Runner contract](#typing--streamablerunner)

| Subpath | Status | Use |
|---|---|---|
| `agentfootprint-frontend/react` | ✅ shipped (0.1.0) | `useAgentStream()` hook |
| `agentfootprint-frontend/vue` | planned | `useAgentStream()` composable |
| `agentfootprint-frontend/angular` | planned | `AgentStreamService` signals |
| `agentfootprint-frontend/nextjs` | planned | SSE route handler, streaming Response helper |

React is an optional declared peer, but the `/react` entry needs it at runtime. `agentfootprint` is a required peer. The package contains no Vue, Angular or Next.js bindings; importing a subpath does not change which dependencies a package manager downloads.

## Install

```sh
npm install agentfootprint-frontend agentfootprint react
```

## React — `useAgentStream()`

Use `streamRunner(agent)` with the event dispatcher and string results in the current agent.
The adapter forwards only token events during a run or resume. It keeps the checkpoint
in memory while a question is open. Sending another message leaves the question
visible. Answer it with `resume(input)` or explicitly discard it with `reset()`.
Give each conversation a dedicated agent and remount the component when changing
conversations. Keep model credentials on your server.
Older callback runners returning `{ content }` can still be passed directly.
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
| `lastResult` | `CapturedTurn \| null` | Final content + execution snapshot; persists across idle time |
| `pauseQuestion` | `string \| null` | Set when the agent pauses for human input |
| `error` | `Error \| null` | Captured from `runner.run()` throws |

### Actions

| Fn | Does |
|---|---|
| `send(message)` | Start a new turn. Ignore another send while busy or awaiting native input. |
| `resume(input)` | Continue a paused turn with human input. |
| `cancel()` | Abort the in-flight turn via `AbortSignal`. |
| `reset()` | Clear local state and discard the native question. The next send waits for cleanup. |

### Integration with `exportTrace`

Use this example only with a runner that supplies a verified redacted snapshot
and narrative. The token adapter does not collect these fields.

```tsx
const { lastResult } = useAgentStream(runner);

const onCopyTrace = () => {
  if (!lastResult?.snapshot) return;
  const trace = {
    schemaVersion: 1 as const,
    exportedAt: new Date().toISOString(),
    redacted: true,
    snapshot: lastResult.snapshot,
    narrativeEntries: lastResult.narrativeEntries,
    narrative: lastResult.narrative,
    spec: lastResult.spec,
  };
  navigator.clipboard.writeText(JSON.stringify(trace));
};
```

Paste into [`<TraceViewer />`](https://www.npmjs.com/package/footprint-explainable-ui) from `footprint-explainable-ui` to render the full Behind-the-Scenes view.

## Pause / resume pattern

With the native adapter, reset calls `agent.abandonPause()` after the
active turn settles. A cleanup failure appears in `error`. If the signal is
already aborted before resume, the checkpoint stays available. Once the
adapter hands an answer to the agent, it will never replay it automatically.
If that call fails, reset before starting over. The agent may have already
accepted the answer.

```tsx
const { send, resume, pauseQuestion, status } = useAgentStream(runner);

{status === 'paused' && (
  <div>
    <div>Agent is asking: {pauseQuestion}</div>
    <button onClick={() => resume({ approved: true })}>Approve</button>
    <button onClick={() => resume({ approved: false })}>Deny</button>
  </div>
)}
```

## Typing — `StreamableRunner`

The hook accepts any object exposing the subset of `AgentRunner` / `ConditionalRunner` / custom runner it uses:

```ts
interface StreamableRunner {
  run(input: string, options?: { signal?; onEvent?; onToken? }): Promise<unknown>;
  resume?(input: unknown): Promise<unknown>;
  getNarrative?(): string[];
  getNarrativeEntries?(): unknown[];
  getSnapshot?(options?: { redact?: boolean }): unknown;
  getSpec?(): unknown;
}
```

The hook uses this structural contract. The native adapter supplies token events and final content. Optional narrative and snapshot fields require a runner that supplies them.

## License

MIT
