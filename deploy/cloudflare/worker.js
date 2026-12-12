// Cloudflare Worker for the custom domain: serves mitdle.com by proxying to the Hyades
// address (ORIGIN, e.g. https://mitdle.sipb.cloud). Cloudflare holds the TLS certificate for
// mitdle.com; the fetch to ORIGIN is an ordinary HTTPS request (SNI and Host are the
// sipb.cloud name), so Hyades routes it like any other visitor.
//
// Vars (wrangler.toml): ORIGIN, CANONICAL_HOST. Secret: PROXY_SECRET (`wrangler secret put`),
// the same value as PROXY_SECRET in .env.hyades. See server/src/lib/proxy.ts for the app side.

const SECRET_HEADER = 'x-mitdle-proxy';
const CLIENT_IP_HEADER = 'x-mitdle-client-ip';

export default {
  /** @param {Request} request @param {{ ORIGIN: string, CANONICAL_HOST: string, PROXY_SECRET: string }} env */
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = new URL(env.ORIGIN);

    // www.mitdle.com (or any other name routed here) → https://mitdle.com, same path.
    if (env.CANONICAL_HOST && url.host !== env.CANONICAL_HOST) {
      url.host = env.CANONICAL_HOST;
      url.protocol = 'https:';
      return Response.redirect(url.href, 301);
    }
    if (!env.PROXY_SECRET) {
      return new Response('MITdle proxy is missing PROXY_SECRET (wrangler secret put PROXY_SECRET).', { status: 500 });
    }

    const target = new URL(url.pathname + url.search, origin);
    const headers = new Headers(request.headers);
    headers.set(SECRET_HEADER, env.PROXY_SECRET);
    headers.set(CLIENT_IP_HEADER, request.headers.get('cf-connecting-ip') ?? '');
    headers.set('x-forwarded-host', url.host);
    headers.set('x-forwarded-proto', 'https');
    headers.delete('host');

    const upstream = await fetch(target, {
      method: request.method,
      headers,
      body: request.method === 'GET' || request.method === 'HEAD' ? undefined : request.body,
      redirect: 'manual',
    });

    const location = upstream.headers.get('location');
    if (location) {
      const loc = new URL(location, target);
      // The app redirecting straight back here means it didn't see the secret header
      // (wrong PROXY_SECRET, or the header was stripped on the way). Fail loudly, not in a loop.
      if (loc.host === url.host && loc.pathname === url.pathname && loc.search === url.search) {
        return new Response(
          'MITdle origin refused the proxy: check that PROXY_SECRET matches in the Worker and on Hyades.',
          { status: 502 },
        );
      }
      // Any redirect to the Hyades name is shown as the public name.
      if (loc.host === origin.host) {
        loc.protocol = url.protocol;
        loc.host = url.host;
        const res = new Response(upstream.body, upstream);
        res.headers.set('location', loc.href);
        return res;
      }
    }
    return upstream;
  },
};
