import { symlink } from 'node:fs/promises';
import { join } from 'node:path';

/** Opens the example page in Chrome and presses its button. The page asks the network by itself. */
export async function tryPage(folder: string, modules: string): Promise<void> {
  await symlink(modules, join(folder, 'node_modules'));
  const { outputs, logs, success } = await Bun.build({
    entrypoints: [join(folder, 'page.ts')],
    target: 'browser',
    format: 'esm',
  });
  const [script] = outputs;
  if (!success || !script) throw new Error(logs.map(({ message }) => message).join('\n'));
  const html = (await Bun.file(join(folder, 'index.html')).text()).replace('page.ts', 'page.js');
  const server = Bun.serve({
    port: 0,
    fetch: ({ url }) =>
      url.endsWith('.js')
        ? new Response(script, { headers: { 'content-type': 'text/javascript' } })
        : new Response(html, { headers: { 'content-type': 'text/html' } }),
  });
  const view = new Bun.WebView({ width: 800, height: 600, backend: { type: 'chrome' } });
  const until = async (expression: string) => {
    const end = Date.now() + 120_000;
    while (!(await view.evaluate(`Boolean(${expression})`))) {
      if (Date.now() > end) throw new Error(`never happened: ${expression}`);
      await Bun.sleep(500);
    }
  };
  try {
    await view.navigate(server.url.href);
    await until('!document.querySelector("button").disabled');
    await view.evaluate('document.querySelector("button").click()');
    await until('document.querySelector("#net").textContent.startsWith("safer-net-1.")');
  } finally {
    view.close();
    await server.stop(true);
  }
}
