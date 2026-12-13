import { describe, expect, it, vi } from 'vitest';
import { Agent } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { streamRunner, type TokenRunner } from '../../src/react';

describe('agent token bridge', () => {
  it('uses native events and a string result from the installed runner', async () => {
    const agent = Agent.create({
      model: 'example',
      provider: mock({ replies: ['Hello', 'Again'] }),
    }).build();
    const bridge = streamRunner(agent);
    const onEvent = vi.fn();
    expect(await bridge.run('First', { onEvent })).toEqual({ content: 'Hello' });
    expect(await bridge.run('Second')).toEqual({ content: 'Again' });
    expect(onEvent.mock.calls).toEqual([[{ type: 'token', content: 'Hello' }]]);
  });

  it('uses the exact checkpoint once and discards private pause data', async () => {
    const checkpoint = {};
    const detach = vi.fn();
    const resume = vi.fn(async () => 'done');
    const bridge = streamRunner({
      on: () => detach,
      run: async () => ({
        paused: true,
        checkpoint,
        pauseData: { question: 'Continue?', private: 'unshared' },
      }),
      resume,
    });
    expect(await bridge.run('pause')).toEqual({
      content: '',
      paused: true,
      pauseData: { question: 'Continue?' },
    });
    expect(await bridge.resume!(false)).toEqual({ content: 'done' });
    expect(resume.mock.calls[0]).toEqual([checkpoint, false, undefined]);
    await expect(bridge.resume!(false)).rejects.toThrow('No turn');
    expect(detach).toHaveBeenCalledTimes(2);
  });

  it('drops cancelled tokens and removes the listener after a late reply', async () => {
    const controller = new AbortController();
    const onEvent = vi.fn();
    const detach = vi.fn();
    let publish: Parameters<TokenRunner<unknown>['on']>[1];
    const bridge = streamRunner({
      on: (_, listener) => {
        publish = listener;
        return detach;
      },
      run: async (_, options) => {
        expect(options?.env.signal).toBe(controller.signal);
        controller.abort();
        publish({ payload: { content: 'late' } });
        return 'late';
      },
      resume: async () => 'unused',
    });
    await expect(bridge.run('ask', { signal: controller.signal, onEvent })).rejects.toThrow();
    expect(onEvent).not.toHaveBeenCalled();
    expect(detach).toHaveBeenCalledOnce();
  });

  it('prevents overlapping reads and removes the listener when a run fails', async () => {
    const detach = vi.fn();
    const bridge = streamRunner({
      on: () => detach,
      run: async () => {
        throw Error('refused');
      },
      resume: async () => 'unused',
    });
    const first = bridge.run('ask');
    await expect(bridge.run('other')).rejects.toThrow('active turn');
    await expect(first).rejects.toThrow('refused');
    expect(detach).toHaveBeenCalledOnce();
  });
});

it('does not let a reset conversation answer an earlier checkpoint', async () => {
  const resume = vi.fn(async () => 'unexpected');
  const bridge = streamRunner({
    on: () => () => {},
    run: async () => ({ paused: true, checkpoint: {}, pauseData: null }),
    resume,
  });
  expect(await bridge.run('pause')).toEqual({ content: '', paused: true });
  bridge.clearPending?.();
  await expect(bridge.resume!(true)).rejects.toThrow('No turn');
  expect(resume).not.toHaveBeenCalled();
});
