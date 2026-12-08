// Vercel function: avisa no Telegram quando entra uma compra no site.
// Precisa de TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID na Vercel; sem elas, não faz nada (responde ok).
// O navegador envia só dados de resumo; o texto é limpo e limitado para não virar spam ou injeção.

const clean = (v: any, max: number) =>
  String(v ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[<>&]/g, '').trim().slice(0, max);

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Método não permitido' });
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) return res.status(200).json({ ok: true, skipped: 'telegram não configurado' });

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

    const r = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text, disable_web_page_preview: true })
    });
    if (!r.ok) return res.status(502).json({ error: 'Falha ao avisar no Telegram' });
    return res.status(200).json({ ok: true });
  } catch {
    return res.status(500).json({ error: 'Erro ao avisar' });
  }
}
