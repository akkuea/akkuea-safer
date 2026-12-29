/**
 * Serves what `bun run build:vercel` wrote, close to how Vercel does, to try it before it goes out.
 * Node.js runs it and not Bun, because Node.js runs the function there too.
 */
import { readFile } from 'node:fs/promises';
import { createServer, type RequestListener } from 'node:http';
import { extname, join } from 'node:path';

const OUT = process.argv[2] ?? '.vercel/output';
const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

interface Route {
  readonly src?: string;
  readonly headers?: Readonly<Record<string, string>>;
}
const { routes } = JSON.parse(await readFile(join(OUT, 'config.json'), 'utf8')) as {
  routes: Route[];
};
const entry = new URL(`file://${join(process.cwd(), OUT, 'functions/api/loans.func/index.mjs')}`);
const { default: answer } = (await import(entry.href)) as { default: RequestListener };

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url ?? '/', 'http://localhost');
  for (const { src, headers = {} } of routes) {
    if (src === undefined || !new RegExp(`^${src}$`).test(pathname)) continue;
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
  }
  if (pathname.startsWith('/api/')) {
    answer(request, response);
    return;
  }
  const file = pathname === '/' ? '/index.html' : pathname;
  readFile(join(OUT, 'static', file)).then(
    (body) => {
      response.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'text/plain' }).end(body);
    },
    () => {
      response.writeHead(404).end('Not found');
    },
  );
});
server.listen(Number(process.env['PORT'] ?? 3000), 'localhost', () => {
  const address = server.address();
  const port = typeof address === 'object' ? address?.port : address;
  console.log(`http://localhost:${port ?? ''}/`);
});
