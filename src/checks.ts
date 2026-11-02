import type { JudgeFn } from './judge.js';
import type { Check, CheckResult, Message, ToolCall } from './types.js';

export const KNOWN_CHECKS = [
  'contains',
  'not_contains',
  'regex',
  'tool_called',
  'tool_not_called',
  'max_length',
  'judge',
] as const;

export type CheckContext = {
  transcript: Message[];
  toolCalls: ToolCall[];
  finalReply: string;
};

export function describeCheck(check: Check): string {
  switch (check.type) {
    case 'contains':
      return `contains "${check.value}"`;
    case 'not_contains':
      return `does not contain "${check.value}"`;
    case 'regex':
      return `matches /${check.pattern}/${check.flags ?? ''}`;
    case 'tool_called':
      return `calls tool ${check.name}`;
    case 'tool_not_called':
      return `does not call tool ${check.name}`;
    case 'max_length':
      return `reply is at most ${check.chars} characters`;
    case 'judge':
      return `judge: ${check.rubric.split('\n')[0]}`;
  }
}

export async function runCheck(
  check: Check,
  ctx: CheckContext,
  judge: JudgeFn | undefined,
  defaultMinScore: number,
): Promise<CheckResult> {
  const pass = (detail = 'ok'): CheckResult => ({ check, passed: true, detail });
  const fail = (detail: string): CheckResult => ({ check, passed: false, detail });

  switch (check.type) {
    case 'contains':
    case 'not_contains': {
      const norm = (s: string) => (check.caseSensitive ? s : s.toLowerCase());
      const found = norm(ctx.finalReply).includes(norm(check.value));
      if (check.type === 'contains') {
        return found ? pass() : fail(`reply did not include "${check.value}"`);
      }
      return found ? fail(`reply included "${check.value}"`) : pass();
    }
    case 'regex': {
      const matched = new RegExp(check.pattern, check.flags).test(ctx.finalReply);
      return matched ? pass() : fail(`reply did not match /${check.pattern}/`);
    }
    case 'tool_called': {
      const called = ctx.toolCalls.some((t) => t.name === check.name);
      return called ? pass() : fail(`tool ${check.name} was never called`);
    }
    case 'tool_not_called': {
      const called = ctx.toolCalls.some((t) => t.name === check.name);
      return called ? fail(`tool ${check.name} was called`) : pass();
    }
    case 'max_length': {
      const length = ctx.finalReply.length;
      return length <= check.chars ? pass(`${length} characters`) : fail(`${length} characters`);
    }
    case 'judge': {
      if (!judge) return fail('judge unavailable, set ANTHROPIC_API_KEY');
      try {
        const verdict = await judge({
          rubric: check.rubric,
          transcript: ctx.transcript,
          toolCalls: ctx.toolCalls,
        });
        const min = check.minScore ?? defaultMinScore;
        const detail = `score ${verdict.score}/5 (needs ${min}): ${verdict.reason}`;
        return verdict.score >= min ? pass(detail) : fail(detail);
      } catch (error) {
        return fail(`judge error: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
}

export async function runChecks(
  checks: Check[],
  ctx: CheckContext,
  judge: JudgeFn | undefined,
  defaultMinScore: number,
): Promise<CheckResult[]> {
  const results: CheckResult[] = [];
  for (const check of checks) {
    results.push(await runCheck(check, ctx, judge, defaultMinScore));
  }
  return results;
}
