# Mastra minimal reproductions

Four standalone scripts. Each uses mock models and in-memory storage, so no API key, database or network access is needed.

```sh
npm install
npm run 1   # model retry ignores isRetryable on non-APICallError errors
npm run 2   # recall cannot page past 4,000 tokens of a tool result
npm run 3   # ToolSearchProcessor ignores activeTools
npm run 4   # ToolSearchProcessor does not split camelCase tool ids
```

Tested with Node 26.12.1, `@mastra/core` 1.86.0, `@mastra/memory` 1.41.3, `ai` 7.0.183, `@ai-sdk/gateway` 4.0.156.
