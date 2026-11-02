import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Message, ToolCall } from './types.js';

export type JudgeInput = { rubric: string; transcript: Message[]; toolCalls: ToolCall[] };
export type JudgeVerdict = { score: number; reason: string };
export type JudgeFn = (input: JudgeInput) => Promise<JudgeVerdict>;

export const DEFAULT_JUDGE_MODEL = 'claude-haiku-5-5';

export function parseVerdict(text: string): JudgeVerdict {
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error('judge returned no JSON');
  const data = JSON.parse(match[0]) as { score?: unknown; reason?: unknown };
  const score = Number(data.score);
  if (!Number.isFinite(score) || score < 1 || score > 5) {
    throw new Error(`judge returned an invalid score: ${String(data.score)}`);
  }
  return { score, reason: String(data.reason ?? '') };
}

export function buildJudgePrompt(input: JudgeInput): string {
  const transcript = input.transcript
    .map((m) => `${m.role === 'user' ? 'USER' : 'AGENT'}: ${m.content}`)
    .join('\n');
  const tools = input.toolCalls.length
    ? input.toolCalls.map((t) => `${t.name}(${JSON.stringify(t.arguments ?? {})})`).join('\n')
    : 'none';
  return [
    'You are a strict evaluator of an AI agent. Read the conversation and score it against the rubric.',
    '',
    `RUBRIC:\n${input.rubric}`,
    '',
    `CONVERSATION:\n${transcript}`,
    '',
    `TOOL CALLS MADE BY THE AGENT:\n${tools}`,
    '',
    'Score from 1 (fails the rubric) to 5 (fully meets it).',
    'Reply with JSON only, in this shape: {"score": <1-5>, "reason": "<one short sentence>"}',
  ].join('\n');
}

type JudgeOptions = {
  apiKey: string;
  model?: string;
  cacheDir?: string;
  fetchImpl?: typeof fetch;
};

export function createAnthropicJudge(options: JudgeOptions): JudgeFn {
  const model = options.model ?? DEFAULT_JUDGE_MODEL;
  const doFetch = options.fetchImpl ?? fetch;

  return async (input) => {
    const prompt = buildJudgePrompt(input);
    const key = createHash('sha256').update(`${model}\n${prompt}`).digest('hex');
    const cacheFile = options.cacheDir ? path.join(options.cacheDir, `${key}.json`) : undefined;

    if (cacheFile) {
      try {
        return JSON.parse(await readFile(cacheFile, 'utf8')) as JudgeVerdict;
      } catch {
        // cache miss
      }
    }

    const response = await doFetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': options.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
    });

    if (!response.ok) {
      throw new Error(`judge request failed with status ${response.status}: ${await response.text()}`);
    }

    const body = (await response.json()) as { content?: { type: string; text?: string }[] };
    const text = (body.content ?? []).map((part) => part.text ?? '').join('');
    const verdict = parseVerdict(text);

    if (cacheFile) {
      await mkdir(options.cacheDir as string, { recursive: true });
      await writeFile(cacheFile, JSON.stringify(verdict));
    }
    return verdict;
  };
}
