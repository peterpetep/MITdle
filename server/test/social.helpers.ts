// Shared setup for the social suites (agent C). Route tests sign in by sending
// `x-test-user: <userId>`; each suite mocks auth/middleware's loadSession to read it
// (see social.test.ts) so they don't depend on the real session code.
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createApp } from '../src/app';
import type { DB } from '../src/db/client';

export function makeClient(db: DB) {
  const dist = mkdtempSync(join(tmpdir(), 'mitdle-dist-'));
  writeFileSync(join(dist, 'index.html'), '<!doctype html><html><head><title>MITdle</title></head><body></body></html>');
  const app = createApp({ db, distDir: dist });
  const call = async <T = any>(method: string, path: string, as?: string | null, body?: unknown) => {
    const headers: Record<string, string> = { origin: 'http://localhost:8080' };
    if (as) headers['x-test-user'] = as;
    if (method !== 'GET') headers['content-type'] = 'application/json';
    const res = await app.request(path, {
      method,
      headers,
      body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    });
    const text = await res.text();
    return { status: res.status, body: (text ? JSON.parse(text) : undefined) as T };
  };
  return {
    app,
    get: <T = any>(path: string, as?: string | null) => call<T>('GET', path, as),
    post: <T = any>(path: string, as?: string | null, body?: unknown) => call<T>('POST', path, as, body),
    del: <T = any>(path: string, as?: string | null, body?: unknown) => call<T>('DELETE', path, as, body),
  };
}
