import { describe, expect, test } from 'bun:test';
import { html } from '../src/client/html.ts';

describe('markup', () => {
  test('escapes everything that is not markup', () => {
    const name = `"><script>alert('&')</script>`;
    expect(html`<b title="${name}">${name}</b>`.text).toBe(
      '<b title="&quot;&gt;&lt;script&gt;alert(&#39;&amp;&#39;)&lt;/script&gt;">' +
        '&quot;&gt;&lt;script&gt;alert(&#39;&amp;&#39;)&lt;/script&gt;</b>',
    );
  });

  test('puts pieces and lists together, and leaves nothing for what is absent', () => {
    const items = ['a', 'b'].map((item) => html`<li>${item}</li>`);
    expect(html`${items}${false}${null}${undefined}${0}`.text).toBe('<li>a</li><li>b</li>0');
  });
});
