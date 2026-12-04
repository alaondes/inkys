// Vercel function: Asaas calls this address when a charge changes. When a payment is confirmed it
// marks the order as "Pago" in Firestore, attaches the receipt and posts the revenue in Contabilidade,
// exactly like choosing "Pago" in the admin panel.
//
// Environment variables in Vercel:
//   ASAAS_API_KEY            (required) used to double-check the payment directly with Asaas
//   FIREBASE_SERVICE_ACCOUNT (required) the service-account JSON from Firebase (or the same JSON in base64)
//   ASAAS_WEBHOOK_TOKEN      (recommended) the "token de autenticação" typed in the Asaas webhook settings

import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

const PROJECT_ID = 'inkys-1ce80';
const DATABASE_ID = 'ai-studio-inkyscatlogo-4cbfc1a5-15ef-4f8c-8f9d-c3d7b22d0d15';
const PAID_EVENTS = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'];
const PAID_STATUSES = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'];

function getDb() {
  if (getApps().length === 0) {
    const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT não configurada na Vercel');
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(json);
    initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id || PROJECT_ID });
  }
  return getFirestore(getApps()[0], DATABASE_ID);
}

// Same estimate the admin panel uses (src/admin/utils/accountingSync.ts → calculateOrderCPV).
function calculateOrderCPV(items: any[] = []) {
  let totalCPV = 0;
  let totalM2 = 0;
  const parts: string[] = [];
  for (const item of items) {
    const qty = Number(item.quantity) || 1;
    const price = Number(item.price) || 0;
    const text = `${item.name} ${item.customText || ''}`.toLowerCase();
    const m = text.match(/(\d+[,.]?\d*)\s*(cm|m)?\s*x\s*(\d+[,.]?\d*)\s*(cm|m)?/i);
    let m2 = 0;
    if (m) {
      let d1 = parseFloat(m[1].replace(',', '.'));
      const u1 = m[2] || 'cm';
      let d2 = parseFloat(m[3].replace(',', '.'));
      const u2 = m[4] || u1 || 'cm';
      if (u1 === 'cm' && d1 > 10) d1 = d1 / 100;
      if (u2 === 'cm' && d2 > 10) d2 = d2 / 100;
      m2 = Math.max(0.01, d1 * d2) * qty;
    }
    if (m2 > 0) {
      const cost = m2 * 18.5;
      totalM2 += m2;
      totalCPV += cost;
      parts.push(`${item.name} (${m2.toFixed(2)}m² x R$ 18.50 = R$ ${cost.toFixed(2)})`);
    } else {
      const cost = price * qty * 0.28;
      totalCPV += cost;
      parts.push(`${item.name} (CPV padrão 28% = R$ ${cost.toFixed(2)})`);
    }
  }
  return { totalCPV: Math.max(1, totalCPV), totalM2, details: parts.join('; ') };
}

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  // 1. Only Asaas knows the token typed in its webhook settings.
  const expectedToken = process.env.ASAAS_WEBHOOK_TOKEN;
  if (expectedToken && req.headers['asaas-access-token'] !== expectedToken) {
    console.warn('Webhook Asaas recusado: token inválido.');
    return res.status(401).json({ error: 'Token inválido' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const event = body.event;
  const paymentId = body.payment?.id;
  console.log(`Webhook Asaas: evento ${event}, cobrança ${paymentId}`);

  if (!PAID_EVENTS.includes(event) || !paymentId) {
    return res.json({ received: true, ignored: true });
  }

  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) {
    console.error('ASAAS_API_KEY não configurada na Vercel.');
    return res.status(500).json({ error: 'ASAAS_API_KEY não configurada' });
  }

  try {
    // 2. Do not trust the request body: ask Asaas itself about this charge.
    const ASAAS_URL = apiKey.includes('hmlg') || apiKey.includes('sandbox')
      ? 'https://api-sandbox.asaas.com/v3'
      : 'https://api.asaas.com/v3';
    const check = await fetch(`${ASAAS_URL}/payments/${encodeURIComponent(paymentId)}`, {
      headers: { 'Content-Type': 'application/json', 'access_token': apiKey }
    });
    if (!check.ok) {
      console.error('Não foi possível conferir a cobrança no Asaas:', await check.text());
      return res.status(502).json({ error: 'Falha ao conferir cobrança no Asaas' });
    }
    const payment: any = await check.json();
    if (!PAID_STATUSES.includes(payment.status)) {
      console.warn(`Cobrança ${paymentId} ainda não está paga no Asaas (status ${payment.status}).`);
      return res.json({ received: true, ignored: true });
    }

    const orderId = payment.externalReference;
    if (!orderId) {
      console.warn(`Cobrança ${paymentId} sem número de pedido (externalReference).`);
      return res.json({ received: true, warning: 'no orderId' });
    }

    // 3. Mark the order as paid.
    const db = getDb();
    const orderRef = db.collection('orders').doc(String(orderId));
    const orderSnap = await orderRef.get();
    if (!orderSnap.exists) {
      console.warn(`Pedido ${orderId} não encontrado no Firestore.`);
      return res.json({ received: true, warning: 'order not found' });
    }
    const order: any = orderSnap.data();

    if (order.status === 'Pago' || order.status === 'Enviado') {
      return res.json({ received: true, alreadyPaid: true });
    }
    if (order.status === 'Cancelado') {
      console.warn(`Pedido ${orderId} está cancelado, mas recebeu pagamento ${paymentId}. Confira no painel.`);
      await orderRef.update({
        notes: `${order.notes ? order.notes + '\n' : ''}ATENÇÃO: pagamento ${paymentId} confirmado pelo Asaas com o pedido cancelado.`
      });
      return res.json({ received: true, warning: 'order cancelled' });
    }

    const nowIso = new Date().toISOString();
    const paidAt = payment.clientPaymentDate || payment.paymentDate || payment.confirmedDate || nowIso.slice(0, 10);
    const total = Number(order.total) || Number(payment.value) || 0;

    await orderRef.update({
      status: 'Pago',
      paidAt,
      asaasPaymentId: paymentId,
      updatedAt: nowIso,
      receipt: {
        date: new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }),
        items: (order.items || []).map((item: any) => ({
          description: item.name,
          quantity: item.quantity,
          unitPrice: item.price
        })),
        discount: order.shippingInfo?.couponDiscount || 0,
        total,
        notes: `Recibo gerado automaticamente: pagamento confirmado pelo Asaas (cobrança ${paymentId}).`,
        customerName: order.customer || '',
        customerDoc: order.shippingInfo?.cpf || ''
      }
    });

    // 4. Revenue + material cost in Contabilidade (same ids as the panel, so nothing is duplicated).
    const date = String(paidAt).slice(0, 10);
    const cpv = calculateOrderCPV(order.items || []);
    const method = payment.billingType === 'CREDIT_CARD' ? 'Cartão de Crédito' : payment.billingType === 'BOLETO' ? 'Boleto' : 'PIX';
    await db.collection('accounting_entries').doc(`ent_ord_${orderId}`).set({
      id: `ent_ord_${orderId}`,
      date,
      description: `Venda e-Commerce / Ordem #${orderId} (${order.customer || 'Cliente'})`,
      type: 'receita',
      category: '3.1 Vendas de Impressões & Comunicação Visual',
      amount: total,
      debitAccount: '1.1.02 Bancos Conta Movimento (PIX)',
      creditAccount: '3.1 Vendas de Impressões & Comunicação Visual',
      paymentMethod: method,
      documentRef: `ORD-${orderId}`,
      notes: `Lançamento automático: pagamento confirmado pelo Asaas (cobrança ${paymentId}).`,
      isAutoSynced: true
    });
    await db.collection('accounting_entries').doc(`ent_cpv_${orderId}`).set({
      id: `ent_cpv_${orderId}`,
      date,
      description: `Baixa de Insumos (CPV por m²) - Ordem #${orderId}`,
      type: 'despesa',
      category: '4.1 Custo dos Insumos e Materiais Vendidos (CPV)',
      amount: Number(cpv.totalCPV.toFixed(2)),
      debitAccount: '4.1 Custo dos Insumos (CPV)',
      creditAccount: '1.2 Estoque de Insumos e Materiais',
      paymentMethod: 'Automático',
      documentRef: `CPV-${orderId}`,
      notes: `Baixa proporcional de matérias-primas (${cpv.totalM2.toFixed(2)}m² total). Detalhes: ${cpv.details}`,
      isAutoSynced: true
    });

    console.log(`Pedido ${orderId} marcado como Pago pelo Asaas (cobrança ${paymentId}).`);

    // 5. "Payment confirmed" e-mail to the customer (works once GMAIL_USER / GMAIL_PASS are set).
    const customerEmail = order.email || order.shippingInfo?.email;
    if (customerEmail && process.env.GMAIL_USER && process.env.GMAIL_PASS && req.headers.host) {
      try {
        await fetch(`https://${req.headers.host}/api/email/status-update`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            order: { id: orderId, customer: order.customer, total },
            customerEmail,
            status: 'paid'
          })
        });
      } catch (e) {
        console.warn('E-mail de pagamento não enviado:', e);
      }
    }

    return res.json({ received: true, orderId, status: 'Pago' });
  } catch (err: any) {
    // A non-200 answer makes Asaas try again later, so no payment is lost while something is misconfigured.
    console.error('Erro ao processar webhook do Asaas:', err);
    return res.status(500).json({ error: err.message || 'Erro interno' });
  }
}
