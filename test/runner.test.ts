import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { loadConfig, loadScenarios } from '../src/loader.js';
import { runAll, runScenario } from '../src/runner.js';
import type { AgentConfig } from '../src/types.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const agent: AgentConfig = {
  type: 'command',
  command: process.execPath,
  args: [path.join(root, 'examples', 'demo-agent.mjs')],
};

describe('runner', () => {
  it('runs the bundled example scenarios against the demo agent', async () => {
    const config = await loadConfig(path.join(root, 'examples', 'agenttrial.yaml'));
    expect(config.agent.type).toBe('command');

    const scenarios = await loadScenarios(path.join(root, 'examples', 'basic.yaml'));
    expect(scenarios).toHaveLength(3);

    const results = await runAll(scenarios, { agent, concurrency: 2 });
    expect(results.map((r) => r.passed)).toEqual([true, true, true]);
    expect(results[0].toolCalls[0].name).toBe('create_refund');
  });

  it('keeps result order and reports failing checks', async () => {
    const results = await runAll(
      [
        { name: 'a', turns: ['refund'], checks: [{ type: 'contains', value: 'zzz' }] },
        { name: 'b', turns: ['refund'], checks: [{ type: 'contains', value: 'refund' }] },
      ],
      { agent },
    );
    expect(results.map((r) => [r.name, r.passed])).toEqual([
      ['a', false],
      ['b', true],
    ]);
    expect(results[0].checks[0].detail).toContain('zzz');
  });

  it('turns agent failures into a failed result with an error', async () => {
    const broken: AgentConfig = { type: 'command', command: process.execPath, args: ['-e', 'process.exit(3)'] };
    const result = await runScenario(
      { name: 'broken', turns: ['hi'], checks: [{ type: 'contains', value: 'x' }] },
      { agent: broken },
    );
    expect(result.passed).toBe(false);
    expect(result.error).toContain('exited with code 3');
  });

  it('sends the whole conversation on later turns', async () => {
    const result = await runScenario(
      { name: 'multi', turns: ['hello', 'refund'], checks: [{ type: 'tool_called', name: 'create_refund' }] },
      { agent },
    );
    expect(result.passed).toBe(true);
    expect(result.transcript).toHaveLength(4);
  });
});

describe('loader', () => {
  it('rejects unknown check types with a helpful message', async () => {
    const { writeFile, mkdtemp } = await import('node:fs/promises');
    const os = await import('node:os');
    const dir = await mkdtemp(path.join(os.tmpdir(), 'agenttrial-'));
    const file = path.join(dir, 'bad.yaml');
    await writeFile(file, 'scenarios:\n  - name: x\n    turns: [hi]\n    checks:\n      - type: nope\n');
    await expect(loadScenarios(file)).rejects.toThrow('unknown check type "nope"');
  });
});
