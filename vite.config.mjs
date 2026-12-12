import { defineConfig } from 'vite';
import { existsSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

function pages(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? pages(path) : entry.name.endsWith('.html') ? [path] : [];
  });
}

function cleanRoutes() {
  const install = (middlewares, root, assets) => {
    middlewares.use((req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const path = req.url ?? '';
      const end = path.indexOf('?');
      const pathname = end === -1 ? path : path.slice(0, end);
      // Match generated ASCII paths only. Leave other URLs to the static server.
      if (!/^\/[a-z0-9._/-]+$/i.test(pathname) || pathname.startsWith('//') ||
          pathname.split('/').some(segment => segment === '.' || segment === '..')) return next();
      if (pathname.endsWith('.md') && existsSync(resolve(assets, '.' + pathname))) {
        res.setHeader('X-Robots-Tag', 'noindex');
      } else if (!pathname.endsWith('/') && existsSync(resolve(root, '.' + pathname, 'index.html'))) {
        res.writeHead(308, { Location: pathname + '/' + (end === -1 ? '' : path.slice(end)) });
        return res.end();
      }
      next();
    });
  };
  return {
    name: 'kalm-clean-routes',
    configureServer(server) {
      install(server.middlewares, server.config.root, server.config.publicDir);
    },
    configurePreviewServer(server) {
      const root = resolve(server.config.root, server.config.build.outDir);
      install(server.middlewares, root, root);
    },
  };
}

export default defineConfig({
  root: '.generated',
  publicDir: 'public',
  appType: 'mpa',
  plugins: [cleanRoutes()],
  resolve: { alias: { '/src': resolve('src') } },
  server: { fs: { allow: [resolve('..')] } },
  build: { outDir: '../dist', emptyOutDir: true, rollupOptions: { input: pages('.generated') } },
});
