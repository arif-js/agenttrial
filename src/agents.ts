import { spawn } from 'node:child_process';
import type { AgentConfig, AgentReply, Message } from './types.js';

const DEFAULT_TIMEOUT_MS = 60_000;

export function normalizeReply(data: unknown): AgentReply {
  if (!data || typeof data !== 'object') {
    throw new Error('agent response must be a JSON object');
  }
  const { reply, toolCalls } = data as { reply?: unknown; toolCalls?: unknown };
  if (typeof reply !== 'string') {
    throw new Error('agent response must include a string "reply"');
  }
  const calls = Array.isArray(toolCalls)
    ? toolCalls
        .filter((c): c is { name: string; arguments?: Record<string, unknown> } =>
          Boolean(c) && typeof (c as { name?: unknown }).name === 'string',
        )
        .map((c) => ({ name: c.name, arguments: c.arguments }))
    : [];
  return { reply, toolCalls: calls };
}

async function callHttp(
  config: Extract<AgentConfig, { type: 'http' }>,
  messages: Message[],
): Promise<AgentReply> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    const response = await fetch(config.url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(config.headers ?? {}) },
      body: JSON.stringify({ messages }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`agent returned status ${response.status}`);
    }
    return normalizeReply(await response.json());
  } finally {
    clearTimeout(timer);
  }
}

function callCommand(
  config: Extract<AgentConfig, { type: 'command' }>,
  messages: Message[],
): Promise<AgentReply> {
  return new Promise((resolve, reject) => {
    const child = spawn(config.command, config.args ?? [], { stdio: ['pipe', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error(`agent command timed out after ${config.timeoutMs ?? DEFAULT_TIMEOUT_MS}ms`));
    }, config.timeoutMs ?? DEFAULT_TIMEOUT_MS);

    child.stdout.on('data', (chunk) => (stdout += chunk));
    child.stderr.on('data', (chunk) => (stderr += chunk));
    child.on('error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      if (code !== 0) {
        reject(new Error(`agent command exited with code ${code}: ${stderr.trim()}`));
        return;
      }
      try {
        resolve(normalizeReply(JSON.parse(stdout)));
      } catch (error) {
        reject(new Error(`agent command printed invalid output: ${(error as Error).message}`));
      }
    });
    child.stdin.write(JSON.stringify({ messages }));
    child.stdin.end();
  });
}

export function callAgent(config: AgentConfig, messages: Message[]): Promise<AgentReply> {
  return config.type === 'http' ? callHttp(config, messages) : callCommand(config, messages);
}
