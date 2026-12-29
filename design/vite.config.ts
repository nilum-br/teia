import { fileURLToPath } from 'node:url';
import { proto } from '@protohq/cli/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const repo = fileURLToPath(new URL('..', import.meta.url));

export default defineConfig({
  plugins: [react(), proto()],
  resolve: {
    // The component teia embeds and the Grafana panel bundles, read where it lives: there is no copy to drift.
    alias: [{ find: /^teia-ui(\?raw)?$/, replacement: `${repo}internal/api/ui/teia-ui.js$1` },
      { find: 'teia-answer', replacement: `${repo}internal/api/ui/teia-answer.js` }],
  },
  server: { fs: { allow: [repo] } },
});
