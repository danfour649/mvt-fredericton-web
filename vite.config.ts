import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';

function arcades(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url?.replace(/^\/(riverquest|blitz)\/?(?=\?|$)/, '/$1/index.html');
    next();
  });
}

export default defineConfig({
  plugins: [
    { name: 'arcade-routes', configureServer: arcades, configurePreviewServer: arcades },
  ],
  build: {
    rolldownOptions: { input: ['index.html', 'riverquest/index.html', 'blitz/index.html'] },
  },
});
