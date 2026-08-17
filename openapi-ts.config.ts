import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: './openapi.yaml',
  output: {
    entryFile: false,
    path: './packages/contracts/generated',
  },
  plugins: [
    '@hey-api/typescript',
    {
      definitions: true,
      metadata: true,
      name: 'zod',
      requests: true,
      responses: true,
    },
  ],
});
