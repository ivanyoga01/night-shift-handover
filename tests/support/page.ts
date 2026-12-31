import { readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { JSDOM } from 'jsdom';
import type { ModelClient } from '../../src/common/types.js';
import { createApp } from '../../src/app.js';

const file = (name: string) => readFileSync(new URL(`../../public/${name}`, import.meta.url), 'utf8');

/** Runs the real page script in a DOM, against the real service on a free port. */
export const openPage = async (model: ModelClient) => {
  const server = createApp({ model }).listen(0, '127.0.0.1');
  await new Promise((resolve) => { server.once('listening', resolve); });
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

  // Scripts may run, so that an injected one would be noticed.
  const { window } = new JSDOM(file('index.html').replace(/<script\b[^>]*><\/script>/, ''), { url: `${origin}/`, runScripts: 'dangerously', pretendToBeVisual: true });
  const page = {
    window,
    document: window.document,
    /** Replaced by tests that need another answer. */
    fetch: (url: string, init?: RequestInit): Promise<Response> => fetch(new URL(url, origin), init),
    async close() { window.close(); await new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }); },
    byRole: (selector: string, text: RegExp) => [...window.document.querySelectorAll<HTMLElement>(selector)].find((e) => text.test(e.textContent ?? ''))!,
    async submit() {
      window.document.querySelector('form')!.dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    },
    async settled() {
      for (let i = 0; i < 300; i += 1) {
        await new Promise((resolve) => { setTimeout(resolve, 10); });
        if (window.document.querySelector('main')!.getAttribute('aria-busy') === 'false') return;
      }
      throw new Error('the page is still loading');
    },
    paste(data: unknown) {
      const own = window.document.querySelector<HTMLInputElement>('input[value="own"]')!;
      own.checked = true;
      own.dispatchEvent(new window.Event('change', { bubbles: true }));
      const box = window.document.querySelector('textarea')!;
      box.value = typeof data === 'string' ? data : JSON.stringify(data);
      box.dispatchEvent(new window.Event('input', { bubbles: true }));
    },
  };
  Object.defineProperty(window, 'fetch', { value: (url: string, init?: RequestInit) => {
    // The signal of the page belongs to another realm and Node refuses it.
    const { signal: _signal, ...rest } = init ?? {};
    return page.fetch(url, rest);
  } });
  window.eval(file('app.js'));
  return page;
};
