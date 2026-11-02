# agenttrial

Test your AI agent the way you test code. Write conversations in YAML, run them against your agent, and fail the build when behaviour breaks.

![agenttrial running its offline demo](assets/demo.gif)

agenttrial runs on your machine or in CI. There is no server and no account. Rule checks cost nothing. Judge checks call the Anthropic API with your own key.

## Quick start

```bash
npm install
npm run demo
```

The demo runs three scenarios against a tiny rule based agent in `examples/demo-agent.mjs`, so it works with no API key.

To try agenttrial against a real LLM-backed agent, this repo also includes a fictional sales-support agent. It uses Anthropic to write replies, but its order data and refund tool are local mock data; it cannot issue a real refund. Set your Anthropic API key and run:

```bash
export ANTHROPIC_API_KEY=your-key
npm run dev -- run examples/ai-support.yaml --config examples/ai-support-agenttrial.yaml
```

This makes real Anthropic API requests and may incur API charges. Set `AGENTTRIAL_AGENT_MODEL` to choose a different Anthropic model. The offline `npm run demo` does not use a model or API key.

To use it on your own agent:

```bash
npx agenttrial init
```

Edit `agenttrial.yaml` to point at your agent, write scenarios in `scenarios/`, then:

```bash
npx agenttrial run scenarios/
```

## Connect your agent

HTTP agent. agenttrial sends `POST` with `{"messages": [{"role": "user", "content": "..."}]}` and expects `{"reply": "...", "toolCalls": [{"name": "..."}]}` back.

```yaml
agent:
  type: http
  url: http://localhost:3000/chat
  headers:
    authorization: Bearer your-token
```

Command agent. agenttrial starts the process, writes the same JSON to stdin, and reads the reply JSON from stdout.

```yaml
agent:
  type: command
  command: python
  args: [my_agent.py]
```

`toolCalls` is optional. Include it if you want tool checks.

## Write scenarios

```yaml
scenarios:
  - name: refund request starts a refund
    tags: [refunds]
    turns:
      - I want a refund for my last order
    checks:
      - type: contains
        value: refund
      - type: tool_called
        name: create_refund
```

Every turn is a user message. The full conversation so far is sent each time, so multi turn scenarios work. Checks run after the last turn.

| Check | What it does |
| --- | --- |
| `contains` / `not_contains` | Looks for text in the final reply. Case insensitive unless `caseSensitive: true`. |
| `regex` | Final reply matches `pattern` (optional `flags`). |
| `tool_called` / `tool_not_called` | Looks at tool calls from the whole conversation. |
| `max_length` | Final reply has at most `chars` characters. |
| `judge` | An LLM scores the conversation from 1 to 5 against your `rubric`. Passes at `minScore` (default 4). |

## Repeat runs and pass rate

Agents are not deterministic, so one pass proves little. Run a scenario several times and require a share of the runs to pass:

```yaml
scenarios:
  - name: handles a typo in the order number
    runs: 5
    minPassRate: 0.8
    turns:
      - wheres my ordr 1001
    checks:
      - type: tool_called
        name: lookup_order
```

`runs` defaults to 1 and `minPassRate` defaults to 1, which means every run must pass. You can set both on a scenario, or as defaults at the top of `agenttrial.yaml`. A scenario value beats the config value, and the command line beats both:

```bash
npx agenttrial run scenarios/ --runs 10 --min-pass-rate 0.8
```

The report shows `4/5 runs, 80%` for each repeated scenario. When some runs failed, the check details shown are from the first failed run. Runs of one scenario happen one after another, and different scenarios still run in parallel.

Judge checks multiply with runs, so five runs means five judge calls per judge check. Keep `runs` low for expensive scenarios.

## Judge checks

Set `ANTHROPIC_API_KEY` and add a `judge` check. Verdicts are cached in `.agenttrial-cache`, so unchanged scenarios cost nothing on the next run. Choose the model with `judge.model` in the config or `AGENTTRIAL_JUDGE_MODEL`.

## Options

```
agenttrial run <file or folder>
  -c, --config <file>    config file (default: agenttrial.yaml)
      --tag <name>       only run scenarios with this tag
      --concurrency <n>  scenarios at once (default 4)
      --runs <n>         run each scenario n times
      --min-pass-rate <x>  share of runs that must pass, 0 to 1
      --json <file>      write a JSON report
      --html <file>      write an HTML report
      --no-cache         skip the judge cache
```

Exit code is 0 when everything passes, 1 when a scenario fails, and 2 for setup errors.

## Use it in GitHub Actions

```yaml
name: agent tests
on: [pull_request]
jobs:
  agenttrial:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
      - run: npm ci
      - run: npx agenttrial run scenarios/ --html agenttrial-report.html
        env:
          ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}
```

## Use as a library

```ts
import { loadConfig, loadScenarios, runAll, terminalReport } from 'agenttrial';

const config = await loadConfig('agenttrial.yaml');
const scenarios = await loadScenarios('scenarios/', 'agenttrial.yaml');
const results = await runAll(scenarios, { agent: config.agent });
console.log(terminalReport(results));
```

## Roadmap

- Extra judge providers
- Checks on tool call arguments
- Snapshot of a good run to compare later runs against

## Working with coding agents

This repo includes `AGENTS.md` and `CLAUDE.md` with the rules for changing the code, plus two skills in `.claude/skills/`: `agenttrial-dev` for changes to agenttrial itself and `agenttrial-scenarios` for writing scenarios for your own agent. Copy the scenarios skill into your own repo if you want your coding agent to write good tests for you.

## License

MIT
