export interface Size {
  readonly width: number;
  readonly height: number;
  readonly phone: boolean;
  /** Pixels of a picture for each one of the page. Two on a phone, unless it says something else. */
  readonly scale?: number;
}

export interface Page {
  /** Loads the site again at a page. */
  go(hash: string): Promise<void>;
  /** Waits until an expression is true in the page. */
  until(expression: string, patience?: number): Promise<void>;
  evaluate(expression: string): Promise<unknown>;
  click(selector: string): Promise<void>;
  focus(selector: string): Promise<void>;
  type(text: string): Promise<void>;
  press(key: string): Promise<void>;
  /** What is wrong with the page as it is now. */
  faults(): Promise<string[]>;
  /** The whole page, not only what fits in the window. */
  picture(): Promise<Uint8Array>;
  /** Only the window, as it is right now. */
  frame(): Promise<Uint8Array>;
  close(): void;
}

/** The Chrome that Bun finds, driven by Bun itself. */
export async function openPage(
  site: string,
  { width, height, phone, scale = phone ? 2 : 1 }: Size,
  { theme, language }: { theme: 'light' | 'dark'; language: 'en' | 'es' },
): Promise<Page> {
  const messages: string[] = [];
  const view = new Bun.WebView({
    width,
    height,
    backend: { type: 'chrome', argv: ['--hide-scrollbars'] },
    console: (type, ...args) => {
      if (type === 'error' || type === 'warn')
        messages.push(`console: ${args.map(String).join(' ')}`);
    },
  });
  await view.navigate(site);
  const setSize = (tall: number) =>
    view.cdp('Emulation.setDeviceMetricsOverride', {
      width,
      height: Math.max(tall, height),
      deviceScaleFactor: scale,
      mobile: phone,
    });
  await setSize(height);
  // Whatever the page's rules forbid it to load, and every error that nobody caught.
  await view.cdp('Page.enable');
  await view.cdp('Page.addScriptToEvaluateOnNewDocument', {
    // Every window has the same storage, so each one remembers its own theme and language.
    source: `const own = new Map([['safer-theme', '${theme}'], ['safer-language', '${language}']]);
      const { getItem, setItem } = Storage.prototype;
      Storage.prototype.getItem = function (key) { return own.get(key) ?? getItem.call(this, key); };
      Storage.prototype.setItem = function (key, value) {
        if (own.has(key)) own.set(key, value);
        else setItem.call(this, key, value);
      };
      window.faults = [];
      addEventListener('securitypolicyviolation', (e) => faults.push('blocked: ' + e.violatedDirective + ' ' + e.blockedURI));
      addEventListener('error', (e) => faults.push('error: ' + e.message));
      addEventListener('unhandledrejection', (e) => faults.push('error: ' + e.reason));`,
  });

  let visits = 0;
  const page: Page = {
    async go(hash) {
      // Another address, because a new hash alone does not load the page again.
      await view.navigate(`${site}?visit=${++visits}${hash}`);
      await page.until("document.querySelector('h1')");
      await view.evaluate('document.fonts.ready.then(() => true)');
    },
    async until(expression, patience = 15_000) {
      const end = Date.now() + patience;
      while (!(await view.evaluate(`Boolean(${expression})`))) {
        if (Date.now() > end) throw new Error(`never happened: ${expression}`);
        await Bun.sleep(50);
      }
    },
    evaluate: (expression) => view.evaluate(expression),
    async click(selector) {
      await view.scrollTo(selector);
      await view.click(selector);
    },
    async focus(selector) {
      await view.evaluate(`document.querySelector(${JSON.stringify(selector)}).focus()`);
    },
    type: (text) => view.type(text),
    press: (key) => view.press(key),
    async faults() {
      // Colors and drawings take a moment to change.
      await Bun.sleep(700);
      await view.evaluate(`Promise.all(document.getAnimations()
        .filter((one) => one.timeline === document.timeline && Number.isFinite(one.effect?.getComputedTiming().endTime))
        .map((one) => one.finished.catch(() => null))).then(() => true)`);
      const found = await view.evaluate<string[]>(`(${inspect.toString()})()`);
      return [...messages.splice(0), ...found];
    },
    async picture() {
      // A window as tall as the page, so that what sticks to its edges is drawn at the edges.
      const measure = async () => {
        const { contentSize } = await view.cdp<{ contentSize: { height: number } }>(
          'Page.getLayoutMetrics',
        );
        return Math.ceil(contentSize.height);
      };
      await setSize(await measure());
      await Bun.sleep(150);
      // Whatever is as tall as the window has grown with it.
      const all = await measure();
      await setSize(all);
      await Bun.sleep(150);
      const { data } = await view.cdp<{ data: string }>('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 82,
        captureBeyondViewport: true,
        clip: { x: 0, y: 0, width, height: all, scale: 1 },
      });
      await setSize(height);
      return Uint8Array.fromBase64(data);
    },
    async frame() {
      const { data } = await view.cdp<{ data: string }>('Page.captureScreenshot', {
        format: 'jpeg',
        quality: 90,
      });
      return Uint8Array.fromBase64(data);
    },
    close: () => {
      view.close();
    },
  };
  return page;
}

/** Runs inside the page, so it can use nothing from outside. */
function inspect(): string[] {
  const found = [...(window as unknown as { faults: string[] }).faults];
  const nameOf = (element: Element) =>
    `${element.localName}.${element.getAttribute('class') ?? ''} "${element.textContent.trim().slice(0, 40)}"`;
  const isSeen = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width > 1 && height > 1 && getComputedStyle(element).visibility !== 'hidden';
  };
  const all = [...document.querySelectorAll('body *')].filter(isSeen);

  // Anything past the right edge, which would make a phone scroll sideways.
  for (const element of all) {
    if (element.closest('.skip')) continue;
    const { right } = element.getBoundingClientRect();
    if (right > innerWidth + 1)
      found.push(`past the edge by ${Math.round(right - innerWidth)}: ${nameOf(element)}`);
  }
  // Text wider than the box that holds it.
  for (const element of all) {
    if (!(element instanceof HTMLElement) || element.closest('.hidden')) continue;
    if (
      element.scrollWidth > element.clientWidth + 1 &&
      getComputedStyle(element).display !== 'inline'
    ) {
      found.push(`does not fit: ${nameOf(element)}`);
    }
  }
  // Targets too small for a thumb. A link inside a sentence is as tall as the sentence.
  for (const element of document.querySelectorAll('button, input, a')) {
    if (!isSeen(element) || element.closest('p, .skip')) continue;
    if (element.getBoundingClientRect().height < 43)
      found.push(`too small to press: ${nameOf(element)}`);
  }

  // Contrast of every text with the first solid color behind it.
  const rgb = (color: string) => {
    // A mix of two colors comes in shares of one.
    const mixed = /color\(srgb ([^)]+)\)/.exec(color)?.[1]?.split(/[ /]+/).map(Number);
    if (mixed) return mixed.map((part, index) => (index < 3 ? part * 255 : part));
    return (/rgba?\(([^)]+)\)/.exec(color)?.[1] ?? '0,0,0,0').split(/[ ,/]+/).map(Number);
  };
  const light = (color: number[]) => {
    const [red = 0, green = 0, blue = 0] = color.slice(0, 3).map((part) => {
      const share = part / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const behind = (element: Element): number[] => {
    for (let at: Element | null = element; at; at = at.parentElement) {
      const color = rgb(getComputedStyle(at).backgroundColor);
      if ((color[3] ?? 1) > 0.99) return color;
    }
    return [255, 255, 255];
  };
  for (const element of all) {
    const hasText = [...element.childNodes].some(
      (node) => node.nodeType === 3 && (node.nodeValue ?? '').trim() !== '',
    );
    if (!hasText || element.closest('.hidden, button:disabled')) continue;
    const style = getComputedStyle(element);
    const color = element instanceof SVGElement ? style.fill : style.color;
    const [a, b] = [light(rgb(color)), light(behind(element))];
    const contrast = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    if (contrast < 4.5) found.push(`contrast ${contrast.toFixed(1)}: ${nameOf(element)}`);
  }

  // Words that a short window pushes out of the top of their stage, under the header.
  for (const words of document.querySelectorAll('.stage .words')) {
    const top = words.closest('.stage')?.getBoundingClientRect().top ?? 0;
    const over = Math.round(top - words.getBoundingClientRect().top);
    if (over > 0) found.push(`above its stage by ${over}: ${nameOf(words)}`);
  }

  // A drawing that never drew.
  for (const element of document.querySelectorAll('safer-drawing, safer-tower')) {
    if (!element.querySelector('svg, canvas')) found.push('an empty drawing');
  }
  return [...new Set(found)].slice(0, 12);
}
