// Vercel function: order-confirmation e-mail (customer + store).
//
// Safe by design: the browser only sends the order number. The e-mail is built from the order saved in
// Firestore, goes only to the address stored on that order, only for orders created in the last 15
// minutes, and only once. So the address cannot be used to send e-mail to anyone else.

import { getDb } from '../_lib/admin.js';
import { mailConfigured, sendOrderConfirmation } from '../_lib/mail.js';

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
