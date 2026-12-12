// The custom-domain proxy: the app side (canonical redirect, forwarded client IP) and the
// Cloudflare Worker itself, with the Hyades origin faked by a stubbed fetch.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Hono } from 'hono';
import { canonicalHost, proxiedClientIp, viaTrustedProxy } from '../src/lib/proxy';
import worker from '../../deploy/cloudflare/worker.js';

const SECRET = 's'.repeat(32);

function appWith(secret?: string) {
  const app = new Hono();
  app.use('*', canonicalHost({ secret, appUrl: 'https://mitdle.com' }));
  app.all('*', (c) =>
    c.json({ trusted: viaTrustedProxy(c, secret), ip: proxiedClientIp(c, secret) }),
  );
  return app;
}

describe('canonicalHost', () => {
  it('does nothing without PROXY_SECRET', async () => {
    const r = await appWith(undefined).request('https://mitdle.sipb.cloud/u/beaver');
    expect(r.status).toBe(200);
  });

  it('redirects direct sipb.cloud visits to APP_URL, keeping path, query and method', async () => {
    const r = await appWith(SECRET).request('https://mitdle.sipb.cloud/u/beaver?x=1');
    expect(r.status).toBe(308);
    expect(r.headers.get('location')).toBe('https://mitdle.com/u/beaver?x=1');
    const p = await appWith(SECRET).request('https://mitdle.sipb.cloud/api/x', { method: 'POST' });
    expect(p.status).toBe(308);
  });

  it('serves requests that carry the secret, and trusts their forwarded IP', async () => {
    const r = await appWith(SECRET).request('https://mitdle.sipb.cloud/', {
      headers: { 'x-mitdle-proxy': SECRET, 'x-mitdle-client-ip': '18.0.0.7' },
    });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ trusted: true, ip: '18.0.0.7' });
  });

  it('ignores a wrong secret and a spoofed IP header', async () => {
    const r = await appWith(SECRET).request('https://mitdle.com/', {
      headers: { 'x-mitdle-proxy': 'nope', 'x-mitdle-client-ip': '1.2.3.4' },
    });
    expect(r.status).toBe(200); // Host is already canonical
    expect(await r.json()).toEqual({ trusted: false, ip: null });
  });
});

describe('Cloudflare Worker', () => {
  const env = { ORIGIN: 'https://mitdle.sipb.cloud', CANONICAL_HOST: 'mitdle.com', PROXY_SECRET: SECRET };
  afterEach(() => vi.unstubAllGlobals());

  function stubOrigin(handler: (req: Request) => Response) {
    const seen: Request[] = [];
    vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
      const req = new Request(input, { ...init, duplex: 'half' } as RequestInit);
      seen.push(req);
      return handler(req);
    });
    return seen;
  }

  it('redirects www to the apex', async () => {
    const r = await worker.fetch(new Request('https://www.mitdle.com/leaderboard?a=1'), env);
    expect(r.status).toBe(301);
    expect(r.headers.get('location')).toBe('https://mitdle.com/leaderboard?a=1');
  });

  it('forwards to the origin with the secret, client IP and original Origin/cookies', async () => {
    const seen = stubOrigin(() => new Response('ok', { headers: { 'set-cookie': 'mitdle_session=x; Path=/; HttpOnly' } }));
    const r = await worker.fetch(
      new Request('https://mitdle.com/api/auth/start?q=1', {
        method: 'POST',
        body: '{"email":"a@mit.edu"}',
        headers: {
          'content-type': 'application/json',
          origin: 'https://mitdle.com',
          cookie: 'mitdle_session=old',
          'cf-connecting-ip': '18.0.0.7',
          'x-mitdle-client-ip': '6.6.6.6',
        },
      }),
      env,
    );
    expect(r.status).toBe(200);
    expect(r.headers.get('set-cookie')).toContain('mitdle_session=x');
    const up = seen[0];
    expect(up.url).toBe('https://mitdle.sipb.cloud/api/auth/start?q=1');
    expect(up.method).toBe('POST');
    expect(await up.text()).toBe('{"email":"a@mit.edu"}');
    expect(up.headers.get('x-mitdle-proxy')).toBe(SECRET);
    expect(up.headers.get('x-mitdle-client-ip')).toBe('18.0.0.7');
    expect(up.headers.get('origin')).toBe('https://mitdle.com');
    expect(up.headers.get('cookie')).toBe('mitdle_session=old');
  });

  it('rewrites redirects that point at the Hyades name', async () => {
    stubOrigin(() => new Response(null, { status: 302, headers: { location: 'https://mitdle.sipb.cloud/u/beaver' } }));
    const r = await worker.fetch(new Request('https://mitdle.com/me'), env);
    expect(r.status).toBe(302);
    expect(r.headers.get('location')).toBe('https://mitdle.com/u/beaver');
  });

  it('fails with 502 instead of looping when the origin bounces the request back', async () => {
    stubOrigin(() => new Response(null, { status: 308, headers: { location: 'https://mitdle.com/me' } }));
    const r = await worker.fetch(new Request('https://mitdle.com/me'), env);
    expect(r.status).toBe(502);
  });

  it('refuses to run without the secret', async () => {
    const r = await worker.fetch(new Request('https://mitdle.com/'), { ...env, PROXY_SECRET: '' });
    expect(r.status).toBe(500);
  });
});
