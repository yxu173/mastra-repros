// Repro: search_tools does not split camelCase tool ids into words.
// Run: node 4-tool-search-camelcase.mjs
import { ToolSearchProcessor } from '@mastra/core/processors';
import { createTool } from '@mastra/core/tools';
import { MessageList } from '@mastra/core/agent';
import { z } from 'zod';

const make = id =>
  createTool({
    id,
    // The description deliberately uses different words from the id,
    // as many generated or MCP tool descriptions do.
    description: 'Returns open PRs for a repository.',
    inputSchema: z.object({ repo: z.string() }),
    execute: async () => ({ items: [] }),
  });

async function search(toolId, query) {
  const processor = new ToolSearchProcessor({ tools: { [toolId]: make(toolId) } });
  const { tools } = await processor.processInputStep({
    tools: {},
    messageList: new MessageList(),
    messages: [],
    stepNumber: 0,
    steps: [],
    systemMessages: [],
    abort: () => {
      throw new Error('abort');
    },
  });
  const out = await tools.search_tools.execute({ query }, {});
  return out.results.map(r => r.name);
}

for (const query of ['pull requests', 'list pull requests', 'listPullRequests']) {
  console.log(`query ${JSON.stringify(query)}`);
  for (const id of ['list_pull_requests', 'list-pull-requests', 'listPullRequests']) {
    console.log(`  ${id.padEnd(20)} ->`, await search(id, query));
  }
}
