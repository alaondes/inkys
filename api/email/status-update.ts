// Vercel function: order status e-mail (paid / shipped / cancelled / payment reminder).
//
// Only panel users can call it (Firebase login token), and the e-mail goes to the address saved on the
// order in Firestore, never to an address sent in the request.

import { getDb, requirePanelUser } from '../_lib/admin.js';
import { mailConfigured, sendStatusEmail, STATUS_KEYS, StatusKey } from '../_lib/mail.js';

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  if (!(await requirePanelUser(req))) return res.status(401).json({ error: 'Não autorizado' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || body.order?.id || '').trim();
  const status = body.status as StatusKey;
  if (!orderId || orderId.includes('/') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });
  if (!STATUS_KEYS.includes(status)) return res.status(400).json({ error: 'Invalid status' });

  if (!mailConfigured()) return res.status(500).json({ error: 'Email credentials not configured' });

  try {
    const snap = await getDb().collection('orders').doc(orderId).get();
    if (!snap.exists) return res.status(404).json({ error: 'Pedido não encontrado' });
    const order: any = snap.data();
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
