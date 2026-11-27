// Repro: ToolSearchProcessor tells the model to call search_tools even when activeTools hides it.
// Run: node 3-tool-search-ignores-active-tools.mjs
import { Agent } from '@mastra/core/agent';
import { ToolSearchProcessor } from '@mastra/core/processors';
import { createTool } from '@mastra/core/tools';
import { z } from 'zod';

const getTime = createTool({
  id: 'get_time',
  description: 'Returns the current time.',
  inputSchema: z.object({}),
  execute: async () => ({ time: '12:00' }),
});

const sendInvoice = createTool({
  id: 'send_invoice',
  description: 'Sends an invoice to a customer.',
  inputSchema: z.object({ customer: z.string() }),
  execute: async () => ({ sent: true }),
});

const usage = { inputTokens: 1, outputTokens: 1, totalTokens: 2 };
const steps = [];

// Step 1: do what the system prompt says and call search_tools. Step 2: stop.
const model = {
  specificationVersion: 'v2',
  provider: 'mock',
  modelId: 'mock',
  supportedUrls: {},
  doGenerate: async options => {
    steps.push({
      toolsSent: (options.tools ?? []).map(t => t.name),
      system: options.prompt
        .filter(m => m.role === 'system')
        .map(m => m.content)
        .join('\n'),
      toolResults: options.prompt.filter(m => m.role === 'tool').flatMap(m => m.content),
    });
    if (steps.length === 1) {
      return {
        content: [
          { type: 'tool-call', toolCallId: 'call-1', toolName: 'search_tools', input: JSON.stringify({ query: 'invoice' }) },
        ],
        finishReason: 'tool-calls',
        usage,
        warnings: [],
      };
    }
    return { content: [{ type: 'text', text: 'done' }], finishReason: 'stop', usage, warnings: [] };
  },
};

const agent = new Agent({
  id: 'repro',
  name: 'repro',
  instructions: 'You are a helpful assistant.',
  model,
  tools: { get_time: getTime },
  inputProcessors: [new ToolSearchProcessor({ tools: { send_invoice: sendInvoice } })],
});

await agent.generate('Send an invoice to Acme.', { activeTools: ['get_time'], maxSteps: 3 });

console.log('tools sent to the model  :', steps[0].toolsSent);
console.log('system prompt mentions   :', {
  search_tools: steps[0].system.includes('search_tools'),
  load_tool: steps[0].system.includes('load_tool'),
});
console.log('result of calling search_tools as instructed:');
console.log(JSON.stringify(steps[1]?.toolResults, null, 2));
