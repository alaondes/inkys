// Vercel function: guarda (ou remove) o celular/computador que quer receber avisos de nova compra.
// GET  -> devolve a chave pública VAPID (o navegador precisa dela para se inscrever).
// POST -> { subscription } guarda a inscrição. Só aceita quem está logado no painel E está em PUSH_ADMIN_EMAILS.
// DELETE -> { endpoint } remove a inscrição.
// Banco: Upstash Redis (Vercel Storage). Variáveis: KV_REST_API_URL/KV_REST_API_TOKEN ou UPSTASH_REDIS_REST_URL/TOKEN.

import { createHash } from 'node:crypto';

const FIREBASE_WEB_KEY = 'AIzaSyB0zkgYZAg33H9AOXk2DT8GhPFLnoljXvo'; // chave pública do app web (a mesma do painel)
const HASH_KEY = 'inkys:push_subs';
// Aceita o valor mesmo se vier com o nome da variável, aspas ou espaços colados (erro comum ao copiar a linha inteira).
const envKey = (v?: string) => String(v || '').trim().replace(/^[A-Z_]+s*=s*/, '').replace(/^["']|["']$/g, '').trim();


function redisConf() {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  return url && token ? { url: url.replace(/\/$/, ''), token } : null;
}

async function redis(cmd: any[]): Promise<any> {
  const c = redisConf();
  if (!c) throw new Error('Redis não configurado');
  const r = await fetch(c.url, { method: 'POST', headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('Redis falhou');
  return (await r.json()).result;
}

async function panelEmail(req: any): Promise<string | null> {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${FIREBASE_WEB_KEY}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token })
    });
    if (!r.ok) return null;
    const info: any = await r.json();
    const email = String(info?.users?.[0]?.email || '').toLowerCase();
    const allowed = String(process.env.PUSH_ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    return email && allowed.includes(email) ? email : null;
  } catch { return null; }
}

function deviceLabel(req: any, endpoint: string) {
  const ua = String(req.headers?.['user-agent'] || '');
  const kind = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iOS' : /Windows/i.test(ua) ? 'Windows' : /Mac/i.test(ua) ? 'Mac' : 'Outro';
  let host = '';
  try { host = new URL(endpoint).host; } catch { /* sem host */ }
  return `${kind} ${host}`.trim();
}

export default async function handler(req: any, res: any) {
  const publicKey = envKey(process.env.VAPID_PUBLIC_KEY);
  if (req.method === 'GET') {
    if (!publicKey) return res.status(200).json({ enabled: false });
    return res.status(200).json({ enabled: true, publicKey });
  }
  if (!publicKey || !redisConf()) return res.status(503).json({ error: 'Push não configurado no servidor' });

  const email = await panelEmail(req);
  if (!email) return res.status(401).json({ error: 'Sem permissão' });

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    if (req.method === 'POST') {
      const s = b.subscription;
      if (!s || typeof s.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || !s.keys?.p256dh || !s.keys?.auth) {
        return res.status(400).json({ error: 'Inscrição inválida' });
      }
      const id = createHash('sha256').update(s.endpoint).digest('hex').slice(0, 32);
      await redis(['HSET', HASH_KEY, id, JSON.stringify({ endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth }, email, at: Date.now(), dev: deviceLabel(req, s.endpoint) })]);
      return res.status(200).json({ ok: true });
    }
    if (req.method === 'DELETE') {
      if (typeof b.endpoint !== 'string') return res.status(400).json({ error: 'Endpoint inválido' });
      const id = createHash('sha256').update(b.endpoint).digest('hex').slice(0, 32);
      await redis(['HDEL', HASH_KEY, id]);
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'Método não permitido' });
  } catch {
    return res.status(500).json({ error: 'Erro ao salvar a inscrição' });
  }
}
