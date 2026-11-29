/**
 * Cloudflare Worker Cron Keepalive for Crown & Wyrm (infova.online / Render).
 * Deploy on Cloudflare Workers Free Plan to ping /api/health every 5 minutes
 * and keep the Render instance warm without relying on edge cache.
 */
export default {
  async scheduled(_event, env, ctx) {
    const targetUrl = (env && env.TARGET_HEALTH_URL) || 'https://infova.online/api/health';

    ctx.waitUntil(
      (async () => {
        const res = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            'User-Agent': 'CrownAndWyrm-Cloudflare-Keepalive/1.0',
            'Cache-Control': 'no-cache',
          },
          cf: {
            cacheTtl: 0,
            cacheEverything: false,
          },
        });

        if (!res.ok) {
          console.error(`Keepalive ping failed (${res.status}) for ${targetUrl}`);
        } else {
          const text = await res.text();
          console.log(`Keepalive OK (${res.status}): ${text.slice(0, 160)}`);
        }
      })()
    );
  },

  async fetch(request, env) {
    const targetUrl = (env && env.TARGET_HEALTH_URL) || 'https://infova.online/api/health';
    const url = new URL(request.url);
    if (url.pathname === '/ping') {
      const upstream = await fetch(targetUrl, {
        cf: { cacheTtl: 0, cacheEverything: false },
      });
      return new Response(await upstream.text(), {
        status: upstream.status,
        headers: {
          'content-type': 'application/json',
          'cache-control': 'no-store',
        },
      });
    }
    return new Response(
      JSON.stringify({ ok: true, worker: 'crown-wyrm-keepalive', targetUrl }),
      { headers: { 'content-type': 'application/json' } }
    );
  },
};
