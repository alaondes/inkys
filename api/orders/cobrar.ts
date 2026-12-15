// Função do painel: gera (ou mostra de novo) o PIX do Asaas de um pedido ainda não pago.
//
// POST /api/orders/cobrar   (Authorization: Bearer <token do painel>, quem tem permissão de pedidos)
//   { orderId }  ->  { pixCode, pixQrCodeUrl, invoiceUrl, valor }
//
// A cobrança sai com o número do pedido (externalReference). Quando o cliente paga, o Asaas avisa o
// webhook (api/asaas/webhook.ts), que marca o pedido como Pago, lança a contabilidade e manda o e-mail.

import { panelUser, canOrders, getRow, mergeRow } from '../_lib/panel.js';
import { redact } from '../_lib/supabase.js';

const MIN_TOTAL = 5;

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  if (!(await panelUser(req, canOrders))) return res.status(401).json({ error: 'Não autorizado' });

  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Asaas não configurado no servidor.' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || '').trim();
  if (!orderId || orderId.includes('/') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });

  const base = apiKey.includes('hmlg') || apiKey.includes('sandbox') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
  const headers = { 'Content-Type': 'application/json', access_token: apiKey };

  const pixDe = async (paymentId: string) => {
    const r = await fetch(`${base}/payments/${encodeURIComponent(paymentId)}/pixQrCode`, { headers });
    if (!r.ok) return { pixCode: '', pixQrCodeUrl: '' };
    const p: any = await r.json();
    return { pixCode: String(p.payload || ''), pixQrCodeUrl: p.encodedImage ? `data:image/png;base64,${p.encodedImage}` : '' };
  };

  try {
    const order: any = (await getRow('orders', orderId))?.data;
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
    if (order.status !== 'Pendente' && order.status !== 'Orçamento') {
      return res.status(409).json({ error: 'Esse pedido já foi pago ou encerrado.' });
    }
    const valor = Math.round((Number(order.total) || 0) * 100) / 100;
    if (valor < MIN_TOTAL) return res.status(400).json({ error: `O Asaas só cobra a partir de R$ ${MIN_TOTAL},00. O total deste pedido é menor.` });

    // Já existe cobrança aberta? Só mostra o PIX de novo (e acerta o valor, se o total mudou).
    if (order.asaasPaymentId) {
      const atual = await fetch(`${base}/payments/${encodeURIComponent(order.asaasPaymentId)}`, { headers });
      if (atual.ok) {
        const p: any = await atual.json();
        if (['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(p.status)) {
          return res.status(409).json({ error: 'O cliente já pagou este pedido. Atualize a tela.' });
        }
        if (p.status === 'PENDING' || p.status === 'OVERDUE') {
          if (Math.abs(Number(p.value) - valor) > 0.005) {
            const u = await fetch(`${base}/payments/${encodeURIComponent(order.asaasPaymentId)}`, { method: 'PUT', headers, body: JSON.stringify({ value: valor }) });
            if (!u.ok) return res.status(502).json({ error: 'O Asaas não aceitou o novo valor: ' + redact((await u.text()).slice(0, 200)) });
          }
          return res.status(200).json({ ok: true, valor, invoiceUrl: p.invoiceUrl || order.asaasInvoiceUrl || '', ...(await pixDe(order.asaasPaymentId)) });
        }
      }
    }

    const si = order.shippingInfo || {};
    const cpf = String(order.doc || si.cpf || '').replace(/\D/g, '');
    const nome = String(order.customer || '').trim();
    if (!nome) return res.status(400).json({ error: 'O pedido está sem nome do cliente.' });
    const email = String(order.email || si.email || '').trim();
    const telefone = String(order.phone || '').replace(/\D/g, '');

    let clienteId = '';
    if (cpf) {
      const busca = await fetch(`${base}/customers?cpfCnpj=${cpf}`, { headers });
      if (busca.ok) clienteId = ((await busca.json()) as any)?.data?.[0]?.id || '';
    }
    if (!clienteId) {
      const novo = await fetch(`${base}/customers`, {
        method: 'POST', headers,
        body: JSON.stringify({ name: nome, cpfCnpj: cpf || undefined, email: email || undefined, mobilePhone: telefone || undefined, notificationDisabled: true }),
      });
      if (!novo.ok) return res.status(400).json({ error: 'O Asaas não aceitou os dados do cliente: ' + redact((await novo.text()).slice(0, 200)) });
      clienteId = ((await novo.json()) as any).id;
    }

    const venc = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const cobranca = await fetch(`${base}/payments`, {
      method: 'POST', headers,
      body: JSON.stringify({ customer: clienteId, billingType: 'PIX', value: valor, dueDate: venc, description: `Pedido #${orderId} na Inkys`, externalReference: orderId }),
    });
    if (!cobranca.ok) return res.status(400).json({ error: 'O Asaas não criou a cobrança: ' + redact((await cobranca.text()).slice(0, 200)) });
    const pago: any = await cobranca.json();

    const pix = await pixDe(pago.id);
    await mergeRow('orders', orderId, { asaasPaymentId: pago.id, asaasInvoiceUrl: pago.invoiceUrl || '', paymentMethod: order.paymentMethod || 'PIX', updatedAt: new Date().toISOString() });
    return res.status(200).json({ ok: true, valor, invoiceUrl: pago.invoiceUrl || '', ...pix });
  } catch (err) {
    console.error('cobrar error', redact(err));
    return res.status(500).json({ error: 'Não foi possível gerar o PIX agora.' });
  }
}
