import { defineConfig } from 'vite';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';

function pages(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const path = resolve(directory, entry.name);
    return entry.isDirectory() ? pages(path) : entry.name.endsWith('.html') ? [path] : [];
  });
}

function cleanRoutes() {
  const missingPage = (root, transform = html => html) => async (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) || !req.headers.accept?.includes('text/html')) return next();
    const path = req.url?.split('?')[0];
    if (!path || !/^\/[a-z0-9_./-]*$/i.test(path) || path.startsWith('//') ||
        path.split('/').some(part => part === '..' || part === '.')) return next();
    if (existsSync(resolve(root, '.' + path, 'index.html')) ||
        (path.endsWith('.html') && existsSync(resolve(root, '.' + path)))) return next();
    try {
      const html = await transform(readFileSync(resolve(root, '404.html'), 'utf8'));
      res.writeHead(404, { 'Content-Type': 'text/html; charset=UTF-8' });
      res.end(req.method === 'HEAD' ? undefined : html);
    } catch (error) {
      if (error?.code === 'ENOENT') return next();
      next(error);
    }
  };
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
      const respond = missingPage(server.config.root, html => server.transformIndexHtml('/404.html', html));
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? '').split('?')[0];
        if (path.startsWith('/@') || /\.[^/]+$/.test(path) && !path.endsWith('.html')) return next();
        return respond(req, res, next);
      });
    },
    configurePreviewServer(server) {
      const root = resolve(server.config.root, server.config.build.outDir);
      install(server.middlewares, root, root);
      return () => server.middlewares.use(missingPage(root));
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
