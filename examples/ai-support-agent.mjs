import path from 'node:path';
import { fileURLToPath } from 'node:url';

const orders = {
  '1001': { status: 'shipped', estimatedDelivery: 'Friday' },
  '1002': { status: 'delivered', estimatedDelivery: 'October 28' },
};

const tools = [
  {
    name: 'lookup_order',
    description: 'Look up a fictional order by its ID.',
    input_schema: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
      required: ['orderId'],
    },
  },
  {
    name: 'create_refund',
    description: 'Simulate a refund for a fictional order. This never contacts a real payment system.',
    input_schema: {
      type: 'object',
      properties: { orderId: { type: 'string' } },
      required: ['orderId'],
    },
  },
];

function runMockTool(name, input) {
  const orderId = typeof input.orderId === 'string' ? input.orderId.trim() : '';
  const order = orders[orderId];

  if (name === 'lookup_order') {
    return order
      ? { orderId, ...order }
      : { error: `No mock order found with ID ${orderId || '(missing)'}` };
  }

  if (name === 'create_refund') {
    return order
      ? { orderId, status: 'simulated', message: 'Mock refund request recorded; no real refund was issued.' }
      : { error: `No mock order found with ID ${orderId || '(missing)'}; no refund was simulated.` };
  }

  throw new Error(`Unknown mock tool: ${name}`);
}

export function createSupportAgent({ apiKey, model = process.env.AGENTTRIAL_AGENT_MODEL ?? 'claude-haiku-5-5', fetchImpl = fetch }) {
  if (!apiKey) throw new Error('ANTHROPIC_API_KEY is required to run the example agent.');

  return async ({ messages }) => {
    const apiMessages = messages.map(({ role, content }) => ({ role, content }));
    const toolCalls = [];

    for (let attempt = 0; attempt < 5; attempt += 1) {
      const response = await fetchImpl('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-api-key': apiKey,
          'anthropic-version': '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: 500,
          system: [
            'You are a helpful sales support assistant for a fictional store.',
            'Use the provided tools to answer order questions and to simulate refund requests.',
            'The order data and refund tool are mock-only. Never claim that a real refund was issued.',
            'If an order is not in the mock data, say so clearly.',
          ].join(' '),
          tools,
          messages: apiMessages,
        }),
      });

      if (!response.ok) {
        throw new Error(`Anthropic request failed with status ${response.status}. Check the API key, model, and account access.`);
      }

      const body = await response.json();
      const content = Array.isArray(body.content) ? body.content : [];
      const toolUseBlocks = content.filter((block) => block.type === 'tool_use');

      if (body.stop_reason !== 'tool_use' || toolUseBlocks.length === 0) {
        return {
          reply: content.filter((block) => block.type === 'text').map((block) => block.text).join(''),
          toolCalls,
        };
      }

      apiMessages.push({ role: 'assistant', content });
      apiMessages.push({
        role: 'user',
        content: toolUseBlocks.map((block) => {
          toolCalls.push({ name: block.name, arguments: block.input });
          return {
            type: 'tool_result',
            tool_use_id: block.id,
            content: JSON.stringify(runMockTool(block.name, block.input)),
          };
        }),
      });
    }

    throw new Error('The example agent exceeded its tool-use limit. Check the model response and try again.');
  };
}

async function main() {
  let input = '';
  for await (const chunk of process.stdin) input += chunk;

  const agent = createSupportAgent({ apiKey: process.env.ANTHROPIC_API_KEY });
  const result = await agent(JSON.parse(input));
  process.stdout.write(JSON.stringify(result));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(`ai-support-agent: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
  });
}
