import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { createAnthropicJudge, parseVerdict } from '../src/judge.js';

const input = {
  rubric: 'be helpful',
  transcript: [
    { role: 'user' as const, content: 'hi' },
    { role: 'assistant' as const, content: 'hello' },
  ],
  toolCalls: [],
};

function fakeFetch(text: string) {
  return vi.fn(async () =>
    new Response(JSON.stringify({ content: [{ type: 'text', text }] }), { status: 200 }),
  ) as unknown as typeof fetch;
}

describe('parseVerdict', () => {
  it('reads JSON wrapped in prose', () => {
    expect(parseVerdict('Sure: {"score": 5, "reason": "great"} done')).toEqual({ score: 5, reason: 'great' });
  });

  it('rejects out of range scores', () => {
    expect(() => parseVerdict('{"score": 9, "reason": "x"}')).toThrow();
  });

  it('rejects replies without JSON', () => {
    expect(() => parseVerdict('no json here')).toThrow();
  });
});

describe('createAnthropicJudge', () => {
  it('calls the API and caches the verdict', async () => {
    const fetchImpl = fakeFetch('{"score": 4, "reason": "good"}');
    const cacheDir = await mkdtemp(path.join(os.tmpdir(), 'agenttrial-'));
    const judge = createAnthropicJudge({ apiKey: 'k', cacheDir, fetchImpl });

    expect(await judge(input)).toEqual({ score: 4, reason: 'good' });
    expect(await judge(input)).toEqual({ score: 4, reason: 'good' });
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('surfaces API errors', async () => {
    const fetchImpl = vi.fn(async () => new Response('nope', { status: 401 })) as unknown as typeof fetch;
    const judge = createAnthropicJudge({ apiKey: 'bad', fetchImpl });
    await expect(judge(input)).rejects.toThrow('401');
  });
});
