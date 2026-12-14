// Adaptador: roda as funções do site (escritas no formato Vercel: handler(req, res)) na Cloudflare.
// A Cloudflare não cobra por transferência de dados e permite uso comercial no plano gratuito.

type Handler = (req: any, res: any) => Promise<any> | any;

export async function runHandler(handler: Handler, request: Request, env: any, extraQuery: Record<string, string> = {}): Promise<Response> {
  // As funções leem as chaves em process.env: copia os segredos do Cloudflare para lá.
  const proc = (globalThis as any).process;
  if (proc?.env && env) for (const k of Object.keys(env)) if (typeof env[k] === 'string') proc.env[k] = env[k];

  const url = new URL(request.url);
  const query: Record<string, string> = {};
  url.searchParams.forEach((v, k) => { query[k] = v; });
  Object.assign(query, extraQuery);

  const headers: Record<string, string> = {};
  request.headers.forEach((v, k) => { headers[k.toLowerCase()] = v; });

  const method = request.method.toUpperCase();
  let body: any = undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const text = await request.text();
    try { body = text ? JSON.parse(text) : {}; } catch { body = text; }
  }

  // GET público com cache da borda (s-maxage): evita refazer a consulta ao banco a cada visita.
  const cache: any = (globalThis as any).caches?.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });
  const cacheavel = method === 'GET' && !headers['authorization'] && !headers['x-cron-key'];
  if (cacheavel && cache) {
    const hit = await cache.match(cacheKey);
    if (hit) return hit;
  }

  const out: { status: number; headers: Headers; body: any } = { status: 200, headers: new Headers(), body: null };
  const res: any = {
    status(n: number) { out.status = n; return res; },
    setHeader(k: string, v: any) { out.headers.set(k, Array.isArray(v) ? v.join(', ') : String(v)); return res; },
    getHeader(k: string) { return out.headers.get(k); },
    json(o: any) { if (!out.headers.has('content-type')) out.headers.set('content-type', 'application/json; charset=utf-8'); out.body = JSON.stringify(o); return res; },
    send(b: any) {
      if (b !== null && typeof b === 'object' && !(b instanceof Uint8Array) && !(b instanceof ArrayBuffer)) return res.json(b);
      out.body = b; return res;
    },
    end(b?: any) { if (b !== undefined) out.body = b; return res; },
  };

  const req: any = { method, headers, query, body, url: url.pathname + url.search };
  try {
    await handler(req, res);
  } catch (e: any) {
    console.error('Erro na função:', e?.message || e);
    return new Response(JSON.stringify({ error: 'Erro interno' }), { status: 500, headers: { 'content-type': 'application/json' } });
  }

  const noBody = out.status === 204 || out.status === 304 || (out.status >= 300 && out.status < 400 && out.body == null);
  const response = new Response(noBody ? null : out.body, { status: out.status, headers: out.headers });

  const cc = out.headers.get('cache-control') || '';
  const m = cc.match(/s-maxage=(\d+)/);
  if (cacheavel && cache && out.status === 200 && m && /public/.test(cc)) {
    const copia = new Response(out.body, { status: 200, headers: new Headers(out.headers) });
    copia.headers.set('cache-control', `public, max-age=${m[1]}`);
    try { await cache.put(cacheKey, copia); } catch { /* sem cache: só fica mais lento */ }
  }
  return response;
}
