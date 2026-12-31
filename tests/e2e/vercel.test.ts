import { spawn } from 'node:child_process';
import { cpSync, existsSync, globSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import type { Express } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { readConfig } from '../../src/config.js';

const settings = JSON.parse(readFileSync('vercel.json', 'utf8'));

describe('Vercel', () => {
  it('finds the entry file that exports the finished app', async () => {
    // The order and the pattern that @vercel/express uses. The first match wins.
    const names = ['app', 'index', 'server', 'src/app', 'src/index', 'src/server'];
    const files = names.flatMap((name) => ['js', 'cjs', 'mjs', 'ts', 'cts', 'mts'].map((extension) => `${name}.${extension}`));
    const entry = files.find((file) => existsSync(file) && /(?:from|require|import)\s*(?:\(\s*)?["']express["']/.test(readFileSync(file, 'utf8')));
    expect(entry).toBe('server.ts');

    const { default: app } = await import('../../server.js') as { default: Express };
    expect((await request(app).get('/health')).body).toEqual({ status: 'ok' });
    expect((await request(app).get('/sample/events.json')).status).toBe(200);
  });

  it('gives the function more time than the model gets', async () => {
    const { config } = await import('../../server.js') as { config: { maxDuration: number } };
    expect(config.maxDuration * 1000).toBeGreaterThan(readConfig({}).modelTimeoutMs + 10_000);
  });

  it('answers the page and the sample with only the files that Vercel puts into the function', async () => {
    // On Vercel the function owns "/" and wins against public/index.html, so it must have that file itself.
    const folder = mkdtempSync(join(tmpdir(), 'vercel-function-'));
    const files = globSync(settings.functions['server.ts'].includeFiles, { withFileTypes: true }).filter((f) => f.isFile()).map((f) => join(f.parentPath, f.name));
    for (const path of ['server.ts', 'src', 'package.json', 'tsconfig.json', ...files]) cpSync(path, join(folder, path), { recursive: true });
    symlinkSync(resolve('node_modules'), join(folder, 'node_modules'), 'junction');
    writeFileSync(join(folder, 'run.ts'), "import app from './server.js';\nconst s = app.listen(0, '127.0.0.1', () => { console.log(`port ${(s.address() as { port: number }).port}`); });\n");
    const child = spawn(process.execPath, ['--import', 'tsx', 'run.ts'], { cwd: folder, stdio: ['ignore', 'pipe', 'inherit'] });
    try {
      const port = await new Promise<string>((found, reject) => {
        child.stdout.on('data', (data) => { const port = /port (\d+)/.exec(String(data))?.[1]; if (port) found(port); });
        child.once('exit', () => { reject(new Error('the function did not start')); });
      });
      const get = (path: string) => fetch(`http://127.0.0.1:${port}${path}`);
      const root = await get('/');
      expect(root.status).toBe(200);
      expect(root.headers.get('content-type')).toMatch(/text\/html/);
      expect(await root.text()).toBe(readFileSync('public/index.html', 'utf8'));
      for (const { key, value } of settings.headers[0].headers) expect(root.headers.get(key)).toBe(value);
      for (const path of ['/sample/events.json', '/sample/night-logs.md']) expect((await get(path)).status, path).toBe(200);
      expect((await get('/docs/assessment/BRIEF.md')).status).toBe(404);
    } finally {
      const stopped = new Promise((done) => { child.once('exit', done); });
      child.kill();
      await stopped;
      // The link first, so that nothing can follow it into the real folder.
      rmSync(join(folder, 'node_modules'));
      rmSync(folder, { recursive: true, force: true });
    }
  }, 20_000);

  it('sends the same security headers for files that never reach Express', async () => {
    const { default: app } = await import('../../server.js') as { default: Express };
    const { headers } = await request(app).get('/');
    expect(settings.headers[0].source).toBe('/(.*)');
    expect(settings.headers[0].headers).toHaveLength(3);
    for (const { key, value } of settings.headers[0].headers) expect(headers[key.toLowerCase()]).toBe(value);
  });
});
