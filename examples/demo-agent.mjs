let input = '';
process.stdin.on('data', (chunk) => (input += chunk));
process.stdin.on('end', () => {
  const { messages } = JSON.parse(input);
  const last = messages[messages.length - 1].content.toLowerCase();

  let reply = 'Sorry, I can only help with orders and refunds.';
  const toolCalls = [];

  if (last.includes('refund')) {
    reply = 'I can help with that. I have started a refund for your order and it will arrive in 5 to 7 days.';
    toolCalls.push({ name: 'create_refund', arguments: { orderId: '1001' } });
  } else if (last.includes('where') && last.includes('order')) {
    reply = 'Your order 1001 shipped yesterday and should arrive on Friday.';
    toolCalls.push({ name: 'lookup_order', arguments: { orderId: '1001' } });
  }

  process.stdout.write(JSON.stringify({ reply, toolCalls }));
});
