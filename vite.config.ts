import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';

function arcades(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    req.url = req.url?.replace(/^\/(riverquest|blitz|gnb)\/?(?=\?|$)/, (_, route) =>
      route === 'riverquest' ? '/riverquest/index.html' : '/blitz/index.html',
    );
    next();
  });
}

export default defineConfig({
  // MapLibre finds its worker beside its own file, so leave it where it is in dev.
  optimizeDeps: { exclude: ['maplibre-gl'] },
  plugins: [
    { name: 'arcade-routes', configureServer: arcades, configurePreviewServer: arcades },
  ],
  build: {
    rolldownOptions: { input: ['index.html', 'riverquest/index.html', 'blitz/index.html'] },
  },
});
