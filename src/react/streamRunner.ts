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
}

type Listeners = Parameters<StreamableRunner['run']>[1];

/** Convert token envelopes and string results without forwarding raw events or checkpoints to React. */
export function streamRunner<C>(agent: TokenRunner<C>): StreamableRunner {
  let pending: Pause<C> | undefined;
  let running = false;

  async function turn(
    invoke: (options?: TurnOptions) => Promise<string | Pause<C>>,
    listeners?: Listeners,
  ): Promise<AgentTurnResult> {
    if (running) throw new Error('The agent already has an active turn.');
    running = true;
    pending = undefined;
    let detach: (() => void) | undefined;
    try {
      detach = agent.on('agentfootprint.stream.token', ({ payload }) => {
        if (!listeners?.signal?.aborted)
          listeners?.onEvent?.({ type: 'token', content: payload.content });
      });
      const signal = listeners?.signal;
      signal?.throwIfAborted();
      const result = await invoke(signal ? { env: { signal } } : undefined);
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
      running = false;
      detach?.();
    }
  }

  return {
    clearPending() {
      pending = undefined;
    },
    run: (text, listeners) => turn((options) => agent.run(text, options), listeners),
    async resume(answer, listeners) {
      if (!pending) throw new Error('No turn is awaiting input.');
      const { checkpoint } = pending;
      return turn((options) => agent.resume(checkpoint, answer, options), listeners);
    },
  };
}
