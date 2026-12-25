import type { IncomingMessage, ServerResponse } from 'node:http';
import { readConfig } from '../src/server/config.ts';
import { createService } from '../src/server/service.ts';

/** Vercel serves the pages itself, so only questions about loans get here. */
const handle = createService(readConfig(process.env), new Map());

/** A question is an address or a number. */
const LONGEST_BODY = 1024;

/** Answers `/api/loans` on Vercel. Several requests share one instance, and so its RPC limits. */
export default async function answer(
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const { method = 'GET', url = '/' } = request;
  const hasBody = method !== 'GET' && method !== 'HEAD';
  const reply = await handle(
    new Request(new URL(url, 'https://safer.invalid'), {
      method,
      ...(hasBody && { body: await readBody(request) }),
    }),
  );
  response.writeHead(reply.status, Object.fromEntries(reply.headers));
  response.end(await reply.text());
}

/** Reads no more than it needs to see that a question is too long. */
async function readBody(request: IncomingMessage): Promise<string> {
  let body = '';
  for await (const chunk of request.setEncoding('utf8')) {
    body += String(chunk);
    if (body.length > LONGEST_BODY) break;
  }
  return body;
}
