# STATUS: agenttrial

> Working state for agents. Read at the start of every session, update before you finish (session protocol: `../../../../AGENTS.md`). Lifecycle and deployment facts (track, live URL, host, published version) live in `../../../STATUS.md`, row **agenttrial**. Durable rules live in `AGENTS.md`.

_Last updated: 2026-12-23 by Claude (Claude Code)_

## Snapshot

| Field | Value |
| :--- | :--- |
| Stage | Live (Pre-release) |
| Version | 0.1.1 (source: `package.json`) |
| Branch | main |
| Lifecycle row | `../../../STATUS.md` → agenttrial |

## Current focus

- None set yet. Take it from Arif's request and record it here.

## In progress

- None recorded.

## Waiting on Arif

- None recorded.

## Next up

- [ ] Graduate toward a stable 1.0 based on user feedback (portfolio target).

## Known issues

- None recorded.

## Session log

### 2026-12-23 · Claude (Claude Code) · Security dependency updates
- Changed: Merges Dependabot PR #2. Updates vite.
- Verified: typecheck, build and all tests pass; `npm audit` reports 0 vulnerabilities. No version bump: only dev tools changed.

### 2026-12-23 · Claude (Claude Code) · Release skill sync
- Changed: synced the `release-mcp-package` skill from the workspace master. The Glama step now says to check the build steps for a fixed npm version. Updated the GitHub description and topics.
- Changed: added the missing GitHub Release `v0.1.0` from the commit npm recorded for it.
- Verified: `sync_kits.sh --check` is clean. Docs only, no code change.

### 2026-12-23 · Claude (Claude Code) · Dependabot config
- Changed: added `.github/dependabot.yml` (weekly npm, monthly GitHub Actions, minor and patch updates grouped).
- Verified: YAML parses; no code changed. Dependabot starts once this is on the default branch.
- Follow ups: none.

### 2026-12-13 · Claude (Cowork) · Agent setup
- Changed: created this `STATUS.md` from git history and `Web & Others/STATUS.md`; other agent files touched: AGENTS.md, GEMINI.md.
- Verified: not run (documentation only, no code changed).
- Follow ups: the open items above.
- Recent commits at setup time:
  - `2026-12-13 5126300 ci: add npm OIDC release workflow and upgrade CI to Node 24 + actions v7`
  - `2026-11-02 b07663d agenttrial 0.1.1`

## Earlier history

- None yet.
