# agenttrial

Test your AI agent's behavior with conversations written in YAML.

![agenttrial running its offline demo](https://unpkg.com/agenttrial/assets/demo.gif)

**agenttrial is a test runner, not an AI agent or a production proxy.** It sends test messages to your existing agent, checks its replies and reported tool calls, then shows what passed or failed. Your real customers do not go through agenttrial.

It runs locally or in CI. There is no hosted service or account. Basic checks run without an API key; optional judge checks use the Anthropic API and your key.

## Install

Install globally:
```bash
npm install --global agenttrial
agenttrial init
```

Or run it without a global install:

```bash
npx agenttrial init
npx agenttrial run scenarios/
```

`init` creates `agenttrial.yaml` and a starter scenario. Point the config at your agent, add scenarios, then run them while your agent is available locally or in staging. You need Node.js 20 or newer.

## Try the offline demo

To try agenttrial without connecting your own agent, clone this repository and run the bundled demo:

```bash
git clone https://github.com/arif-js/agenttrial.git
cd agenttrial
npm ci
npm run demo
```

This runs three example conversations against a tiny, local rule-based agent. It needs no API key and makes no network requests.

## Test your own agent

1. Start your agent locally or in a safe staging environment. It must accept HTTP requests or run as a command-line process.
2. Edit the generated `agenttrial.yaml` to point to your agent.
3. Add test conversations and expected behavior in `scenarios/`.
4. With your agent running, run `npx agenttrial run scenarios/` (or `agenttrial run scenarios/` if installed globally).

agenttrial sends the test conversations to the configured agent and reports which expectations passed or failed. It only tests the endpoint or command you configure; use mock or staging data for actions such as refunds.

## Optional: try a model-backed example

This repo also includes a fictional sales-support agent. Anthropic generates its replies, while order lookup and refunds use local mock data only. It cannot issue a real refund. This example makes real Anthropic API requests and may incur charges:

```bash
export ANTHROPIC_API_KEY=your-key
npm run dev -- run examples/ai-support.yaml --config examples/ai-support-agenttrial.yaml
```

Set `AGENTTRIAL_AGENT_MODEL` to choose a different Anthropic model. You do not need an API key to use agenttrial's regular rule checks or run the offline demo.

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
