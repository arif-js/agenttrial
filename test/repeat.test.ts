import { mkdtemp, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadScenarios } from '../src/loader.js';
import { rateLabel, terminalReport } from '../src/report.js';
import { runScenario } from '../src/runner.js';
import type { AgentConfig, Scenario } from '../src/types.js';

const flakyCode = [
  "const fs = require('fs');",
  'const file = process.argv[1];',
  'let n = 0;',
  "try { n = Number(fs.readFileSync(file, 'utf8')); } catch {}",
  'fs.writeFileSync(file, String(n + 1));',
  "process.stdin.on('data', () => {});",
  "process.stdin.on('end', () => {",
  "  process.stdout.write(JSON.stringify({ reply: n % 2 === 0 ? 'good' : 'bad' }));",
  '});',
].join('\n');

async function flakyAgent(): Promise<AgentConfig> {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'agenttrial-'));
  return {
    type: 'command',
    command: process.execPath,
    args: ['-e', flakyCode, path.join(dir, 'counter.txt')],
  };
}

const scenario: Scenario = {
  name: 'flaky',
  turns: ['hi'],
  checks: [{ type: 'contains', value: 'good' }],
};

describe('repeat runs', () => {
  it('counts passes across runs and applies minPassRate', async () => {
    const lenient = await runScenario({ ...scenario, runs: 4, minPassRate: 0.5 }, { agent: await flakyAgent() });
    expect(lenient.runs).toBe(4);
    expect(lenient.passCount).toBe(2);
    expect(lenient.passRate).toBe(0.5);
    expect(lenient.passed).toBe(true);

    const strict = await runScenario({ ...scenario, runs: 4, minPassRate: 0.75 }, { agent: await flakyAgent() });
    expect(strict.passed).toBe(false);
  });

  it('defaults to one run that must pass', async () => {
    const result = await runScenario(scenario, { agent: await flakyAgent() });
    expect(result.runs).toBe(1);
    expect(result.passed).toBe(true);
  });

  it('scenario settings beat the option defaults', async () => {
    const result = await runScenario(
      { ...scenario, runs: 2, minPassRate: 0.5 },
      { agent: await flakyAgent(), runs: 6, minPassRate: 1 },
    );
    expect(result.runs).toBe(2);
    expect(result.passed).toBe(true);
  });

  it('shows the first failed run in the result', async () => {
    const result = await runScenario({ ...scenario, runs: 2, minPassRate: 0.5 }, { agent: await flakyAgent() });
    expect(result.transcript[1].content).toBe('bad');
    expect(result.checks[0].passed).toBe(false);
  });

  it('adds the pass rate to the report only when runs > 1', async () => {
    const many = await runScenario({ ...scenario, runs: 2, minPassRate: 0.5 }, { agent: await flakyAgent() });
    expect(rateLabel(many)).toContain('1/2 runs, 50% (needs 50%)');
    expect(terminalReport([many], false)).toContain('first failed run');

    const one = await runScenario(scenario, { agent: await flakyAgent() });
    expect(rateLabel(one)).toBe('');
  });

  it('rejects bad run settings in YAML', async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agenttrial-'));
    const file = path.join(dir, 's.yaml');
    await writeFile(file, 'scenarios:\n  - name: x\n    runs: 0\n    turns: [hi]\n    checks:\n      - type: contains\n        value: a\n');
    await expect(loadScenarios(file)).rejects.toThrow('"runs" must be a whole number');

    await writeFile(file, 'scenarios:\n  - name: x\n    minPassRate: 2\n    turns: [hi]\n    checks:\n      - type: contains\n        value: a\n');
    await expect(loadScenarios(file)).rejects.toThrow('"minPassRate"');
  });
});
