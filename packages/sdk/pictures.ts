const HERE = '../../docs/diagrams/';
const THERE = 'https://raw.githubusercontent.com/akkuea/akkuea-safer';

/**
 * The guide with its pictures by their full address, because npm shows it far from this repository. They are
 * the ones of the tag of that version, so that the page of an old version keeps its own.
 */
export const picturesAt = (guide: string, version: string): string =>
  guide.replaceAll(HERE, `${THERE}/v${version}/docs/diagrams/`);
