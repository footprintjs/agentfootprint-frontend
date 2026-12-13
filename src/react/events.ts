/** The callback format consumed by this hook. Keep it independent of the runner's event registry. */
export type AgentStreamEvent =
  | { type: 'turn_start'; userMessage: string }
  | { type: 'llm_start'; iteration: number }
  | { type: 'thinking'; content: string }
  | { type: 'token'; content: string }
  | {
      type: 'llm_end';
      iteration: number;
      toolCallCount: number;
      content: string;
      model?: string;
      latencyMs: number;
    }
  | { type: 'tool_start'; toolName: string; toolCallId: string; args: Record<string, unknown> }
  | {
      type: 'tool_end';
      toolName: string;
      toolCallId: string;
      result: string;
      error?: boolean;
      latencyMs: number;
    }
  | {
      type: 'turn_end';
      content: string;
      iterations: number;
      paused?: boolean;
      reason?: 'maxIterations' | 'paused';
    }
  | { type: 'error'; phase: 'prompt' | 'llm' | 'tool' | 'message'; message: string };
