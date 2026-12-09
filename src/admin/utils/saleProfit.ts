// Lucro líquido de uma venda, com as regras de Precificação. Usado em Vendas Detalhadas e em Cupons.

export interface Line { name: string; qty: number; price: number; unitCost: number; costKnown: boolean }
export interface Sale {
  id: string; date: string; customer: string; paid: boolean; method: string; lines: Line[];
  itemsTotal: number; discount: number; shipping: number; total: number; base: number;
  productCost: number; packaging: number; tax: number; fee: number; feeLabel: string; commission: number;
  gross: number; fixed: number; net: number; margin: number; missingCost: boolean;
}

const ymd = (d: Date) => d.toLocaleDateString('en-CA');
const pct = (n: number) => `${n.toFixed(1).replace('.', ',')}%`;
export const toDate = (v: any): string => {
  if (!v) return '';
  if (typeof v === 'string') { const t = Date.parse(v); return isNaN(t) ? v.slice(0, 10) : ymd(new Date(t)); }
  if (typeof v.seconds === 'number') return ymd(new Date(v.seconds * 1000));
  if (typeof v.toMillis === 'function') return ymd(new Date(v.toMillis()));
  return '';
};

/** Devolve a venda calculada, ou null se o pedido não é uma venda (orçamento, cancelado...). */
export function computeSale(o: any, byId: Record<string, any>, rules: any, fixedPct: number): Sale | null {
  const st = String(o.status || '');
  if (o.isQuote || ['Orçamento', 'Recusado', 'Expirado', 'Cancelado'].includes(st)) return null;
  const paid = st === 'Pago' || st === 'Enviado';
  const date = paid ? (toDate(o.paidAt) || toDate(o.createdAt) || toDate(o.date)) : (toDate(o.createdAt) || toDate(o.date));
  const total = Number(o.total) || 0;
  const shipping = Number(o.shippingCost ?? o.shippingInfo?.cost ?? 0) || 0;
  const base = Math.max(0, total - shipping); // o frete cobrado é repassado à transportadora
  const lines: Line[] = (o.items || []).map((i: any) => {
    const prod = byId[String(i.id)];
    const known = i.costPrice !== undefined && i.costPrice !== null ? true : !!(prod && prod.costPrice > 0);
    const unitCost = Number(i.costPrice !== undefined && i.costPrice !== null ? i.costPrice : prod?.costPrice) || 0;
    return { name: i.name, qty: Number(i.quantity) || 1, price: Number(i.price) || 0, unitCost, costKnown: known };
  });
  const itemsTotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
  const productCost = lines.reduce((s, l) => s + l.unitCost * l.qty, 0);
  const qtyAll = (o.items || []).reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0);
  const packaging = (o.items || []).reduce((s: number, i: any) => {
    const prod = byId[String(i.id)];
    const per = i.packagingCost !== undefined && i.packagingCost !== null ? Number(i.packagingCost) || 0
      : prod?.packagingCost !== undefined ? Number(prod.packagingCost) || 0 : (Number(rules.defaultPackagingCost) || 0);
    return s + per * (Number(i.quantity) || 1);
  }, 0) + (Number(rules.defaultShippingInCost) || 0) * qtyAll;
  const method = String(o.paymentMethod || '');
  const isCash = /dinheiro|especie|espécie/i.test(method);
  const isPix = /pix/i.test(method);
  const feePct = isCash ? 0 : isPix ? (rules.pixFeeRatePct ?? 0.99) : (Number(rules.gatewayFeePct) || 0);
  const fee = total * (feePct / 100);
  const tax = base * ((Number(rules.taxRatePct) || 0) / 100);
  const commission = base * ((Number(rules.commissionPct) || 0) / 100);
  const gross = base - productCost - packaging - tax - fee - commission;
  const fixed = base * (fixedPct / 100);
  const net = gross - fixed;
  return {
    id: String(o.id), date, customer: o.customer || 'Cliente balcão', paid, method: method || (isPix ? 'Pix' : '—'), lines,
    itemsTotal, discount: Number(o.discount) || 0, shipping, total, base, productCost, packaging, tax, fee,
    feeLabel: isCash ? 'Dinheiro (sem taxa)' : isPix ? `Taxa Pix (${pct(Number(rules.pixFeeRatePct ?? 0.99))})` : `Taxa do cartão/gateway (${pct(Number(rules.gatewayFeePct) || 0)})`,
    commission, gross, fixed, net, margin: base > 0 ? (net / base) * 100 : 0,
    missingCost: lines.some(l => !l.costKnown),
  };
}
