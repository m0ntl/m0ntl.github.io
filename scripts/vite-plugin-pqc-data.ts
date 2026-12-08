// Vite plugin that delivers data/ as static assets (Design.md §12):
// - build: validates data/ with Ajv (fails the build on error), copies data/ (JSON only) into the
//   output and writes data/services.json, the 196 records unchanged as one array;
// - dev/preview: serves the same concatenated data/services.json on the fly;
// - index.html: preloads the main Inter font file and fills absolute Open Graph URLs.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Plugin, ResolvedConfig } from 'vite';
import { readServices, validateData } from './lib/data-validation.mjs';

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });
}

export function pqcData(options: { root: string; siteUrl: string }): Plugin {
  const dataDir = join(options.root, 'data');
  let config: ResolvedConfig;
  const concatenated = () => JSON.stringify(readServices(dataDir));

  return {
    name: 'pqc-data',
    configResolved(resolved) {
      config = resolved;
    },
    buildStart() {
      if (config.command !== 'build') return;
      const { errors } = validateData(dataDir);
      if (errors.length) {
        this.error(`Ajv data validation failed:\n${errors.slice(0, 50).join('\n')}`);
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const url = (req.url ?? '').split('?')[0];
        if (url === `${config.base}data/services.json`) {
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(concatenated());
          return;
        }
        next();
      });
    },
    generateBundle() {
      for (const file of walk(dataDir)) {
        if (!file.endsWith('.json')) continue;
        const rel = relative(options.root, file).split(sep).join('/');
        this.emitFile({ type: 'asset', fileName: rel, source: readFileSync(file) });
      }
      this.emitFile({ type: 'asset', fileName: 'data/services.json', source: concatenated() });
    },
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        let out = html.replaceAll('%SITE_URL%', options.siteUrl);
        const font = ctx.bundle
          ? Object.keys(ctx.bundle).find((f) => /inter-latin-wght-normal.*\.woff2$/.test(f))
          : undefined;
        if (font) {
          out = out.replace(
            '</title>',
            `</title>\n    <link rel="preload" href="${config.base}${font}" as="font" type="font/woff2" crossorigin />`,
          );
        }
        return out;
      },
    },
  };
}
