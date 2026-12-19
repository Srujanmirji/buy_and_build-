import { defineConfig } from '@hey-api/openapi-ts';

export default defineConfig({
  input: './openapi.yaml',
  output: {
    // Written over rather than deleted first: a dev server that looked while
    // they were gone kept saying the files do not exist until it was restarted.
    clean: false,
    entryFile: false,
    path: './generated',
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
