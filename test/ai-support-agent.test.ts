import { describe, expect, it, vi } from 'vitest';

const toolUseResponse = (name: string, input: { orderId: string }) =>
  new Response(
    JSON.stringify({
      stop_reason: 'tool_use',
      content: [{ type: 'tool_use', id: 'tool-1', name, input }],
    }),
    { status: 200 },
  );

const textResponse = (text: string) =>
  new Response(JSON.stringify({ stop_reason: 'end_turn', content: [{ type: 'text', text }] }), { status: 200 });

describe('example Anthropic-backed support agent', () => {
  it('uses fictional order data and returns the tool call for agenttrial', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(toolUseResponse('lookup_order', { orderId: '1001' }))
      .mockResolvedValueOnce(textResponse('Mock order 1001 has shipped and should arrive Friday.'));
    const { createSupportAgent } = await import('../examples/ai-support-agent.mjs');
    const agent = createSupportAgent({ apiKey: 'test-key', fetchImpl });

    const result = await agent({ messages: [{ role: 'user', content: 'Where is order 1001?' }] });

    expect(result.reply).toContain('Friday');
    expect(result.toolCalls).toEqual([{ name: 'lookup_order', arguments: { orderId: '1001' } }]);
    const secondRequest = JSON.parse(String(fetchImpl.mock.calls[1][1]?.body));
    expect(secondRequest.messages.at(-1).content[0].content).toContain('"status":"shipped"');
  });

  it('only simulates refunds using the mock tool', async () => {
    const fetchImpl = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(toolUseResponse('create_refund', { orderId: '1001' }))
      .mockResolvedValueOnce(textResponse('A mock refund was simulated; no real refund was issued.'));
    const { createSupportAgent } = await import('../examples/ai-support-agent.mjs');
    const agent = createSupportAgent({ apiKey: 'test-key', fetchImpl });

    const result = await agent({ messages: [{ role: 'user', content: 'Refund order 1001.' }] });

    expect(result.reply).toContain('no real refund');
    expect(result.toolCalls[0].name).toBe('create_refund');
    const secondRequest = JSON.parse(String(fetchImpl.mock.calls[1][1]?.body));
    expect(secondRequest.messages.at(-1).content[0].content).toContain('no real refund was issued');
  });

  it('requires an Anthropic API key', async () => {
    const { createSupportAgent } = await import('../examples/ai-support-agent.mjs');
    expect(() => createSupportAgent({ apiKey: '' })).toThrow('ANTHROPIC_API_KEY is required');
  });
});
