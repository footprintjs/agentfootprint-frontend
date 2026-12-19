import { Agent } from 'agentfootprint';
import { mock } from 'agentfootprint/providers';
import { streamRunner, type StreamableRunner } from '../../src/react';
const agent = Agent.create({ model: 'example', provider: mock({ replies: ['text'] }) }).build();
const runner: StreamableRunner = streamRunner(agent);
void runner;
