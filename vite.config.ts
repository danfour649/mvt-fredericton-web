import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';

function riverQuest(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url?.replace(/^\/riverquest\/?(?=\?|$)/, '/riverquest/index.html');
    next();
  });
}

export default defineConfig({
  plugins: [
    { name: 'riverquest-route', configureServer: riverQuest, configurePreviewServer: riverQuest },
  ],
  build: {
    rolldownOptions: { input: ['index.html', 'riverquest/index.html'] },
  },
});
