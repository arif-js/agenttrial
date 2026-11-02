import { describeCheck } from './checks.js';
import type { ScenarioResult } from './types.js';

export function summarize(results: ScenarioResult[]) {
  const passed = results.filter((r) => r.passed).length;
  return { total: results.length, passed, failed: results.length - passed };
}

export function rateLabel(result: ScenarioResult): string {
  if (result.runs <= 1) return '';
  const percent = (value: number) => Math.round(value * 100);
  return ` ${result.passCount}/${result.runs} runs, ${percent(result.passRate)}% (needs ${percent(result.minPassRate)}%)`;
}

export function terminalReport(results: ScenarioResult[], color = true): string {
  const paint = (code: number, text: string) => (color ? `\u001b[${code}m${text}\u001b[0m` : text);
  const lines: string[] = [];

  for (const result of results) {
    const mark = result.passed ? paint(32, 'PASS') : paint(31, 'FAIL');
    lines.push(`${mark} ${result.name}${rateLabel(result)} ${paint(90, `(${result.durationMs}ms)`)}`);
    if (result.runs > 1 && result.passCount < result.runs) {
      lines.push(paint(90, '     details below are from the first failed run'));
    }
    if (result.error) lines.push(`     error: ${result.error}`);
    for (const check of result.checks) {
      const icon = check.passed ? paint(32, '  ok') : paint(31, ' bad');
      lines.push(`  ${icon} ${describeCheck(check.check)}${check.passed ? '' : ` -> ${check.detail}`}`);
    }
  }

  const { total, passed, failed } = summarize(results);
  lines.push('');
  lines.push(
    failed === 0
      ? paint(32, `${passed}/${total} scenarios passed`)
      : paint(31, `${failed} failed, ${passed}/${total} scenarios passed`),
  );
  return lines.join('\n');
}

export function jsonReport(results: ScenarioResult[]): string {
  return JSON.stringify({ summary: summarize(results), results }, null, 2);
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function htmlReport(results: ScenarioResult[]): string {
  const { total, passed, failed } = summarize(results);
  const cards = results
    .map((r) => {
      const checks = r.checks
        .map(
          (c) =>
            `<li class="${c.passed ? 'ok' : 'bad'}">${escapeHtml(describeCheck(c.check))}<small>${escapeHtml(c.detail)}</small></li>`,
        )
        .join('');
      const chat = r.transcript
        .map((m) => `<p class="${m.role}"><b>${m.role}</b> ${escapeHtml(m.content)}</p>`)
        .join('');
      const tools = r.toolCalls.length
        ? `<p class="tools">tools: ${r.toolCalls.map((t) => escapeHtml(t.name)).join(', ')}</p>`
        : '';
      const error = r.error ? `<p class="bad">error: ${escapeHtml(r.error)}</p>` : '';
      return `<section class="${r.passed ? 'pass' : 'fail'}"><h2>${r.passed ? 'PASS' : 'FAIL'} ${escapeHtml(r.name)}${escapeHtml(rateLabel(r))}</h2>${error}<ul>${checks}</ul><details><summary>Conversation</summary>${chat}${tools}</details></section>`;
    })
    .join('');

  return `<!doctype html><html><head><meta charset="utf-8"><title>agenttrial report</title><style>
body{font-family:system-ui,sans-serif;max-width:760px;margin:2rem auto;padding:0 1rem;color:#1a1a1a}
section{border:1px solid #ddd;border-left-width:6px;border-radius:6px;padding:.5rem 1rem;margin:1rem 0}
section.pass{border-left-color:#2a9d4b}section.fail{border-left-color:#d62828}
h2{font-size:1.05rem}li.ok::marker{color:#2a9d4b}li.bad::marker{color:#d62828}
small{display:block;color:#666}p.user{color:#0b5}p.assistant{color:#05b}p.tools,.bad{color:#d62828}
</style></head><body><h1>agenttrial report</h1><p>${passed}/${total} passed, ${failed} failed</p>${cards}</body></html>`;
}
