---
name: agenttrial-dev
description: Step by step workflows for changing agenttrial itself, such as adding a check type, adding a CLI flag, or preparing a release. Use when working on code in this repo.
---

# Working on agenttrial

Read `AGENTS.md` first for the rules. This skill gives the exact steps for the most common changes.

## Add a new check type

Example: a `tool_args` check that matches the arguments of a tool call.

1. `src/types.ts`: add the new shape to the `Check` union, for example `{ type: 'tool_args'; name: string; arguments: Record<string, unknown> }`.
2. `src/checks.ts`: add the type name to `KNOWN_CHECKS`, add a case to `describeCheck` so reports read well, and add a case to `runCheck` that returns `pass()` or `fail(detail)`. The fail detail must say what was expected and what was found.
3. `src/loader.ts`: in `validateCheck`, require the new fields with the `need` helper so a bad YAML file fails with a clear message.
4. `test/checks.test.ts`: add tests for pass, fail, and a missing field. Add a loader test if validation is non trivial.
5. `README.md`: add a row to the checks table and, if useful, a short example.
6. Optionally add a scenario to `examples/basic.yaml` that passes against `examples/demo-agent.mjs`. Change the demo agent only if you must, and keep the existing scenarios passing.
7. Run `npm run build`, `npm test` and `npm run demo`.

## Add a CLI flag

1. `src/cli.ts`: add the option to `parseArgs`, document it in the `HELP` text, and read it in `run`.
2. If the flag sets something that scenarios or config can also set, make the command line value win and validate it with the same helper as the file value (see `checkRunSettings` in `src/loader.ts`).
3. If the flag changes report output, update `src/report.ts` and its tests.
4. Add the flag to the options block in `README.md`.
5. Test the underlying logic in a unit test. The CLI file itself calls `process.exit`, so keep logic in other modules.

## Add a new agent connection type

1. `src/types.ts`: add the shape to `AgentConfig`.
2. `src/agents.ts`: implement it and route to it in `callAgent`. Reuse `normalizeReply` so every agent type returns the same `{ reply, toolCalls }` shape. Respect `timeoutMs`.
3. `src/loader.ts`: validate the required fields in `loadConfig`.
4. Add a test that starts a tiny local fixture for it. Do not use the real network.
5. Document the contract in the README section "Connect your agent".

## Change the judge

1. Edit `src/judge.ts` only. Keep `JudgeFn` as the interface so tests can pass fakes.
2. The cache key hashes the model and the full prompt, so prompt changes invalidate old cache entries on their own.
3. Update `test/judge.test.ts` with a fake `fetchImpl`. Never hit the real API in tests.

## Prepare a release

1. Make sure the working tree is clean and `npm test` passes.
2. Update the version in `package.json` using semantic versioning. A new check type or flag is a minor bump, a fix is a patch, a breaking change to YAML or exit codes is a major bump.
3. Move finished roadmap items out of the README roadmap.
4. Run `npm run build` and `npm pack --dry-run` and confirm the package contains `dist`, `examples`, `README.md` and `LICENSE` and nothing else.
5. Tell the maintainer the exact version and let them run `npm publish`. Do not publish yourself.

## Checklist before finishing any change

- Build and tests pass
- Demo passes all three scenarios
- README and help text match the code
- No secrets, no debug output, no stray files
