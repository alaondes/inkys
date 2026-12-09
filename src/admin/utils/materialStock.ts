import { doc, getDoc, increment, updateDoc } from '../../lib/db';
import { db } from '../../lib/banco';

export interface MaterialUsage { materialId: string; qty: number }

/** Custo de uma unidade de uso do material (preço de compra ÷ unidades que vêm). */
export const materialUnitCost = (m: any) => (Number(m?.unitsPerBuy) > 0 ? (Number(m.buyPrice) || 0) / Number(m.unitsPerBuy) : 0);

/** Soma o custo dos materiais do estoque usados em um produto. */
export const usageCost = (usage: MaterialUsage[] | undefined, materials: any[]) =>
  (usage || []).reduce((s, u) => s + materialUnitCost(materials.find(m => m.id === u.materialId)) * (Number(u.qty) || 0), 0);

/** Itens do pedido -> quanto de cada material foi consumido (casa o produto pelo código; pelo nome só em pedidos antigos). */
export function consumptionFor(order: any, products: any[]): Record<string, number> {
  const out: Record<string, number> = {};
  for (const item of order.items || []) {
    // Kit: soma o consumo de cada produto que o compõe.
    if (Array.isArray(item.kitItems) && item.kitItems.length > 0) {
      for (const part of item.kitItems) {
        const p = products.find(x => String(x.id) === String(part.productId));
        for (const u of ((p?.materialUsage || []) as MaterialUsage[])) {
          out[u.materialId] = (out[u.materialId] || 0) + (Number(u.qty) || 0) * (Number(part.qty) || 1) * (Number(item.quantity) || 1);
        }
      }
      continue;
    }
    // Pelo código do produto (confiável). Só usa o nome em pedidos antigos, que não guardavam o código.
    const byId = item.id ? products.find(p => String(p.id) === String(item.id)) : undefined;
    const product = byId ?? (item.id ? undefined : products.find(p => p.name === item.name && (p.materialUsage || []).length > 0));
    if (!product) continue;
    for (const u of product.materialUsage as MaterialUsage[]) {
      out[u.materialId] = (out[u.materialId] || 0) + (Number(u.qty) || 0) * (Number(item.quantity) || 1);
    }
  }
  return out;
}

/** Dá baixa (sign = -1) ou devolve (sign = +1) o estoque dos materiais do pedido. Retorna quantos materiais mexeu. */
export async function moveOrderStock(order: any, products: any[], sign: 1 | -1): Promise<number> {
  const used = consumptionFor(order, products);
  let n = 0;
  for (const [materialId, qty] of Object.entries(used)) {
    if (!(qty > 0)) continue;
    const ref = doc(db, 'materials', materialId);
    const snap = await getDoc(ref);
    if (!snap.exists()) continue;
    const at = new Date().toISOString();
    const before = Number(snap.data()?.stock) || 0;
    const entry = { at, type: 'pedido', qty, delta: sign * qty, balance: before + sign * qty, reason: (sign === -1 ? 'Baixa do pedido ' : 'Devolução do pedido ') + order.id, by: '' };
    const movements = [...((snap.data()?.movements as any[]) || []), entry].slice(-60);
    await updateDoc(ref, { stock: increment(sign * qty), lastMovementAt: at, movements });
    n++;
  }
  if (n > 0) await updateDoc(doc(db, 'orders', order.id), { stockDeducted: sign === -1 });
  return n;
}
