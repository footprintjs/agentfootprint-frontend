/** @vitest-environment jsdom */
import { expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { Agent, type LLMChunk } from 'agentfootprint';
import { type AgentStreamEvent, streamRunner, useAgentStream } from '../../src/react';

let opens = 0;
const agent = Agent.create({
  model: 'mock',
  maxIterations: 2,
  provider: {
    name: 'offline',
    async complete() {
      throw new Error('expected streaming');
    },
    async *stream(): AsyncGenerator<LLMChunk> {
      opens++;
      yield { tokenIndex: 0, content: 'Hi', done: false };
      yield { tokenIndex: 1, content: '!', done: false };
      yield {
        tokenIndex: 2,
        content: '',
        done: true,
        response: {
          content: 'Hi!',
          toolCalls: [],
          usage: { input: 8, output: 4 },
          stopReason: 'stop',
        },
      };
    },
  },
}).build();

const runner = streamRunner(agent);

it('renders ordered events from the installed Agent through the React adapter', async () => {
  const seen: string[] = [];
  const { result, unmount } = renderHook(() =>
    useAgentStream(runner, {
      onEvent: (e) => {
        if (e.type === 'token') seen.push(e.content);
      },
    }),
  );
  try {
    await act(async () => {
      await result.current.send('greet');
    });
    expect(result.current.error).toBeNull();
    expect(result.current.status).toBe('done');
    expect(result.current.lastResult?.content).toBe('Hi!');
    expect(result.current.streaming).toBe('');
    expect(result.current.events).toEqual([
      { type: 'token', content: 'Hi' },
      { type: 'token', content: '!' },
    ]);
    expect(seen).toEqual(['Hi', '!']);
    expect(opens).toBe(1);
    await agent.run('separate turn');
    expect(seen).toEqual(['Hi', '!']);
    expect(opens).toBe(2);
  } finally {
    unmount();
  }
});

it('ignores a settled callback during a later turn', async () => {
  const seen: AgentStreamEvent[] = [];
  const sends: Array<(event: AgentStreamEvent) => void> = [];
  let finish!: () => void;
  const pending = new Promise<void>((resolve) => {
    finish = resolve;
  });
  const { result } = renderHook(() =>
    useAgentStream(
      {
        async run(text, callbacks) {
          sends.push(callbacks!.onEvent!);
          if (text === 'second') await pending;
          return { content: text };
        },
      },
      { onEvent: (event) => seen.push(event) },
    ),
  );
  await act(async () => {
    await result.current.send('first');
  });
  let turn!: Promise<void>;
  act(() => {
    turn = result.current.send('second');
  });
  act(() => {
    sends[0]({ type: 'token', content: 'old' });
    sends[1]({ type: 'token', content: 'current' });
  });
  expect(result.current.streaming).toBe('current');
  expect(result.current.events).toEqual([{ type: 'token', content: 'current' }]);
  expect(seen).toEqual(result.current.events);
  await act(async () => {
    finish();
    await turn;
  });
});
