import { html, type Html } from '../html.ts';
import type { Messages } from '../messages.en.ts';
import { hrefOf } from '../route.ts';
import { outLink } from './parts.ts';

const DOCS = 'https://akkuea.mintlify.site';
const REPO = 'https://github.com/akkuea/akkuea-safer';
const PACKAGE = 'https://www.npmjs.com/package/@akkuea/safer';

/** What ends every page: what Safer cannot promise, and where to read more. */
export const footer = (m: Messages): Html =>
  html`<p>${m.foot}</p>
    <nav class="more" aria-label="${m.nav.more}">
      <a class="quiet" href="${hrefOf({ page: 'home' })}">${m.nav.about}</a>
      <a class="quiet" href="${hrefOf({ page: 'method' })}">${m.nav.method}</a>
      ${outLink(DOCS, m.nav.docs, 'quiet')} ${outLink(REPO, 'GitHub', 'quiet')}
      ${outLink(PACKAGE, 'npm', 'quiet')}
    </nav>`;
