// One source of truth for an order's situation, shared by Pedidos, Fila Kanban, Resumo and Contabilidade.
//
// An order carries two separate pieces of information:
//   - `status`          → the PAYMENT / commercial situation: Pendente, Pago, Enviado, Cancelado, Orçamento.
//                         Resumo, Relatórios and Contabilidade read only this field.
//   - `productionStage` → where the mug is in the workshop (the Kanban columns).
// Before this, the Kanban wrote its column into `status`, so paid orders vanished from the board
// and orders moved on the board stopped counting as revenue.

import { doc, deleteDoc } from 'firebase/firestore';
import { db } from '../../lib/firebase';

export type PaymentStatus = 'Pendente' | 'Pago' | 'Enviado' | 'Cancelado' | 'Orçamento';
export type ProductionStage = 'Aguardando Arte' | 'Em Produção' | 'Acabamento' | 'Pronto' | 'Entregue';

export const PAYMENT_STATUSES: PaymentStatus[] = ['Pendente', 'Pago', 'Enviado', 'Cancelado', 'Orçamento'];
export const PRODUCTION_STAGES: ProductionStage[] = ['Aguardando Arte', 'Em Produção', 'Acabamento', 'Pronto', 'Entregue'];

export const PRODUCTION_STAGE_LABELS: Record<ProductionStage, string> = {
  'Aguardando Arte': 'Aguardando Arte / Aprovação',
  'Em Produção': 'Na Impressora / Produção',
  'Acabamento': 'Acabamento & Embalagem',
  'Pronto': 'Pronto p/ Retirada / Envio',
  'Entregue': 'Entregue / Enviado',
};

// Old values the Kanban used to write into `status`.
const LEGACY_STAGE_FROM_STATUS: Record<string, ProductionStage> = {
  'Em Produção': 'Em Produção',
  'Acabamento': 'Acabamento',
  'Pronto para Retirada': 'Pronto',
  'Concluído': 'Entregue',
  'Entregue': 'Entregue',
};

/** Payment situation of an order, translating the old Kanban values. */
export function getPaymentStatus(rawStatus: any): PaymentStatus {
  if (PAYMENT_STATUSES.includes(rawStatus)) return rawStatus;
  // Old "finished" Kanban values were counted as paid by the Resumo, so keep that meaning.
  if (rawStatus === 'Concluído' || rawStatus === 'Entregue') return 'Enviado';
  return 'Pendente';
}

/** Production stage of an order (Kanban column). */
export function getProductionStage(data: { productionStage?: any; status?: any }): ProductionStage {
  if (PRODUCTION_STAGES.includes(data.productionStage)) return data.productionStage;
  if (data.status && LEGACY_STAGE_FROM_STATUS[data.status]) return LEGACY_STAGE_FROM_STATUS[data.status];
  if (data.status === 'Enviado') return 'Entregue';
  return 'Aguardando Arte';
}

export function isPaidStatus(status: PaymentStatus): boolean {
  return status === 'Pago' || status === 'Enviado';
}

/** Receipt stored on the order when it becomes paid. */
export function buildReceipt(order: any, label: string) {
  return {
    date: new Date().toLocaleDateString('pt-BR'),
    items: (order.items || []).map((item: any) => ({
      description: item.name,
      quantity: item.quantity,
      unitPrice: item.price
    })),
    discount: order.shippingInfo?.couponDiscount || 0,
    total: order.total,
    notes: `Recibo gerado automaticamente para o pedido #${order.id} (${label}).`,
    customerName: order.customer,
    customerDoc: order.shippingInfo?.cpf || ''
  };
}

/** Removes the automatic revenue and CPV entries of an order (when it is cancelled or goes back to pending). */
export async function removeOrderFromAccounting(orderId: string): Promise<void> {
  await Promise.all([
    deleteDoc(doc(db, 'accounting_entries', `ent_ord_${orderId}`)),
    deleteDoc(doc(db, 'accounting_entries', `ent_cpv_${orderId}`)),
  ]);
}
