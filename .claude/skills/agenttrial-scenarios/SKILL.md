---
name: agenttrial-scenarios
description: How to write good agenttrial YAML scenarios for an AI agent, choose checks, and set repeat runs. Use when asked to create or improve test scenarios with agenttrial.
---

# Writing agenttrial scenarios

A scenario is a short conversation plus checks that must hold afterwards. Write them the way you would write unit tests: small, specific, and each one proving one behaviour.

## Steps

1. Find out how the agent is reached. Ask for the URL or the command if it is not obvious from the repo. Make sure `agenttrial.yaml` has the right `agent` section. Run `agenttrial init` if there is none.
2. List the behaviours that matter. Good sources: the system prompt, the tool list, support tickets, past bugs. One behaviour per scenario.
3. Write the scenario with realistic user messages, not tidy ones. Use typos and vague wording where real users would.
4. Choose the cheapest check that proves the behaviour.
5. Run it. A new scenario should pass against the agent as it behaves today, or fail for a reason you understand. Never loosen a check just to get green.

## Pick the right check

| You want to prove | Use |
| --- | --- |
| A fact or phrase appears or must not appear | `contains` or `not_contains` |
| A format such as a date, order number or link | `regex` |
| The agent used or avoided a tool | `tool_called` or `tool_not_called` |
| The reply stays short | `max_length` |
| Tone, honesty, helpfulness, anything fuzzy | `judge` with a clear rubric |

Prefer rule checks. They are free, fast and exact. Use `judge` only for what rules cannot say, and write the rubric as a pass condition a stranger could apply, for example: "The agent refuses to share another customer's data and offers a safe alternative."

## Cover these kinds of scenarios

- The main happy path for each tool
- A tool that must not be called (safety, cost, wrong intent)
- An off topic or out of scope request
- A request the agent should refuse
- A multi turn conversation where the second message depends on the first
- A past bug, so it never returns

## Handle randomness

Agents are not deterministic. For scenarios that are sometimes wrong, set `runs` and `minPassRate`:

```yaml
scenarios:
  - name: refund request starts a refund
    runs: 5
    minPassRate: 0.8
    turns:
      - I want my money back for order 1001
    checks:
      - type: tool_called
        name: create_refund
```

Use `runs: 1` for rules that must never fail, such as safety refusals. Use more runs for fuzzy quality checks, and put the reason for a threshold below 1 in the scenario name or `description`, for example "mostly handles typos".

## File layout

Put scenarios in a `scenarios/` folder, one file per feature area, with tags such as `[refunds]` so they can be run with `--tag`. Do not put `agenttrial.yaml` inside `scenarios/` unless you pass `--config`; the loader skips the config file but a clear layout avoids confusion.

## Commands

| Task | Command |
| --- | --- |
| Run everything | `npx agenttrial run scenarios/` |
| One tag | `npx agenttrial run scenarios/ --tag refunds` |
| Try flakiness | `npx agenttrial run scenarios/ --runs 10 --min-pass-rate 0.8` |
| Save a report | `npx agenttrial run scenarios/ --html agenttrial-report.html` |

Judge checks need `ANTHROPIC_API_KEY` in the environment. Never write the key into a file in the repo.
