// Repro: model retry ignores `isRetryable` on errors that are not APICallError.
// Run: node 1-retry-ignores-isretryable.mjs
import { Agent } from '@mastra/core/agent';
import { APICallError } from 'ai';
import { GatewayAuthenticationError } from '@ai-sdk/gateway';

function failingModel(makeError) {
  const calls = { count: 0 };
  const fail = async () => {
    calls.count++;
    throw makeError();
  };
  return {
    calls,
    model: {
      specificationVersion: 'v2',
      provider: 'mock',
      modelId: 'failing',
      supportedUrls: {},
      doGenerate: fail,
      doStream: fail,
    },
  };
}

const okModel = {
  specificationVersion: 'v2',
  provider: 'mock',
  modelId: 'ok',
  supportedUrls: {},
  doGenerate: async () => ({
    content: [{ type: 'text', text: 'ok' }],
    finishReason: 'stop',
    usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
    warnings: [],
  }),
  doStream: async () => ({
    stream: new ReadableStream({
      start(c) {
        c.enqueue({ type: 'stream-start', warnings: [] });
        c.enqueue({ type: 'text-start', id: 't' });
        c.enqueue({ type: 'text-delta', id: 't', delta: 'ok' });
        c.enqueue({ type: 'text-end', id: 't' });
        c.enqueue({
          type: 'finish',
          finishReason: 'stop',
          usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 },
        });
        c.close();
      },
    }),
  }),
};

async function run(label, makeError) {
  const primary = failingModel(makeError);
  const agent = new Agent({
    id: 'repro',
    name: 'repro',
    instructions: 'x',
    model: [
      { model: primary.model, maxRetries: 2 },
      { model: okModel, maxRetries: 0 },
    ],
  });
  const started = Date.now();
  const result = await agent.generate('hi');
  console.log(
    `${label}: primary called ${primary.calls.count}x, ${Date.now() - started} ms before fallback answered "${result.text}"`,
  );
}

// Both errors are a 401 that the AI SDK marks as not retryable.
await run(
  'APICallError 401 (isRetryable=false)        ',
  () =>
    new APICallError({
      message: 'Invalid API key',
      url: 'https://example.com',
      requestBodyValues: {},
      statusCode: 401,
      isRetryable: false,
    }),
);

const gatewayError = new GatewayAuthenticationError({ message: 'Invalid API key', statusCode: 401 });
console.log('GatewayAuthenticationError.isRetryable =', gatewayError.isRetryable);
await run(
  'GatewayAuthenticationError 401 (isRetryable=false)',
  () => new GatewayAuthenticationError({ message: 'Invalid API key', statusCode: 401 }),
);
