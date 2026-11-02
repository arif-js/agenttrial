import { readFile, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { parse } from 'yaml';
import { KNOWN_CHECKS } from './checks.js';
import type { Check, Config, Scenario } from './types.js';

export async function loadConfig(file: string): Promise<Config> {
  const raw = parse(await readFile(file, 'utf8')) as Record<string, any> | null;
  if (!raw || typeof raw !== 'object' || !raw.agent) {
    throw new Error(`${file}: missing "agent" section`);
  }
  const agent = raw.agent;
  if (agent.type === 'http') {
    if (!agent.url) throw new Error(`${file}: agent.url is required for type "http"`);
  } else if (agent.type === 'command') {
    if (!agent.command) throw new Error(`${file}: agent.command is required for type "command"`);
  } else {
    throw new Error(`${file}: agent.type must be "http" or "command"`);
  }
  checkRunSettings(raw, file);
  return { agent, judge: raw.judge ?? {}, runs: raw.runs, minPassRate: raw.minPassRate };
}

export function checkRunSettings(raw: any, where: string): void {
  if (raw.runs !== undefined && (!Number.isInteger(raw.runs) || raw.runs < 1)) {
    throw new Error(`${where}: "runs" must be a whole number of at least 1`);
  }
  if (raw.minPassRate !== undefined && (typeof raw.minPassRate !== 'number' || raw.minPassRate <= 0 || raw.minPassRate > 1)) {
    throw new Error(`${where}: "minPassRate" must be a number above 0 and up to 1`);
  }
}

async function collectFiles(target: string): Promise<string[]> {
  const info = await stat(target);
  if (info.isFile()) return [target];
  const found: string[] = [];
  for (const entry of await readdir(target, { withFileTypes: true })) {
    const full = path.join(target, entry.name);
    if (entry.isDirectory()) found.push(...(await collectFiles(full)));
    else if (/\.ya?ml$/i.test(entry.name)) found.push(full);
  }
  return found.sort();
}

function validateCheck(check: any, where: string): Check {
  if (!check || typeof check !== 'object' || !KNOWN_CHECKS.includes(check.type)) {
    throw new Error(`${where}: unknown check type "${check?.type}". Use one of ${KNOWN_CHECKS.join(', ')}`);
  }
  const need = (field: string, kind: string) => {
    if (typeof check[field] !== kind) throw new Error(`${where}: check "${check.type}" needs ${field} (${kind})`);
  };
  if (check.type === 'contains' || check.type === 'not_contains') need('value', 'string');
  if (check.type === 'regex') need('pattern', 'string');
  if (check.type === 'tool_called' || check.type === 'tool_not_called') need('name', 'string');
  if (check.type === 'max_length') need('chars', 'number');
  if (check.type === 'judge') need('rubric', 'string');
  return check as Check;
}

function validateScenario(raw: any, file: string, index: number): Scenario {
  const where = `${file}: scenario #${index + 1}`;
  if (!raw || typeof raw.name !== 'string') throw new Error(`${where}: "name" is required`);
  if (!Array.isArray(raw.turns) || raw.turns.length === 0 || raw.turns.some((t: unknown) => typeof t !== 'string')) {
    throw new Error(`${where} (${raw.name}): "turns" must be a non empty list of strings`);
  }
  if (!Array.isArray(raw.checks) || raw.checks.length === 0) {
    throw new Error(`${where} (${raw.name}): "checks" must be a non empty list`);
  }
  checkRunSettings(raw, `${where} (${raw.name})`);
  return {
    name: raw.name,
    description: raw.description,
    tags: Array.isArray(raw.tags) ? raw.tags : undefined,
    turns: raw.turns,
    checks: raw.checks.map((c: unknown) => validateCheck(c, `${where} (${raw.name})`)),
    runs: raw.runs,
    minPassRate: raw.minPassRate,
    file,
  };
}

export async function loadScenarios(target: string, skipFile?: string): Promise<Scenario[]> {
  const explicitFile = (await stat(target)).isFile();
  const skip = skipFile ? path.resolve(skipFile) : undefined;
  const scenarios: Scenario[] = [];

  for (const file of await collectFiles(target)) {
    if (skip && path.resolve(file) === skip) continue;
    const raw = parse(await readFile(file, 'utf8')) as { scenarios?: unknown[] } | null;
    if (!raw || !Array.isArray(raw.scenarios)) {
      if (explicitFile) throw new Error(`${file}: expected a top level "scenarios" list`);
      continue;
    }
    raw.scenarios.forEach((s, i) => scenarios.push(validateScenario(s, file, i)));
  }
  return scenarios;
}
