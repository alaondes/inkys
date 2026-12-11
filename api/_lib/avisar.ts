// Avisa o dono por push (celulares inscritos no painel) e/ou Telegram. O que não estiver configurado é ignorado.
// Mesmas variáveis de api/notify/order.ts: VAPID_*, Redis (KV_REST_API_*), TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID.
import * as webpush from 'web-push';

const HASH_KEY = 'inkys:push_subs';
const envKey = (v?: string) => String(v || '').trim().replace(/^[A-Z_]+s*=s*/, '').replace(/^["']|["']$/g, '').trim();

async function redis(cmd: any[]): Promise<any> {
  const url = String(process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL || '').replace(/\/$/, '');
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('redis');
  return (await r.json()).result;
}

async function push(titulo: string, texto: string, url: string) {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:inkysbr@gmail.com', envKey(process.env.VAPID_PUBLIC_KEY), envKey(process.env.VAPID_PRIVATE_KEY));
  const flat: string[] = (await redis(['HGETALL', HASH_KEY])) || [];
  const payload = JSON.stringify({ title: titulo, body: texto, url });
  await Promise.all(Array.from({ length: Math.floor(flat.length / 2) }, async (_, k) => {
    let sub: any;
    try { sub = JSON.parse(flat[k * 2 + 1]); } catch { return; }
    try {
      await webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 3600, urgency: 'high' });
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) await redis(['HDEL', HASH_KEY, flat[k * 2]]).catch(() => {});
    }
  }));
}

/** Nunca lança erro: um aviso que falha não pode atrapalhar quem chamou. */
export async function avisar(titulo: string, texto: string, url = '/admin') {
  const limpar = (v: string, max: number) => v.replace(/[\r\n\t]+/g, ' ').replace(/[<>&]/g, '').trim().slice(0, max);
  const t = limpar(titulo, 80), x = limpar(texto, 200);
  const telegram = process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID;
  const pushLigado = process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && (process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL);
  await Promise.allSettled([
    telegram
      ? fetch(`https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: process.env.TELEGRAM_CHAT_ID, text: `${t}\n${x}\nhttps://www.inkys.com.br${url}`, disable_web_page_preview: true }),
        })
      : null,
    pushLigado ? push(t, x, url) : null,
  ]);
}
