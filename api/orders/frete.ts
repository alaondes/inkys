// Função do painel: muda o frete de um pedido (cobrar, não cobrar ou outro valor) e refaz o total.
//
// POST /api/orders/frete   (Authorization: Bearer <token do painel>, quem tem permissão de pedidos)
//   { orderId, modo: 'gratis' | 'pago', valor }
//
// Só pedidos ainda não pagos (Pendente ou Orçamento). Se o pedido já tem uma cobrança aberta no Asaas,
// o valor dela também é atualizado, para o cliente não pagar o valor antigo.

import { panelUser, canOrders, getRow, mergeRow } from '../_lib/panel.js';
import { redact } from '../_lib/supabase.js';

const arredonda = (v: number) => Math.round(v * 100) / 100;

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  if (!(await panelUser(req, canOrders))) return res.status(401).json({ error: 'Não autorizado' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || '').trim();
  if (!orderId || orderId.includes('/') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });
  const modo = body.modo === 'gratis' ? 'gratis' : body.modo === 'pago' ? 'pago' : '';
  if (!modo) return res.status(400).json({ error: 'Escolha cobrar ou não cobrar o frete.' });
  const novo = modo === 'gratis' ? 0 : arredonda(Number(body.valor));
  if (!Number.isFinite(novo) || novo < 0 || novo > 2000 || (modo === 'pago' && novo === 0)) {
    return res.status(400).json({ error: 'Valor do frete inválido.' });
  }

  try {
    const order: any = (await getRow('orders', orderId))?.data;
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
    if (order.status !== 'Pendente' && order.status !== 'Orçamento') {
      return res.status(409).json({ error: 'Esse pedido já foi pago. Para devolver o frete, faça o estorno no Asaas.' });
    }
    const si = order.shippingInfo || {};
    const modoAtual = order.shippingMode || si.mode || '';
    if (modoAtual === 'retirada') return res.status(409).json({ error: 'Pedido de retirada não tem frete.' });

    const antigo = Number(order.shippingCost ?? si.shippingCost ?? si.cost ?? 0) || 0;
    const total = arredonda((Number(order.total) || 0) - antigo + novo);
    if (!(total > 0)) return res.status(400).json({ error: 'O total do pedido não pode ficar zerado.' });

    // Cobrança aberta no Asaas: atualiza o valor antes de gravar o pedido
    let asaas: 'sem-cobranca' | 'atualizada' = 'sem-cobranca';
    const chave = process.env.ASAAS_API_KEY;
    if (order.asaasPaymentId && chave) {
      const base = chave.includes('hmlg') || chave.includes('sandbox') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
      const cab = { 'Content-Type': 'application/json', access_token: chave, 'User-Agent': 'inkys-loja' };
      const atual = await fetch(`${base}/payments/${encodeURIComponent(order.asaasPaymentId)}`, { headers: cab });
      if (atual.ok) {
        const p: any = await atual.json();
        if (p.status === 'PENDING' || p.status === 'OVERDUE') {
          const r = await fetch(`${base}/payments/${encodeURIComponent(order.asaasPaymentId)}`, { method: 'PUT', headers: cab, body: JSON.stringify({ value: total }) });
          if (!r.ok) return res.status(502).json({ error: 'O Asaas não aceitou o novo valor da cobrança: ' + redact((await r.text()).slice(0, 200)) });
          asaas = 'atualizada';
        } else if (['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'].includes(p.status)) {
          return res.status(409).json({ error: 'O cliente acabou de pagar este pedido. Atualize a tela.' });
        }
      }
    }

    // Cobrança do restante (depois da entrada paga): acompanha o novo total
    const entradaPaga = Number(order.entradaPaga?.valor) || 0;
    if (order.asaasRestanteId && entradaPaga > 0 && chave) {
      const base = chave.includes('hmlg') || chave.includes('sandbox') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
      const cab = { 'Content-Type': 'application/json', access_token: chave, 'User-Agent': 'inkys-loja' };
      const r0 = await fetch(`${base}/payments/${encodeURIComponent(order.asaasRestanteId)}`, { headers: cab });
      if (r0.ok) {
        const p: any = await r0.json();
        if (p.status === 'PENDING' || p.status === 'OVERDUE') {
          const r = await fetch(`${base}/payments/${encodeURIComponent(order.asaasRestanteId)}`, { method: 'PUT', headers: cab, body: JSON.stringify({ value: arredonda(total - entradaPaga) }) });
          if (!r.ok) return res.status(502).json({ error: 'O Asaas não aceitou o novo valor do restante: ' + redact((await r.text()).slice(0, 200)) });
          asaas = 'atualizada';
        }
      }
    }

    await mergeRow('orders', orderId, {
      total,
      shippingMode: modo,
      shippingCost: novo,
      shippingInfo: { ...si, mode: modo, cost: novo, shippingCost: novo },
      freteEditadoEm: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    if (order.trackToken) {
      try { await mergeRow('order_tracking', String(order.trackToken), { total, updatedAt: new Date().toISOString() }); } catch { /* página pública é só um espelho */ }
    }
    return res.status(200).json({ ok: true, total, frete: novo, modo, asaas });
  } catch (err) {
    console.error('frete error', redact(err));
    return res.status(500).json({ error: 'Não foi possível mudar o frete agora.' });
  }
}
