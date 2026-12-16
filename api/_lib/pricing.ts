// Conferências de preço e cupom feitas no servidor (o navegador do cliente não é confiável).
// Usadas ao reservar o número do pedido, ao gravar o pedido e ao criar a cobrança no Asaas.

import { sb } from './supabase.js';

const q = (v: string) => encodeURIComponent(v);

async function getRow(table: string, id: string) {
  const rows = await sb(`${table}?id=eq.${q(id)}&select=id,data`);
  return rows?.[0] as { id: string; data: any } | undefined;
}

// Confere o cupom no servidor (a loja também confere, mas o navegador não é confiável).
export async function couponProblem(couponId: string, items: any[], email: string, phone: string, claimed: number): Promise<string | null> {
  if (!couponId) return null;
  const row = await getRow('coupons', couponId);
  if (!row) return 'Cupom não encontrado. Remova o cupom e tente de novo.';
  const c = row.data || {};
  const today = new Date(Date.now() - 3 * 3600 * 1000).toISOString().slice(0, 10); // horário de Brasília
  const sub = items.reduce((s, i) => s + (Number(i.price) || 0) * (Number(i.quantity) || 1), 0);
  if (!c.active) return 'Este cupom está inativo.';
  if (c.startsAt && today < c.startsAt) return 'Este cupom ainda não está valendo.';
  if (c.expiresAt && today > c.expiresAt) return 'Este cupom expirou.';
  if (c.maxUses && (Number(c.usedCount) || 0) >= Number(c.maxUses)) return 'Este cupom já atingiu o limite de usos.';
  if (c.minPurchase && sub < Number(c.minPurchase)) return 'A compra não atinge o valor mínimo do cupom.';
  const v = Number(c.value) || 0;
  let allowed = c.type === 'percentage' ? (sub * Math.min(100, Math.max(0, v))) / 100 : Math.min(sub, v);
  if (c.type === 'percentage' && Number(c.maxDiscount) > 0) allowed = Math.min(allowed, Number(c.maxDiscount));
  if (claimed > allowed + 0.05) return 'O desconto do cupom não confere. Remova o cupom e aplique de novo.';
  if (c.onePerCustomer) {
    const em = email.trim().toLowerCase();
    const ph = phone.replace(/\D/g, '');
    if (em || ph.length >= 8) {
      const code = String(c.code || '').toUpperCase();
      const a1 = await sb(`orders?data->>coupon=eq.${q(code)}&select=id,data&limit=500`);
      const a2 = await sb(`orders?data->shippingInfo->>coupon=eq.${q(code)}&select=id,data&limit=500`);
      const used = [...(a1 || []), ...(a2 || [])].some((r: any) => {
        const o = r.data || {};
        if (o.status === 'Cancelado') return false;
        const oe = String(o.email || o.shippingInfo?.email || '').trim().toLowerCase();
        const op = String(o.phone || o.shippingInfo?.phone || '').replace(/\D/g, '');
        return (em && oe === em) || (ph.length >= 8 && op === ph);
      });
      if (used) return 'Este cupom vale um uso por cliente e você já usou.';
    }
  }
  return null;
}

const TOLERANCIA = 0.01;
const ATUALIZE = 'Os preços da loja mudaram. Atualize a página e refaça o carrinho.';

/**
 * Confere o preço de cada item contra o catálogo do servidor.
 * Devolve o problema (ou null) e o menor subtotal aceitável, com os preços reais do catálogo.
 */
export async function priceCheck(items: any[]): Promise<{ problem: string | null; floorSub: number }> {
  let customs: any[] | null = null;
  let floorSub = 0;
  for (const it of items) {
    const id = String(it?.id || '');
    const qty = Math.max(1, Math.floor(Number(it?.quantity) || 1));
    const price = Number(it?.price);
    if (!id || !Number.isFinite(price) || price < 0) return { problem: 'Item do carrinho inválido.', floorSub: 0 };

    let floor: number | null = null;
    if (id === 'custom-art-fee') {
      floor = 0; // taxa opcional de criação da arte: só soma ao pedido
    } else if (id.startsWith('custom-')) {
      if (!customs) {
        const cfg = await getRow('config', 'settings');
        customs = Array.isArray(cfg?.data?.customProducts) ? cfg!.data.customProducts : [];
      }
      const found = customs.find(c => `custom-${String(c?.name || '').toLowerCase().replace(/\s+/g, '-')}` === id);
      if (found) floor = Number(found.price) || 0;
    } else {
      const row = await getRow('products', id);
      if (row) floor = Number(row.data?.price) || 0;
    }
    if (floor === null) return { problem: ATUALIZE, floorSub: 0 };
    if (price + TOLERANCIA < floor) return { problem: ATUALIZE, floorSub: 0 };
    floorSub += floor * qty;
  }
  return { problem: null, floorSub };
}

/**
 * Menor frete que a loja oferece (o mesmo que o checkout mostra): as opções do painel ou,
 * sem opções configuradas, o PAC padrão. Nenhum pedido pode pagar menos que isso.
 */
export async function shippingFloor(): Promise<number> {
  // O frete agora vem dos Correios e pode ser bem menor que a tabela antiga (ex.: CEP perto da loja).
  // O piso só existe para barrar valor adulterado, então fica baixo.
  const row = await getRow('settings', 'general');
  const opts = row?.data?.shipping?.options;
  const antigo = Array.isArray(opts) && opts.length ? Math.min(...opts.map((o: any) => Number(o?.price) || 0)) : 15.9;
  return Math.min(antigo, 8);
}
