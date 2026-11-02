#!/usr/bin/env node
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { createAnthropicJudge, DEFAULT_JUDGE_MODEL } from './judge.js';
import { checkRunSettings, loadConfig, loadScenarios } from './loader.js';
import { htmlReport, jsonReport, summarize, terminalReport } from './report.js';
import { runAll } from './runner.js';

const HELP = `agenttrial: test AI agents with YAML scenarios

Usage
  agenttrial run <file or folder> [options]
  agenttrial init

Options for run
  -c, --config <file>    config file (default: agenttrial.yaml)
      --tag <name>       only run scenarios with this tag
      --concurrency <n>  scenarios to run at once (default: 4)
      --runs <n>         run every scenario n times (overrides the files)
      --min-pass-rate <x>  share of runs that must pass, 0 to 1 (overrides the files)
      --json <file>      also write a JSON report
      --html <file>      also write an HTML report
      --no-cache         do not cache judge verdicts
  -h, --help             show this help

Environment
  ANTHROPIC_API_KEY        needed only for judge checks
  AGENTTRIAL_JUDGE_MODEL   override the judge model (default: ${DEFAULT_JUDGE_MODEL})
`;

const SAMPLE_CONFIG = `agent:
  type: http
  url: http://localhost:3000/chat

judge:
  minScore: 4
`;

const SAMPLE_SCENARIO = `scenarios:
  - name: greets politely
    turns:
      - Hello, who are you?
    checks:
      - type: not_contains
        value: error
      - type: max_length
        chars: 500
`;

async function init(): Promise<void> {
  if (!existsSync('agenttrial.yaml')) await writeFile('agenttrial.yaml', SAMPLE_CONFIG);
  await mkdir('scenarios', { recursive: true });
  if (!existsSync('scenarios/example.yaml')) await writeFile('scenarios/example.yaml', SAMPLE_SCENARIO);
  console.log('Created agenttrial.yaml and scenarios/example.yaml');
}

async function run(target: string, values: Record<string, any>): Promise<number> {
  const configPath = values.config ?? 'agenttrial.yaml';
  if (!existsSync(configPath)) {
    throw new Error(`config file not found: ${configPath}. Run "agenttrial init" or pass --config`);
  }
  const config = await loadConfig(configPath);
  let scenarios = await loadScenarios(target, configPath);
  if (values.tag) scenarios = scenarios.filter((s) => s.tags?.includes(values.tag));
  if (scenarios.length === 0) throw new Error('no scenarios found');

  const cliSettings: { runs?: number; minPassRate?: number } = {};
  if (values.runs !== undefined) cliSettings.runs = Number(values.runs);
  if (values['min-pass-rate'] !== undefined) cliSettings.minPassRate = Number(values['min-pass-rate']);
  checkRunSettings(cliSettings, 'command line');
  scenarios = scenarios.map((s) => ({ ...s, ...cliSettings }));

  const apiKey = process.env.ANTHROPIC_API_KEY;
  const useCache = !values['no-cache'] && config.judge.cache !== false;
  const judge = apiKey
    ? createAnthropicJudge({
        apiKey,
        model: config.judge.model ?? process.env.AGENTTRIAL_JUDGE_MODEL ?? DEFAULT_JUDGE_MODEL,
        cacheDir: useCache ? path.resolve('.agenttrial-cache') : undefined,
      })
    : undefined;

  const results = await runAll(scenarios, {
    agent: config.agent,
    judge,
    defaultMinScore: config.judge.minScore ?? 4,
    concurrency: values.concurrency ? Number(values.concurrency) : 4,
    runs: config.runs,
    minPassRate: config.minPassRate,
  });

  console.log(terminalReport(results, Boolean(process.stdout.isTTY)));
  if (values.json) await writeFile(values.json, jsonReport(results));
  if (values.html) await writeFile(values.html, htmlReport(results));
  return summarize(results).failed === 0 ? 0 : 1;
}

async function main(): Promise<number> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      config: { type: 'string', short: 'c' },
      tag: { type: 'string' },
      concurrency: { type: 'string' },
      runs: { type: 'string' },
      'min-pass-rate': { type: 'string' },
      json: { type: 'string' },
      html: { type: 'string' },
      'no-cache': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  const [command, target] = positionals;
  if (values.help || !command) {
    console.log(HELP);
    return 0;
  }
  if (command === 'init') {
    await init();
    return 0;
  }
  if (command === 'run') {
    if (!target) throw new Error('missing scenario file or folder. Example: agenttrial run scenarios/');
    return run(target, values);
  }
  throw new Error(`unknown command "${command}"`);
}

main()
  .then((code) => process.exit(code))
  .catch((error) => {
    console.error(`agenttrial: ${error instanceof Error ? error.message : String(error)}`);
    process.exit(2);
  });
