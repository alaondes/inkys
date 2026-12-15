// Todas as rotas /api/* da loja (mesmas funções que rodavam na Vercel).
import { runHandler } from '../_lib/shim';
import catalog from '../../api/catalog';
import store from '../../api/store';
import instagram from '../../api/instagram';
import automacao from '../../api/automacao';
import orderFrete from '../../api/orders/frete';
import freteCotar from '../../api/frete/cotar';
import orderCobrar from '../../api/orders/cobrar';
import adminUsers from '../../api/admin/users';
import createPayment from '../../api/asaas/create-payment';
import asaasWebhook from '../../api/asaas/webhook';
import emailOrder from '../../api/email/order';
import emailStatus from '../../api/email/status-update';
import notifyOrder from '../../api/notify/order';
import pushSubscribe from '../../api/push/subscribe';

const ROTAS: Record<string, any> = {
  'catalog': catalog,
  'store': store,
  'instagram': instagram,
  'automacao': automacao,
  'orders/frete': orderFrete,
  'frete/cotar': freteCotar,
  'orders/cobrar': orderCobrar,
  'admin/users': adminUsers,
  'asaas/create-payment': createPayment,
  'asaas/webhook': asaasWebhook,
  'email/order': emailOrder,
  'email/status-update': emailStatus,
  'notify/order': notifyOrder,
  'push/subscribe': pushSubscribe,
};

export const onRequest = async (context: any) => {
  const p = context.params?.path;
  const chave = (Array.isArray(p) ? p : [p]).filter(Boolean).join('/');
  const handler = ROTAS[chave];
  if (!handler) return new Response(JSON.stringify({ error: 'Rota não encontrada' }), { status: 404, headers: { 'content-type': 'application/json' } });
  return runHandler(handler, context.request, context.env);
};
