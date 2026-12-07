// Vercel function: Asaas calls this address when a charge changes. When a payment is confirmed it
// marks the order as "Pago" in Firestore, attaches the receipt and posts the revenue in Contabilidade,
// exactly like choosing "Pago" in the admin panel.
//
// Environment variables in Vercel:
//   ASAAS_API_KEY            (required) used to double-check the payment directly with Asaas
//   FIREBASE_SERVICE_ACCOUNT (required) the service-account JSON from Firebase (or the same JSON in base64)
//   ASAAS_WEBHOOK_TOKEN      (recommended) the "token de autenticação" typed in the Asaas webhook settings


import nodemailer from 'nodemailer';
import { initializeApp, cert, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

// ---- shared helpers (kept inline: Vercel cannot load shared files between functions here) ----
// Shared helpers for the Vercel functions (the "_lib" folder is not exposed as an address).
// Needs FIREBASE_SERVICE_ACCOUNT in Vercel (already used by the Asaas webhook).


const PROJECT_ID = 'inkys-1ce80';
const DATABASE_ID = 'ai-studio-inkyscatlogo-4cbfc1a5-15ef-4f8c-8f9d-c3d7b22d0d15';

function app() {
  if (getApps().length === 0) {
    const raw = (process.env.FIREBASE_SERVICE_ACCOUNT || '').trim();
    if (!raw) throw new Error('FIREBASE_SERVICE_ACCOUNT não configurada na Vercel');
    const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
    const serviceAccount = JSON.parse(json);
    initializeApp({ credential: cert(serviceAccount), projectId: serviceAccount.project_id || PROJECT_ID });
  }
  return getApps()[0];
}

const getDb = () => getFirestore(app(), DATABASE_ID);

/**
 * Checks the "Authorization: Bearer <Firebase ID token>" header and confirms the person is a panel user
 * (a document in admin_users) with the admin role or the orders / pos permission.
 * The token is validated by Google's own endpoint (no extra library, which crashes on Vercel).
 * Returns the e-mail, or null when the request must be refused.
 */
async function requirePanelUser(req: any): Promise<string | null> {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return null;
  try {
    const r = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=AIzaSyB0zkgYZAg33H9AOXk2DT8GhPFLnoljXvo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token })
    });
    if (!r.ok) return null;
    const info: any = await r.json();
    const email = String(info?.users?.[0]?.email || '').toLowerCase();
    if (!email) return null;
    const snap = await getDb().collection('admin_users').doc(email).get();
    if (!snap.exists) return null;
    const data: any = snap.data() || {};
    if (data.role === 'admin' || data.permissions?.orders === true || data.permissions?.pos === true) return email;
    return null;
  } catch {
    return null;
  }
}

// E-mail templates and sending, shared by the order, status-update and Asaas webhook functions.
// Everything that comes from an order is escaped before it goes into the HTML.


const STORE_EMAIL = 'inkysbr@gmail.com';

const esc = (v: any): string =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

const money = (v: any) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

function mailConfigured() {
  return !!(process.env.GMAIL_USER && process.env.GMAIL_PASS);
}

function transporter() {
  return nodemailer.createTransport({
    service: 'gmail',
    auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS }
  });
}

/** Only http(s) pictures are allowed in the e-mail (no javascript: or data: addresses). */
const safeImage = (url: any) => (/^https?:\/\//i.test(String(url || '')) ? esc(url) : '');

function orderEmailHtml(order: any, orderId: string) {
  const itemsHtml = (order.items || []).map((item: any) => {
    const name = esc(item.name || 'Produto');
    const img = safeImage(item.image);
    const imageTag = img
      ? `<img src="${img}" alt="${name}" style="width: 50px; height: 50px; object-fit: cover; border-radius: 6px; margin-right: 15px;" />`
      : '';
    return `<li style="display: flex; align-items: center; margin-bottom: 15px; border-bottom: 1px solid #eee; padding-bottom: 10px;">
        ${imageTag}
        <div>
          <div style="font-weight: bold; margin-bottom: 4px;">${esc(item.quantity)}x ${name}</div>
          <div style="color: #666; font-size: 14px;">${money(item.price)}</div>
        </div>
      </li>`;
  }).join('');

  return `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
      <h2 style="color: #333;">Novo Pedido #${esc(orderId)}</h2>
      <p>Olá ${esc(order.customer)},</p>
      <p>Recebemos o seu pedido com sucesso! Aqui estão os detalhes:</p>
      <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
        <h3 style="margin-top: 0;">Resumo do Pedido</h3>
        <ul style="list-style-type: none; padding: 0; margin: 15px 0;">${itemsHtml}</ul>
        <p><strong>Total: ${money(order.total)}</strong></p>
      </div>
      <h3 style="margin-top: 20px;">Informações de Entrega</h3>
      <p>
        Email: ${esc(order.shippingInfo?.email || order.email || 'Não informado')}<br>
        Telefone: ${esc(order.phone || 'Não informado')}<br>
        Endereço: ${esc(order.shippingInfo?.address || 'Retirada na loja')}
      </p>
      <p style="margin-top: 30px; font-size: 12px; color: #777;">Este é um email automático. Por favor, não responda.</p>
    </div>`;
}

async function sendOrderConfirmation(order: any, orderId: string) {
  const html = orderEmailHtml(order, orderId);
  const t = transporter();
  const customerEmail = order.email || order.shippingInfo?.email;
  if (customerEmail) {
    await t.sendMail({ from: `"Inkys" <${process.env.GMAIL_USER}>`, to: customerEmail, subject: 'Confirmação do Pedido Inkys', html });
  }
  await t.sendMail({
    from: `"Inkys (Sistema)" <${process.env.GMAIL_USER}>`,
    to: STORE_EMAIL,
    subject: `Novo Pedido de ${String(order.customer || '').replace(/[\r\n]/g, ' ')} (${orderId})`,
    html
  });
}

const STATUS_KEYS = ['paid', 'shipped', 'cancelled', 'pending'] as const;
type StatusKey = typeof STATUS_KEYS[number];

async function sendStatusEmail(order: any, orderId: string, status: StatusKey, trackingCode?: string) {
  const id = esc(orderId);
  let subject = '';
  let title = '';
  let bodyHtml = '';

  switch (status) {
    case 'paid':
      subject = `Pagamento Confirmado e Recibo! Pedido #${orderId}`;
      title = 'Oba! Recebemos o seu pagamento! 🎉';
      bodyHtml = `
        <p>O pagamento do seu pedido foi confirmado com sucesso.</p>
        <p>Seu pedido agora entrou na fase de produção e separação. Em breve ele estará a caminho!</p>
        <div style="margin-top: 25px; padding: 20px; background-color: #f8fafc; border: 1px dashed #cbd5e1; border-radius: 8px;">
          <h3 style="margin-top: 0; color: #0f172a; text-align: center; border-bottom: 1px solid #e2e8f0; padding-bottom: 10px;">RECIBO DE PAGAMENTO</h3>
          <p><strong>Data:</strong> ${new Date().toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}</p>
          <p><strong>Cliente:</strong> ${esc(order.customer || 'Não informado')}</p>
          <p><strong>Referente a:</strong> Pedido #${id}</p>
          <p><strong>Valor Recebido:</strong> ${money(order.total)}</p>
          <p><strong>Status:</strong> PAGO</p>
          <p style="text-align: center; margin-bottom: 0; color: #475569; font-style: italic;">Inkys - Comprovante gerado eletronicamente</p>
        </div>`;
      break;
    case 'shipped':
      subject = `Seu pedido está a caminho! Pedido #${orderId}`;
      title = 'Oba, seu pedido foi enviado! 🚚';
      bodyHtml = `
        <p>Seu pedido acabou de ser despachado e já está a caminho do seu endereço.</p>
        ${trackingCode ? `<div style="background-color: #f0fdf4; padding: 15px; border-radius: 6px; border: 1px solid #bbf7d0; margin: 20px 0;"><p style="margin: 0; color: #166534; font-weight: bold;">Código de Rastreio: ${esc(trackingCode)}</p></div>` : ''}
        <p>Agradecemos pela preferência!</p>`;
      break;
    case 'cancelled':
      subject = `Pedido Cancelado - Pedido #${orderId}`;
      title = 'Pedido Cancelado 😔';
      bodyHtml = `
        <p>Infelizmente, o seu pedido foi cancelado.</p>
        <p>Se isso ocorreu devido a um problema no pagamento (falha no PIX ou Cartão), você pode tentar refazer a compra no nosso site.</p>
        <p>Caso tenha dúvidas sobre estornos ou precise de ajuda, entre em contato conosco.</p>`;
      break;
    case 'pending':
      subject = `Lembrete de Pagamento - Pedido #${orderId}`;
      title = 'Lembrete de Pagamento ⏳';
      bodyHtml = `
        <p>Notamos que o seu pedido ainda está aguardando pagamento.</p>
        <p>Se você escolheu pagar via PIX, lembre-se de que a chave expira. Caso tenha esquecido, por favor, realize o pagamento para garantirmos os seus produtos.</p>
        <p>Se você já pagou, pode desconsiderar este e-mail (a confirmação pode levar alguns minutinhos).</p>`;
      break;
  }

  const html = `
    <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
      <h2 style="color: #111827;">${title}</h2>
      <p>Olá ${esc(order.customer || 'Cliente')},</p>
      ${bodyHtml}
      <div style="margin-top: 30px; border-top: 1px solid #eee; padding-top: 20px; font-size: 14px; color: #555;">
        <p><strong>Resumo do Pedido #${id}:</strong></p>
        <p>Total: ${money(order.total)}</p>
        ${order.trackToken ? `<p style="margin-top: 16px;"><a href="https://www.inkys.com.br/pedido/${esc(order.trackToken)}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block;">Acompanhar meu pedido</a></p>` : ''}
      </div>
      <p style="margin-top: 40px; font-size: 12px; color: #9ca3af;">Este é um email automático de Inkys. Por favor, não responda.</p>
    </div>`;

  await transporter().sendMail({
    from: `"Inkys" <${process.env.GMAIL_USER}>`,
    to: order.email || order.shippingInfo?.email,
    subject,
    html
  });
}

// ---- function ----
const PAID_EVENTS = ['PAYMENT_CONFIRMED', 'PAYMENT_RECEIVED'];
const PAID_STATUSES = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'];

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
    if ((order.email || order.shippingInfo?.email) && mailConfigured()) {
      try {
        await sendStatusEmail({ ...order, total }, String(orderId), 'paid');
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
