import { chmod, mkdir, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

/** Where this computer keeps the address for alerts. */
export const placeFor = (env: NodeJS.ProcessEnv): string =>
  join(env['XDG_CONFIG_HOME'] ?? join(homedir(), '.config'), 'safer', 'alerts');

/** Keeps an address where only this person can read it. */
export async function keepAddress(place: string, address: string): Promise<void> {
  await mkdir(dirname(place), { recursive: true, mode: 0o700 });
  await writeFile(place, `${address}\n`, { mode: 0o600 });
  // The mode above is only for a new file.
  await chmod(place, 0o600);
}

/**
 * The address for alerts: the one in the environment, or the one that was kept. An empty one in the
 * environment means none, for whoever wants a single run to stay quiet.
 */
export async function addressIn(env: NodeJS.ProcessEnv): Promise<string | undefined> {
  const said = env['SAFER_ALERTS'];
  if (said !== undefined) return said || undefined;
  try {
    return (await readFile(placeFor(env), 'utf8')).trim() || undefined;
  } catch {
    return undefined;
  }
}
