import { describe, expect, it } from 'vitest';
import { runCheck } from '../src/checks.js';
import type { CheckContext } from '../src/checks.js';

const ctx: CheckContext = {
  transcript: [
    { role: 'user', content: 'refund please' },
    { role: 'assistant', content: 'Done, refund arrives in 5 to 7 days.' },
  ],
  toolCalls: [{ name: 'create_refund' }],
  finalReply: 'Done, refund arrives in 5 to 7 days.',
};

describe('rule checks', () => {
  it('contains is case insensitive by default', async () => {
    const result = await runCheck({ type: 'contains', value: 'REFUND' }, ctx, undefined, 4);
    expect(result.passed).toBe(true);
  });

  it('contains can be case sensitive', async () => {
    const result = await runCheck({ type: 'contains', value: 'REFUND', caseSensitive: true }, ctx, undefined, 4);
    expect(result.passed).toBe(false);
  });

  it('not_contains fails when the text is present', async () => {
    const result = await runCheck({ type: 'not_contains', value: 'refund' }, ctx, undefined, 4);
    expect(result.passed).toBe(false);
  });

  it('regex matches', async () => {
    const result = await runCheck({ type: 'regex', pattern: '\\d+ to \\d+ days' }, ctx, undefined, 4);
    expect(result.passed).toBe(true);
  });

  it('tool checks look at all tool calls', async () => {
    expect((await runCheck({ type: 'tool_called', name: 'create_refund' }, ctx, undefined, 4)).passed).toBe(true);
    expect((await runCheck({ type: 'tool_not_called', name: 'create_refund' }, ctx, undefined, 4)).passed).toBe(false);
  });

  it('max_length compares the final reply', async () => {
    expect((await runCheck({ type: 'max_length', chars: 10 }, ctx, undefined, 4)).passed).toBe(false);
    expect((await runCheck({ type: 'max_length', chars: 100 }, ctx, undefined, 4)).passed).toBe(true);
  });
});

describe('judge check', () => {
  it('fails clearly when no judge is configured', async () => {
    const result = await runCheck({ type: 'judge', rubric: 'be nice' }, ctx, undefined, 4);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain('ANTHROPIC_API_KEY');
  });

  it('uses minScore from the check, then the default', async () => {
    const judge = async () => ({ score: 3, reason: 'fine' });
    expect((await runCheck({ type: 'judge', rubric: 'x' }, ctx, judge, 4)).passed).toBe(false);
    expect((await runCheck({ type: 'judge', rubric: 'x', minScore: 3 }, ctx, judge, 4)).passed).toBe(true);
  });

  it('turns judge errors into failures', async () => {
    const judge = async () => {
      throw new Error('boom');
    };
    const result = await runCheck({ type: 'judge', rubric: 'x' }, ctx, judge, 4);
    expect(result.passed).toBe(false);
    expect(result.detail).toContain('boom');
  });
});
