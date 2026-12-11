// Vercel function: tudo o que a loja pública (visitante sem login) precisa do banco.
// O visitante nunca acessa as tabelas direto: passa por aqui, e este arquivo usa a chave secreta.
//
//   GET  /api/store?a=coupon&code=ABC      -> cupom (só se existir e estiver ativo)
//   GET  /api/store?a=track&token=XYZ      -> página "Acompanhe seu pedido"
//   GET  /api/store?a=doc&id=ID            -> documento/orçamento compartilhado por link
//   GET  /api/store?a=shipping             -> opções de frete configuradas
//   POST /api/store  {a:'order-id', items} -> confere estoque e reserva o número do pedido
//   POST /api/store  {a:'order', ...}      -> grava pedido, rastreio, cliente, estoque e cupom

import { sb, sbConfig, redact, revive } from './_lib/supabase.js';
import { couponProblem, priceCheck, shippingFloor } from './_lib/pricing.js';

const ORDER_ID = /^[A-Za-z0-9]{2,6}-\d{1,9}$/;
const TOKEN = /^[a-f0-9]{16,64}$/;

const stamp = (d = new Date()) => ({ __tipo: 'timestamp', iso: d.toISOString() });
const q = (v: string) => encodeURIComponent(v);
const fail = (status: number, message: string) => Object.assign(new Error(message), { status });

async function getRow(table: string, id: string) {
  const rows = await sb(`${table}?id=eq.${q(id)}&select=id,data`);
  return rows?.[0] as { id: string; data: any } | undefined;
}

// Confere se cada item do carrinho existe e tem estoque suficiente. Devolve o primeiro problema, se houver.
async function stockProblem(items: any[]): Promise<string | null> {
  for (const it of items) {
    if (!it?.id) continue;
    const row = await getRow('products', String(it.id));
    if (!row) continue; // item avulso/personalizado: sem controle de estoque
    const stock = row.data?.stock;
    const qty = Number(it.quantity) || 1;
    if (typeof stock === 'number' && stock < qty) {
      return stock > 0
        ? `"${row.data?.name || it.name}": restam apenas ${stock} unidade(s). Ajuste a quantidade no carrinho.`
        : `"${row.data?.name || it.name}" acabou de esgotar. Remova do carrinho para continuar.`;
    }
  }
  return null;
}

async function rpc(fn: string, args: any) {
  return sb(`rpc/${fn}`, { method: 'POST', body: args });
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sbConfig()) return res.status(503).json({ error: 'Supabase não configurado' });
  try {
    if (req.method === 'GET') {
      const a = String(req.query?.a || '');

      if (a === 'coupon') {
        const code = String(req.query?.code || '').trim().toUpperCase();
        if (!code || code.length > 40) return res.status(200).json({ coupon: null });
        const rows = await sb(`coupons?data->>code=eq.${q(code)}&select=id,data&limit=1`);
        const row = rows?.[0];
        if (!row) return res.status(200).json({ coupon: null });
        return res.status(200).json({ coupon: { id: row.id, ...revive(row.data) } });
      }

      if (a === 'track') {
        const token = String(req.query?.token || '');
        if (!TOKEN.test(token)) return res.status(200).json({ tracking: null });
        const row = await getRow('order_tracking', token);
        return res.status(200).json({ tracking: row ? revive(row.data) : null });
      }

      if (a === 'doc') {
        const id = String(req.query?.id || '');
        if (!id || id.length > 80) return res.status(200).json({ document: null });
        const row = await getRow('documents', id);
        const settings = await getRow('config', 'settings');
        return res.status(200).json({
          document: row ? { id: row.id, ...revive(row.data) } : null,
          settings: settings ? revive(settings.data) : null,
        });
      }

      if (a === 'shipping') {
        const row = await getRow('settings', 'general');
        return res.status(200).json({ shipping: row?.data?.shipping || null });
      }

      return res.status(400).json({ error: 'Ação desconhecida' });
    }

    if (req.method !== 'POST') return res.status(405).json({ error: 'Use GET ou POST' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (body.a === 'order-id') {
      const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
      const pc = await priceCheck(items);
      if (pc.problem) return res.status(409).json({ error: pc.problem });
      const problem = await stockProblem(items);
      if (problem) return res.status(409).json({ error: problem });
      const cProblem = await couponProblem(String(body.couponId || ''), items, String(body.email || ''), String(body.phone || ''), Number(body.couponDiscount) || 0);
      if (cProblem) return res.status(409).json({ error: cProblem });
      const orderId = await rpc('next_order_id', { p_status: 'Pendente', p_store: String(body.storeName || 'Inkys').slice(0, 40) });
      return res.status(200).json({ orderId });
    }

    if (body.a === 'order') {
      const orderId = String(body.orderId || '');
      const trackToken = String(body.trackToken || '');
      const order = body.order;
      if (!ORDER_ID.test(orderId)) throw fail(400, 'Número de pedido inválido');
      if (!TOKEN.test(trackToken)) throw fail(400, 'Código de acompanhamento inválido');
      if (!order || typeof order !== 'object' || !Array.isArray(order.items) || !order.items.length || order.items.length > 100)
        throw fail(400, 'Pedido inválido');
      if (await getRow('orders', orderId)) throw fail(409, 'Este pedido já foi registrado');

      const items = order.items as any[];
      const pc = await priceCheck(items);
      if (pc.problem) throw fail(409, pc.problem);
      const piso = pc.floorSub * 0.9 - (Number(order.shippingInfo?.couponDiscount) || 0) + (await shippingFloor()) - 0.05; // 0,9 = desconto máximo do PIX
      if (Number(order.total) < piso) throw fail(409, 'O total do pedido não confere. Atualize a página e refaça o carrinho.');
      const problem = await stockProblem(items);
      if (problem) throw fail(409, problem);
      const cProblem = await couponProblem(String(body.couponId || ''), items, String(order.email || order.shippingInfo?.email || ''), String(order.phone || order.shippingInfo?.phone || ''), Number(order.shippingInfo?.couponDiscount) || 0);
      if (cProblem) throw fail(409, cProblem);

      const now = new Date();
      const firstName = String(order.customer || '').trim().split(' ')[0] || '';
      const ops: any[] = [
        // O status, a data e o código de acompanhamento são sempre definidos aqui, nunca pelo navegador.
        { op: 'set', t: 'orders', id: orderId, data: { ...order, trackToken, status: 'Pendente', date: stamp(now) } },
        {
          op: 'set', t: 'order_tracking', id: trackToken,
          data: {
            orderId, status: 'Pendente', stage: 'Aguardando Arte / Aprovação', trackingCode: '', firstName,
            items: items.map(i => ({ name: String(i.name || ''), quantity: Number(i.quantity) || 1 })),
            total: Number(order.total) || 0, createdAt: now.toISOString(), updatedAt: now.toISOString(),
          },
        },
      ];

      for (const it of items) {
        if (!it?.id) continue;
        const row = await getRow('products', String(it.id));
        if (row && typeof row.data?.stock === 'number') {
          ops.push({ op: 'update', t: 'products', id: String(it.id), data: { stock: { __op: 'increment', n: -(Number(it.quantity) || 1) } } });
        }
      }

      if (body.couponId) {
        const c = await getRow('coupons', String(body.couponId));
        if (c) ops.push({ op: 'update', t: 'coupons', id: String(body.couponId), data: { usedCount: { __op: 'increment', n: 1 } } });
      }

      const si = order.shippingInfo || {};
      const identifier = String(si.email || order.email || si.phone || order.phone || si.name || order.customer || '').toLowerCase().trim();
      if (identifier) {
        ops.push({
          op: 'set', merge: true, t: 'customers', id: identifier.replace(/\//g, '_').slice(0, 200),
          data: {
            identifier, name: si.name || order.customer || 'Cliente Site', email: si.email || order.email || '',
            phone: si.phone || order.phone || '', doc: si.cpf || '', updatedAt: stamp(now),
          },
        });
      }

      await rpc('db_apply', { ops });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Ação desconhecida' });
  } catch (err: any) {
    const status = err?.status || 500;
    if (status >= 500) console.error('store error', redact(err));
    return res.status(status).json({ error: redact(err) });
  }
}
