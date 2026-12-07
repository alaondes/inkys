// Vercel function: order status e-mail (paid / shipped / cancelled / payment reminder).
//
// Only panel users can call it. The browser sends its Firebase login token; this function uses that
// same token to read the order from Firestore, so Firestore's own rules decide who may (only people with
// the orders or pos permission can read orders). The e-mail goes to the address saved on the order,
// never to an address sent in the request. No service account is needed for this function.

import nodemailer from 'nodemailer';

const PROJECT_ID = 'inkys-1ce80';
const DATABASE_ID = 'ai-studio-inkyscatlogo-4cbfc1a5-15ef-4f8c-8f9d-c3d7b22d0d15';
const BASE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`;

// Firestore REST returns typed values ({ stringValue: 'x' }); turn them back into plain JSON.
function decode(value: any): any {
  if (value == null) return null;
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return Number(value.doubleValue);
  if ('booleanValue' in value) return value.booleanValue;
  if ('nullValue' in value) return null;
  if ('timestampValue' in value) return value.timestampValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) {
    const out: any = {};
    for (const [k, v] of Object.entries(value.mapValue.fields || {})) out[k] = decode(v);
    return out;
  }
  return null;
}

/** Reads one order with the caller's own login token. Returns null when Firestore refuses or it does not exist. */
async function readOrderAsUser(orderId: string, token: string): Promise<any | null> {
  const r = await fetch(`${BASE}/orders/${encodeURIComponent(orderId)}`, { headers: { Authorization: 'Bearer ' + token } });
  if (!r.ok) return null;
  const doc: any = await r.json();
  const out: any = {};
  for (const [k, v] of Object.entries(doc.fields || {})) out[k] = decode(v);
  return out;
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
export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Não autorizado' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || body.order?.id || '').trim();
  const status = body.status as StatusKey;
  if (!orderId || orderId.includes('/') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });
  if (!STATUS_KEYS.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  if (!mailConfigured()) return res.status(500).json({ error: 'Email credentials not configured' });

  try {
    const order = await readOrderAsUser(orderId, token);
    if (!order) return res.status(401).json({ error: 'Não autorizado ou pedido não encontrado' });
    if (!(order.email || order.shippingInfo?.email)) return res.status(400).json({ error: 'Customer email missing' });

    await sendStatusEmail(order, orderId, status, String(body.trackingCode || '').slice(0, 60));
    res.json({ success: true });
  } catch (error: any) {
    const isAuthError = error?.code === 'EAUTH' || error?.message?.includes('535') || error?.message?.includes('Username and Password not accepted');
    if (isAuthError) {
      console.warn('SMTP: GMAIL_USER / GMAIL_PASS não aceitos pelo Google. E-mail não enviado.');
      return res.json({ success: false, warning: 'SMTP authentication failed. Verify GMAIL_USER and GMAIL_PASS.' });
    }
    console.error('Error sending status update email:', error);
    res.status(500).json({ error: 'Failed to send email' });
  }
}
