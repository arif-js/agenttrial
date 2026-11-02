export type Message = { role: 'user' | 'assistant'; content: string };

export type ToolCall = { name: string; arguments?: Record<string, unknown> };

export type AgentReply = { reply: string; toolCalls?: ToolCall[] };

export type Check =
  | { type: 'contains'; value: string; caseSensitive?: boolean }
  | { type: 'not_contains'; value: string; caseSensitive?: boolean }
  | { type: 'regex'; pattern: string; flags?: string }
  | { type: 'tool_called'; name: string }
  | { type: 'tool_not_called'; name: string }
  | { type: 'max_length'; chars: number }
  | { type: 'judge'; rubric: string; minScore?: number };

export type AgentConfig =
  | { type: 'http'; url: string; headers?: Record<string, string>; timeoutMs?: number }
  | { type: 'command'; command: string; args?: string[]; timeoutMs?: number };

export type JudgeConfig = { model?: string; minScore?: number; cache?: boolean };

export type Config = { agent: AgentConfig; judge: JudgeConfig; runs?: number; minPassRate?: number };

export type Scenario = {
  name: string;
  description?: string;
  tags?: string[];
  turns: string[];
  checks: Check[];
  runs?: number;
  minPassRate?: number;
  file?: string;
};

export type CheckResult = { check: Check; passed: boolean; detail: string };

export type ScenarioResult = {
  name: string;
  file?: string;
  passed: boolean;
  durationMs: number;
  runs: number;
  passCount: number;
  passRate: number;
  minPassRate: number;
  transcript: Message[];
  toolCalls: ToolCall[];
  checks: CheckResult[];
  error?: string;
};
