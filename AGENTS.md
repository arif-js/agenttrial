# AGENTS.md

<!-- agent-protocol:start -->
> **Agent protocol (Apps for All).** Before any change, read in order: `../../../../AGENTS.md` (portfolio rules and session protocol), `../../../AGENTS.md` and `../../../STATUS.md` (lifecycle row: **agenttrial**), this file, then `STATUS.md` in this folder (working state). Before you finish: run the checks in this file, add a session log entry to `STATUS.md`, and update the workspace `STATUS.md` row if a version, track, deploy or publish fact changed.
<!-- agent-protocol:end -->

Instructions for coding agents working on this repo. Read this before changing anything.

## What this project is

agenttrial is a CLI and library that tests AI agents. People write conversations in YAML, agenttrial replays them against their agent, and rule checks plus an optional LLM judge decide pass or fail.

The core promise: it runs on the user's machine or in their CI. There is no server, no database, no account and no hosted service. Do not add any of these. If a feature seems to need one, stop and ask the maintainer.

## Commands

| Task | Command |
| --- | --- |
| Install | `npm install` |
| Build to `dist/` | `npm run build` |
| Run all tests | `npm test` |
| Run the CLI from source | `npm run dev -- run examples/basic.yaml --config examples/agenttrial.yaml` |
| Quick end to end demo | `npm run demo` |

Always run `npm run build` and `npm test` before saying work is done. Both must pass with no errors.

## Layout

| Path | Purpose |
| --- | --- |
| `src/types.ts` | Shared types for checks, scenarios, config and results |
| `src/loader.ts` | Reads and validates YAML config and scenarios |
| `src/agents.ts` | Talks to the user's agent over HTTP or a command |
| `src/checks.ts` | Rule checks and the judge check |
| `src/judge.ts` | Anthropic API judge with an on disk cache |
| `src/runner.ts` | Runs turns, repeat runs and concurrency |
| `src/report.ts` | Terminal, JSON and HTML reports |
| `src/cli.ts` | Argument parsing and exit codes |
| `src/index.ts` | Public library exports |
| `examples/` | Demo agent and sample scenarios that must always pass offline |
| `test/` | Vitest tests |

## Rules

1. TypeScript, ESM, strict mode. Relative imports end in `.js`, for example `import { x } from './checks.js'`.
2. Keep dependencies minimal. The only runtime dependency is `yaml`. Adding another needs a clear reason in the pull request.
3. Tests never call the real Anthropic API or any network. Use the `fetchImpl` option of `createAnthropicJudge` or a fake `JudgeFn`.
4. Tests for agents use the demo agent in `examples/demo-agent.mjs` or a small `node -e` script. Do not depend on a running server.
5. Every new behaviour needs a test. Every user facing change needs a README update in the same change.
6. Exit codes are part of the public contract: 0 all passed, 1 a scenario failed, 2 setup or usage error. Do not change them.
7. Never print or log `ANTHROPIC_API_KEY`, and never write it to a report or cache file.
8. Judge verdicts must stay cacheable. If you change the judge prompt, the cache key already changes because it hashes the prompt.
9. Write code that explains itself through names. Add a comment only when the reason for something is not obvious.
10. Keep error messages actionable: say what is wrong and what to do next.
11. Do not rename the package, the `agenttrial` command or the `agenttrial.yaml` config file without asking.

## Definition of done

- `npm run build` passes
- `npm test` passes
- `npm run demo` still passes all three scenarios
- README, the CLI help text and `examples/` match the new behaviour
- No leftover debug output or unused files

## Common tasks

Adding a new check type, adding a CLI flag and cutting a release are written step by step in `.claude/skills/agenttrial-dev/SKILL.md`. Follow that skill when you do one of them.

When you are asked to write scenarios for someone's agent, use `.claude/skills/agenttrial-scenarios/SKILL.md`.

## Style of changes

Prefer small focused changes. Do not refactor unrelated code in the same change. If you find a bug outside the task, mention it instead of fixing it silently.
