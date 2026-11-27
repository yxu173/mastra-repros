// Repro: recall with partIndex + charOffset never reaches the end of a large tool result.
// Run: node 2-recall-cannot-page-tool-result.mjs
import { Memory } from '@mastra/memory';
import { InMemoryStore } from '@mastra/core/storage';

const threadId = 'thread-1';
const resourceId = 'user-1';

// Never called: nothing in this script triggers an observation.
const unusedModel = {
  specificationVersion: 'v2',
  provider: 'mock',
  modelId: 'unused',
  supportedUrls: {},
  doGenerate: async () => {
    throw new Error('not expected');
  },
  doStream: async () => {
    throw new Error('not expected');
  },
};

const memory = new Memory({
  storage: new InMemoryStore(),
  options: { observationalMemory: { model: unusedModel, retrieval: true } },
});

await memory.createThread({ threadId, resourceId, title: 'repro' });

// 3,000 numbered lines (~130k characters), with a marker on the last line.
const lines = Array.from({ length: 3000 }, (_, i) => `line ${String(i + 1).padStart(4, '0')}: lorem ipsum dolor sit amet`);
lines.push('LAST-LINE-MARKER');
const bigResult = lines.join('\n');
const textMessage = bigResult; // the same content as a plain text part, for comparison

await memory.saveMessages({
  messages: [
    {
      id: 'msg-tool',
      role: 'assistant',
      threadId,
      resourceId,
      createdAt: new Date(Date.now() - 2000),
      content: {
        format: 2,
        parts: [
          {
            type: 'tool-invocation',
            toolInvocation: {
              state: 'result',
              toolCallId: 'call-1',
              toolName: 'readFile',
              args: { path: 'big.txt' },
              result: bigResult,
            },
          },
        ],
      },
    },
    {
      id: 'msg-text',
      role: 'assistant',
      threadId,
      resourceId,
      createdAt: new Date(Date.now() - 1000),
      content: { format: 2, parts: [{ type: 'text', text: textMessage }] },
    },
  ],
});

const { recall } = memory.listTools();

async function readWholePart(cursor) {
  let charOffset;
  let collected = '';
  let calls = 0;
  for (;;) {
    const out = await recall.execute(
      { cursor, partIndex: 0, detail: 'high', ...(charOffset === undefined ? {} : { charOffset }) },
      { memory, agent: { threadId, resourceId } },
    );
    calls++;
    collected += out.text;
    if (out.nextCharOffset === undefined) break;
    charOffset = out.nextCharOffset;
  }
  return { calls, collected };
}

for (const [label, cursor] of [
  ['text part       ', 'msg-text'],
  ['tool-result part', 'msg-tool'],
]) {
  const { calls, collected } = await readWholePart(cursor);
  console.log(
    `${label}: ${calls} recall calls, ${collected.length} of ${bigResult.length} chars returned, ` +
      `last line reached: ${collected.includes('LAST-LINE-MARKER')}`,
  );
}
