import { Agent, askHuman, defineTool } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { describe, expect, it, vi } from 'vitest';
import { streamRunner } from '../../src/react';

function asking() {
  const closed = vi.fn();
  const agent = Agent.create({
    provider: mock({
      replies: [{ toolCalls: [{ id: 'held', name: 'ask', args: {} }] }, 'done', 'next'],
    }),
    model: 'example',
  })
    .tool(defineTool({
      name: 'ask',
      description: 'Ask before continuing',
      inputSchema: { type: 'object' },
      execute: (_, ctx) => {
        ctx.onTeardown!(() => { closed(); }, { scope: 'run' });
        return askHuman({ question: 'Continue?' });
      },
    }))
    .build();
  return { runner: streamRunner(agent), closed };
}

describe('native checkpoint ownership', () => {
  it.each(['new message', 'pre-aborted resume'])('retains the question after %s', async (mode) => {
    const { runner, closed } = asking();
    expect(await runner.run('start')).toEqual({
      content: '', paused: true, pauseData: { question: 'Continue?' },
    });
    if (mode === 'new message') {
      await expect(runner.run('other')).rejects.toThrow();
    } else {
      await expect(runner.resume!('yes', { signal: AbortSignal.abort() })).rejects.toThrow();
    }
    expect(closed).not.toHaveBeenCalled();
    expect(await runner.resume!('yes')).toEqual({ content: 'done' });
    expect(closed).toHaveBeenCalledOnce();
    await expect(runner.resume!('again')).rejects.toThrow('No turn');
    expect(await runner.run('fresh')).toEqual({ content: 'next' });
  });

  it('abandons the exact native pause before admitting an immediate fresh turn', async () => {
    const { runner, closed } = asking();
    await runner.run('start');
    const release = runner.clearPending!();
    const fresh = runner.run('fresh');
    await release;
    expect(closed).toHaveBeenCalledOnce();
    expect(await fresh).toEqual({ content: 'done' });
    await expect(runner.resume!('old')).rejects.toThrow('No turn');
  });

  it('waits for a pause arriving after reset and releases its native resources once', async () => {
    const { runner, closed } = asking();
    const retired = runner.run('start');
    const first = runner.clearPending!();
    const second = runner.clearPending!();
    const next = runner.run('fresh');
    await expect(retired).rejects.toThrow('reset');
    await Promise.all([first, second]);
    expect(closed).toHaveBeenCalledOnce();
    expect(await next).toEqual({ content: 'done' });
    expect(runner.awaitingInput?.()).toBe(false);
  });
});
