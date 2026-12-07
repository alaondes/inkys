// Vercel function: order-confirmation e-mail (customer + store).
//
// Safe by design: the browser only sends the order number. The e-mail is built from the order saved in
// Firestore, goes only to the address stored on that order, only for orders created in the last 15
// minutes, and only once. So the address cannot be used to send e-mail to anyone else.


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
      ${order.trackToken ? `<p style="margin-top: 16px;"><a href="https://www.inkys.com.br/pedido/${esc(order.trackToken)}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block;">Acompanhar meu pedido</a></p>` : ''}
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
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const MAX_AGE_MS = 15 * 60 * 1000;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || body.order?.id || '').trim();
  if (!orderId || orderId.includes('/') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });

  if (!mailConfigured()) return res.status(500).json({ error: 'Email credentials not configured' });

  try {
    const ref = getDb().collection('orders').doc(orderId);
    // The store saves the order without waiting, so give it a moment to arrive.
    let snap = await ref.get();
    for (let i = 0; i < 4 && !snap.exists; i++) {
      await sleep(1500);
      snap = await ref.get();
    }
    if (!snap.exists) return res.status(404).json({ error: 'Pedido não encontrado' });

    const order: any = snap.data();
    if (order.confirmationEmailSent) return res.json({ success: true, alreadySent: true });
    if (order.status !== 'Pendente') return res.status(403).json({ error: 'Pedido não está pendente' });

    const created = order.date?.toDate ? order.date.toDate().getTime() : new Date(order.date || 0).getTime();
    if (!created || Date.now() - created > MAX_AGE_MS) return res.status(403).json({ error: 'Pedido antigo demais' });

    // Claim it first so two quick calls cannot send twice.
    await ref.update({ confirmationEmailSent: true });
    try {
      await sendOrderConfirmation(order, orderId);
    } catch (err) {
      await ref.update({ confirmationEmailSent: false }).catch(() => {});
      throw err;
    }
    res.json({ success: true });
  } catch (error: any) {
    const isAuthError = error?.code === 'EAUTH' || error?.message?.includes('535') || error?.message?.includes('Username and Password not accepted');
    if (isAuthError) {
      console.warn('SMTP: GMAIL_USER / GMAIL_PASS não aceitos pelo Google. E-mail não enviado.');
      return res.json({ success: false, warning: 'SMTP authentication failed. Verify GMAIL_USER and GMAIL_PASS.' });
    }
    console.error('Error sending order email:', error);
    res.status(500).json({ error: 'Failed to send email' });
  }
}
