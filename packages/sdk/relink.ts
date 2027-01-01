import { posix } from 'node:path';

/** What each name of a package stands for, once they are all together. */
const PLACES: Readonly<Record<string, string>> = {
  '@akkuea/safer': 'sdk/index.js',
  '@akkuea/safer-actions': 'actions/index.js',
  '@akkuea/safer-blend': 'blend/index.js',
  '@akkuea/safer-blend/liquidation': 'blend/liquidation.js',
  '@akkuea/safer-core': 'core/index.js',
  '@akkuea/safer-soroban': 'soroban/index.js',
  '@akkuea/safer-xoxno': 'xoxno/index.js',
  '@akkuea/safer-xoxno/liquidation': 'xoxno/liquidation.js',
};

/** Turns the names in a file into paths from where it is, and says `.js` where types still say `.ts`. */
export function relink(code: string, file: string): string {
  return code
    .replaceAll(/(?<=(?:from |import\()['"])@akkuea\/safer(?=['"-])[^'"]*/g, (name) => {
      const place = PLACES[name];
      if (place === undefined) throw new Error(`${file} needs ${name}, which has no place`);
      const path = posix.relative(posix.dirname(file), place);
      return path.startsWith('.') ? path : `./${path}`;
    })
    .replaceAll(/(?<=(?:from |import\()['"]\.[^'"]*)\.ts(?=['"])/g, '.js');
}
