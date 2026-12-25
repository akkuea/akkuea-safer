import type { Html } from './html.ts';

/**
 * Makes the content of `root` equal to some markup, and touches only what differs. So a field keeps
 * its focus and a slider keeps the finger that drags it.
 */
export function morph(root: Element, markup: Html): void {
  const template = document.createElement('template');
  template.innerHTML = markup.text;
  syncChildren(root, template.content);
}

function syncChildren(current: ParentNode & Node, next: Node): void {
  const wanted = [...next.childNodes];
  while (current.childNodes.length > wanted.length) current.lastChild?.remove();
  wanted.forEach((node, index) => {
    const existing = current.childNodes[index];
    if (!existing) current.append(node);
    else if (!isSame(existing, node)) existing.replaceWith(node);
    else if (existing instanceof Element && node instanceof Element) syncElement(existing, node);
    else if (existing.nodeValue !== node.nodeValue) existing.nodeValue = node.nodeValue;
  });
}

const isSame = (a: Node, b: Node) =>
  a.nodeName === b.nodeName &&
  (!(a instanceof Element) || !(b instanceof Element) || (a.id === b.id && keyOf(a) === keyOf(b)));

/** Parts with another key are other things, even when they look alike. */
const keyOf = (element: Element) => element.getAttribute('data-key');

function syncElement(current: Element, next: Element): void {
  for (const { name } of [...current.attributes]) {
    if (!next.hasAttribute(name)) current.removeAttribute(name);
  }
  for (const { name, value } of [...next.attributes]) {
    if (current.getAttribute(name) !== value) current.setAttribute(name, value);
  }
  if (current instanceof HTMLInputElement) {
    // What somebody is typing or dragging wins over what the page thinks it says.
    const value = next.getAttribute('value') ?? '';
    if (current !== document.activeElement && current.value !== value) current.value = value;
  }
  // A custom element draws its own content.
  if (!current.localName.includes('-')) syncChildren(current, next);
}
