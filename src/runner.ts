import { callAgent } from './agents.js';
import { runChecks } from './checks.js';
import type { JudgeFn } from './judge.js';
import type {
  AgentConfig,
  CheckResult,
  Message,
  Scenario,
  ScenarioResult,
  ToolCall,
} from './types.js';

export type RunOptions = {
  agent: AgentConfig;
  judge?: JudgeFn;
  defaultMinScore?: number;
  concurrency?: number;
  runs?: number;
  minPassRate?: number;
  onResult?: (result: ScenarioResult) => void;
};

type Attempt = {
  passed: boolean;
  durationMs: number;
  transcript: Message[];
  toolCalls: ToolCall[];
  checks: CheckResult[];
  error?: string;
};

async function runAttempt(scenario: Scenario, options: RunOptions): Promise<Attempt> {
  const started = Date.now();
  const transcript: Message[] = [];
  const toolCalls: ToolCall[] = [];

  try {
    for (const turn of scenario.turns) {
      transcript.push({ role: 'user', content: turn });
      const reply = await callAgent(options.agent, transcript);
      transcript.push({ role: 'assistant', content: reply.reply });
      toolCalls.push(...(reply.toolCalls ?? []));
    }

    const finalReply = transcript[transcript.length - 1]?.content ?? '';
    const checks = await runChecks(
      scenario.checks,
      { transcript, toolCalls, finalReply },
      options.judge,
      options.defaultMinScore ?? 4,
    );

    return {
      passed: checks.every((c) => c.passed),
      durationMs: Date.now() - started,
      transcript,
      toolCalls,
      checks,
    };
  } catch (error) {
    return {
      passed: false,
      durationMs: Date.now() - started,
      transcript,
      toolCalls,
      checks: [],
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

export async function runScenario(scenario: Scenario, options: RunOptions): Promise<ScenarioResult> {
  const runs = Math.max(1, scenario.runs ?? options.runs ?? 1);
  const minPassRate = scenario.minPassRate ?? options.minPassRate ?? 1;

  const attempts: Attempt[] = [];
  for (let i = 0; i < runs; i++) {
    attempts.push(await runAttempt(scenario, options));
  }

  const passCount = attempts.filter((a) => a.passed).length;
  const passRate = passCount / runs;
  const shown = attempts.find((a) => !a.passed) ?? attempts[0];

  return {
    name: scenario.name,
    file: scenario.file,
    passed: passRate + 1e-9 >= minPassRate,
    durationMs: attempts.reduce((sum, a) => sum + a.durationMs, 0),
    runs,
    passCount,
    passRate,
    minPassRate,
    transcript: shown.transcript,
    toolCalls: shown.toolCalls,
    checks: shown.checks,
    error: shown.error,
  };
}

export async function runAll(scenarios: Scenario[], options: RunOptions): Promise<ScenarioResult[]> {
  const results: ScenarioResult[] = new Array(scenarios.length);
  const limit = Math.max(1, options.concurrency ?? 4);
  let next = 0;

  async function worker(): Promise<void> {
    while (next < scenarios.length) {
      const index = next++;
      const result = await runScenario(scenarios[index], options);
      results[index] = result;
      options.onResult?.(result);
    }
  }

  await Promise.all(Array.from({ length: Math.min(limit, scenarios.length) }, worker));
  return results;
}
