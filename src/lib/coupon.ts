// Regras de cupom usadas pelo PDV e pela loja (o servidor tem a mesma conferência em api/store.ts).

export interface CouponLike {
  active?: boolean;
  type?: string;
  value?: number;
  minPurchase?: number;
  maxUses?: number;
  usedCount?: number;
  expiresAt?: string;
  startsAt?: string;
  maxDiscount?: number;
  onePerCustomer?: boolean;
}

const todayKey = () => new Date().toLocaleDateString('en-CA');
const br = (iso: string) => iso.split('-').reverse().join('/');
const money = (n: number) => 'R$ ' + n.toFixed(2).replace('.', ',');

/** Devolve o motivo pelo qual o cupom não pode ser usado agora, ou '' se pode. */
export function couponProblem(c: CouponLike, subtotal: number): string {
  if (!c.active) return 'Este cupom está inativo.';
  if (c.startsAt && todayKey() < c.startsAt) return `Este cupom só vale a partir de ${br(c.startsAt)}.`;
  if (c.expiresAt && todayKey() > c.expiresAt) return 'Este cupom expirou.';
  if (c.maxUses && (c.usedCount || 0) >= c.maxUses) return 'Este cupom já atingiu o limite de usos.';
  if (c.minPurchase && subtotal < c.minPurchase) return `Compra mínima do cupom: ${money(c.minPurchase)}.`;
  return '';
}

/** Valor do desconto sobre o subtotal: nunca passa do subtotal e respeita o teto do cupom em porcentagem. */
export function couponDiscount(c: CouponLike, subtotal: number): number {
  const v = Number(c.value) || 0;
  let d = c.type === 'percentage' ? (subtotal * Math.min(100, Math.max(0, v))) / 100 : Math.min(subtotal, v);
  if (c.type === 'percentage' && Number(c.maxDiscount) > 0) d = Math.min(d, Number(c.maxDiscount));
  return Math.max(0, Math.round(d * 100) / 100);
}
