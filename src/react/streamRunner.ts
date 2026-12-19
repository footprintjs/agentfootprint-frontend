import type { AgentTurnResult, StreamableRunner } from './useAgentStream';

interface TurnOptions {
  env: { signal: AbortSignal };
}
interface Pause<C> {
  readonly paused: true;
  readonly checkpoint: C;
  readonly pauseData: unknown;
}
interface Token {
  readonly payload: { readonly content: string };
}

/** Supply one dedicated agent per hook. A runner-wide listener cannot isolate unrelated runs. */
export interface TokenRunner<C> {
  on(name: 'agentfootprint.stream.token', listener: (token: Token) => void): () => void;
  run(input: string, options?: TurnOptions): Promise<string | Pause<C>>;
  resume(checkpoint: C, answer: unknown, options?: TurnOptions): Promise<string | Pause<C>>;
  abandonPause(): Promise<unknown>;
}

type Listeners = Parameters<StreamableRunner['run']>[1];

/** Convert token envelopes and string results without forwarding raw events or checkpoints to React. */
export function streamRunner<C>(agent: TokenRunner<C>): StreamableRunner {
  let pending: Pause<C> | undefined;
  let active: Promise<void> | undefined;
  let release: Promise<void> | undefined;

  // Reset retires the local handle immediately, but the native owner may still
  // be settling. It must finish releasing its tool resources before the next run.
  function clearPending(): Promise<void> {
    pending = undefined;
    return release ??= Promise.resolve(active)
      .then(async () => { await agent.abandonPause(); })
      .finally(() => { release = undefined; });
  }

  async function turn(
    invoke: (options?: TurnOptions) => Promise<string | Pause<C>>,
    listeners?: Listeners,
  ): Promise<AgentTurnResult> {
    if (release) await release;
    if (active) throw new Error('The agent already has an active turn.');
    let finish!: () => void;
    const turnDone = new Promise<void>((resolve) => { finish = resolve; });
    active = turnDone;
    let detach: (() => void) | undefined;
    try {
      detach = agent.on('agentfootprint.stream.token', ({ payload }) => {
        if (active === turnDone && !release && !listeners?.signal?.aborted)
          listeners?.onEvent?.({ type: 'token', content: payload.content });
      });
      const signal = listeners?.signal;
      signal?.throwIfAborted();
      const result = await invoke(signal ? { env: { signal } } : undefined);
      if (release) throw new Error('The turn was reset.');
      if (signal?.aborted && typeof result !== 'string') await agent.abandonPause();
      signal?.throwIfAborted();
      if (typeof result === 'string') return { content: result };
      pending = result;
      const data = result.pauseData;
      const question =
        data && typeof data === 'object' && 'question' in data ? data.question : undefined;
      return {
        content: '',
        paused: true,
        ...(typeof question === 'string' && { pauseData: { question } }),
      };
    } finally {
      try {
        detach?.();
      } finally {
        active = undefined;
        finish();
      }
    }
  }

  return {
    clearPending,
    awaitingInput: () => pending !== undefined,
    async run(text, listeners) {
      if (pending) throw new Error('Answer the pending question or reset before sending another message.');
      return turn((options) => agent.run(text, options), listeners);
    },
    async resume(answer, listeners) {
      if (!pending) throw new Error('No turn is awaiting input.');
      const { checkpoint } = pending;
      return turn((options) => {
        // Native resume may consume the answer before rejecting. Never replay
        // a checkpoint after handoff. Cancellation before handoff retains it.
        pending = undefined;
        return agent.resume(checkpoint, answer, options);
      }, listeners);
    },
  };
}
