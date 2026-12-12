// Serves the built client (dist/) with an index.html fallback for SPA routes (§9).
// /unlimited/* falls back to dist/unlimited/index.html (client-only mode).
import { Hono } from 'hono';
import { serveStatic } from '@hono/node-server/serve-static';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';
import type { AppEnv } from './context';
import { DEFAULT_META, metaFor, type PageMeta } from './routes/meta';
import { env } from './env';

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Replaces <title> and injects OG/Twitter tags before </head>. */
export function injectMeta(html: string, meta: PageMeta, url: string): string {
  const title = escapeHtml(meta.title);
  const desc = escapeHtml(meta.description);
  const tags = [
    `<meta name="description" content="${desc}">`,
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${desc}">`,
    `<meta property="og:type" content="website">`,
    `<meta property="og:url" content="${escapeHtml(url)}">`,
    `<meta property="og:site_name" content="MITdle">`,
    ...(meta.image
      ? [
          `<meta property="og:image" content="${escapeHtml(new URL(meta.image, url).href)}">`,
          `<meta property="og:image:type" content="image/png">`,
          `<meta property="og:image:width" content="1200">`,
          `<meta property="og:image:height" content="630">`,
          meta.imageAlt ? `<meta property="og:image:alt" content="${escapeHtml(meta.imageAlt)}">` : '',
          `<meta name="twitter:image" content="${escapeHtml(new URL(meta.image, url).href)}">`,
          meta.imageAlt ? `<meta name="twitter:image:alt" content="${escapeHtml(meta.imageAlt)}">` : '',
        ]
      : []),
    `<meta name="twitter:card" content="${meta.image ? 'summary_large_image' : 'summary'}">`,
    `<meta name="twitter:title" content="${title}">`,
    `<meta name="twitter:description" content="${desc}">`,
  ]
    .filter(Boolean)
    .join('\n    ');
  const withTitle = /<title>[\s\S]*?<\/title>/.test(html)
    ? html.replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    : html;
  return withTitle.replace('</head>', `    ${tags}\n  </head>`);
}

export function spa(distDir: string = env.DIST_DIR) {
  const root = resolve(distDir);
  const app = new Hono<AppEnv>();
  const cache = new Map<string, string>();
  const readIndex = (file: string): string | null => {
    if (!env.isProd || !cache.has(file)) {
      const p = resolve(root, file);
      if (!existsSync(p)) return null;
      cache.set(file, readFileSync(p, 'utf8'));
    }
    return cache.get(file) ?? null;
  };

  // Hashed build assets never change.
  app.use('/assets/*', async (c, next) => {
    await next();
    if (c.res.ok) c.header('Cache-Control', 'public, max-age=31536000, immutable');
  });
  app.use(
    '*',
    serveStatic({
      root: relative(process.cwd(), root) || '.',
      // Directory requests (/, /unlimited/) fall through to the handlers below.
      rewriteRequestPath: (p) => (p.endsWith('/') ? '/__no_such_file__' : p),
    }),
  );

  app.get('*', async (c) => {
    const path = c.req.path;
    // Real files that weren't found (e.g. /missing.js) get a plain 404, not the SPA.
    if (/\.[a-z0-9]+$/i.test(path) && !path.endsWith('.html')) return c.text('Not found', 404);

    const isUnlimited = path === '/unlimited' || path.startsWith('/unlimited/');
    if (path === '/unlimited') return c.redirect('/unlimited/', 301);
    const html = readIndex(isUnlimited ? 'unlimited/index.html' : 'index.html');
    if (!html) return c.text('Client not built. Run `npm run build` (or use `npm run dev` for Vite).', 503);
    if (isUnlimited) return c.html(html);

    const meta = (await metaFor(path, c.var.db).catch(() => null)) ?? DEFAULT_META;
    c.header('Cache-Control', 'no-cache');
    return c.html(injectMeta(html, meta, new URL(path, env.APP_URL).href));
  });

  return app;
}
