// Vercel function: avisa quando entra uma compra no site — por push (celulares inscritos no painel) e/ou Telegram.
// Push: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e Redis (KV_REST_API_URL/TOKEN). Telegram: TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID.
// O que não estiver configurado é ignorado (responde ok).
import * as webpush from 'web-push';
// O navegador envia só dados de resumo; o texto é limpo e limitado para não virar spam ou injeção.

const clean = (v: any, max: number) =>
  String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[<>&]/g, '').trim().slice(0, max);

const HASH_KEY = 'inkys:push_subs';
// Aceita o valor mesmo se vier com o nome da variável, aspas ou espaços colados (erro comum ao copiar a linha inteira).
const envKey = (v?: string) => String(v || '').trim().replace(/^[A-Z_]+s*=s*/, '').replace(/^["']|["']$/g, '').trim();

function redisUrl() { return process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL; }
async function redis(cmd: any[]): Promise<any> {
  const url = String(redisUrl() || '').replace(/\/$/, '');
  const token = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  const r = await fetch(url, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }, body: JSON.stringify(cmd) });
  if (!r.ok) throw new Error('redis');
  return (await r.json()).result;
}

async function sendPush(title: string, body: string): Promise<{ subs: number; sent: number; devs: string[]; failed: { status?: number; msg?: string }[] }> {
  webpush.setVapidDetails(process.env.VAPID_SUBJECT || 'mailto:inkysbr@gmail.com', envKey(process.env.VAPID_PUBLIC_KEY), envKey(process.env.VAPID_PRIVATE_KEY));
  const flat: string[] = (await redis(['HGETALL', HASH_KEY])) || [];
  const payload = JSON.stringify({ title, body, url: '/admin/orders' });
  const jobs: Promise<void>[] = [];
  const out = { subs: Math.floor(flat.length / 2), sent: 0, devs: [] as string[], failed: [] as { status?: number; msg?: string }[] };
  for (let i = 0; i < flat.length; i += 2) {
    const id = flat[i];
    let sub: any;
    try { sub = JSON.parse(flat[i + 1]); } catch { continue; }
    out.devs.push(String(sub.dev || 'antigo (sem tipo)'));
    jobs.push(
      webpush.sendNotification({ endpoint: sub.endpoint, keys: sub.keys }, payload, { TTL: 3600, urgency: 'high' })
        .then(() => { out.sent++; })
        .catch(async (e: any) => {
          out.failed.push({ status: e?.statusCode, msg: String(e?.body || e?.message || '').slice(0, 80) });
          if (e?.statusCode === 404 || e?.statusCode === 410) await redis(['HDEL', HASH_KEY, id]).catch(() => {});
        })
    );
  }
  await Promise.all(jobs);
  return out;
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  const pushOn = !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && redisUrl());
  if (!(token && chatId) && !pushOn) return res.status(200).json({ ok: true, skipped: 'nenhum aviso configurado' });

  try {
    const b = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
    const orderId = clean(b.orderId, 40);
    if (!/^[A-Za-z0-9_-]{3,40}$/.test(orderId)) return res.status(400).json({ error: 'Pedido inválido' });
    const total = Number(b.total);
    const totalTxt = Number.isFinite(total) && total >= 0 && total < 100000 ? `R$ ${total.toFixed(2).replace('.', ',')}` : '-';
    const items = Array.isArray(b.items) ? b.items.slice(0, 6).map((i: any) => `• ${clean(i?.quantity, 4)}x ${clean(i?.name, 60)}`) : [];
    const text = [
      `🛒 Nova compra no site!`,
      `Pedido: ${orderId}`,
      `Cliente: ${clean(b.customer, 60) || '-'}`,
      `Total: ${totalTxt}`,
      b.payment ? `Pagamento: ${clean(b.payment, 30)}` : '',
      ...items,
      `Abrir painel: https://www.inkys.com.br/admin/orders`
    ].filter(Boolean).join('\n');

    let pushInfo: any = null;
    const results = await Promise.allSettled([
      token && chatId
        ? fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
          }).then(r => { if (!r.ok) throw new Error('telegram'); })
        : Promise.resolve(),
      pushOn ? sendPush(`🛒 Nova compra! ${totalTxt}`, `${clean(b.customer, 60) || 'Cliente'} · ${orderId}`).then(r => { pushInfo = r; }) : Promise.resolve()
    ]);
    if (results.every(r => r.status === 'rejected')) return res.status(502).json({ error: 'Falha ao avisar' });
    const pushErr = results[1].status === 'rejected' ? String((results[1] as any).reason?.message || 'erro').slice(0, 80) : undefined;
    return res.status(200).json({ ok: true, push: pushInfo, pushErr });
  } catch {
    return res.status(500).json({ error: 'Erro ao avisar' });
  }
}
