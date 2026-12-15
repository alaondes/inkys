// Vercel function: creates the PIX / credit card charge in Asaas for a shop order.
// Same logic as /api/asaas/create-payment in server.ts (which only runs in the AI Studio preview).
// Needs the ASAAS_API_KEY environment variable set in Vercel.

import { priceCheck, couponProblem, shippingFloor } from '../_lib/pricing.js';
import { redact } from '../_lib/supabase.js';

const MIN_TOTAL = 5;
const MAX_TOTAL = 20000;

export default async function handler(req: any, res: any) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method Not Allowed' });
  }

  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) {
    console.warn('ASAAS_API_KEY is not configured on Vercel.');
    return res.status(500).json({ error: 'Asaas API Key não configurada no servidor' });
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const { orderId, total, paymentMethod, customer } = body;

  const value = Math.round(Number(total) * 100) / 100;
  if (!orderId || typeof orderId !== 'string') {
    return res.status(400).json({ error: 'Pedido sem número.' });
  }
  if (!Number.isFinite(value) || value < MIN_TOTAL || value > MAX_TOTAL) {
    return res.status(400).json({ error: 'Valor do pedido inválido.' });
  }
  if (!customer || !customer.name) {
    return res.status(400).json({ error: 'Dados do cliente incompletos.' });
  }

  // O valor cobrado não pode ficar abaixo do que os itens custam no catálogo do servidor.
  const items = Array.isArray(body.items) ? body.items.slice(0, 100) : [];
  if (!items.length) return res.status(400).json({ error: 'Atualize a página e refaça o carrinho.' });
  try {
    const pc = await priceCheck(items);
    if (pc.problem) return res.status(409).json({ error: pc.problem });
    const cProblem = await couponProblem(String(body.couponId || ''), items, String(customer.email || ''), String(customer.phone || ''), Number(body.couponDiscount) || 0);
    if (cProblem) return res.status(409).json({ error: cProblem });
    const piso = pc.floorSub * 0.9 - (Number(body.couponDiscount) || 0) + (await shippingFloor()) - 0.05; // 0,9 = desconto máximo do PIX
    if (value < piso) return res.status(409).json({ error: 'O valor do pedido não confere. Atualize a página e refaça o carrinho.' });
  } catch (e: any) {
    console.error('Falha ao conferir o preço:', redact(e));
    return res.status(503).json({ error: 'Não foi possível conferir o pedido agora. Tente de novo.' });
  }

  const ASAAS_URL = apiKey.includes('hmlg') || apiKey.includes('sandbox')
    ? 'https://api-sandbox.asaas.com/v3'
    : 'https://api.asaas.com/v3';

  // O Asaas recusa chamadas sem User-Agent (a Cloudflare não manda um sozinha).
  const headers = { 'Content-Type': 'application/json', 'access_token': apiKey, 'User-Agent': 'inkys-loja' };

  try {
    const cleanCpf = String(customer.cpf || '').replace(/\D/g, '');
    const cleanPhone = String(customer.phone || '').replace(/\D/g, '');

    let customerId = '';

    if (cleanCpf) {
      try {
        const searchResponse = await fetch(`${ASAAS_URL}/customers?cpfCnpj=${cleanCpf}`, { headers });
        if (searchResponse.ok) {
          const searchData: any = await searchResponse.json();
          if (searchData.data && searchData.data.length > 0) {
            customerId = searchData.data[0].id;
          }
        }
      } catch (err) {
        console.error('Erro ao buscar cliente no Asaas:', err);
      }
    }

    if (!customerId) {
      const createResponse = await fetch(`${ASAAS_URL}/customers`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: customer.name,
          cpfCnpj: cleanCpf,
          email: customer.email,
          phone: cleanPhone,
          notificationDisabled: true
        })
      });
      if (!createResponse.ok) {
        const errBody = await createResponse.text();
        console.error('Falha ao criar cliente no Asaas:', errBody);
        return res.status(400).json({ error: 'Falha ao criar cliente no Asaas: ' + errBody });
      }
      const createData: any = await createResponse.json();
      customerId = createData.id;
    }

    const due = new Date();
    due.setDate(due.getDate() + 3);
    const dueDateStr = due.toISOString().split('T')[0];

    let billingType = 'UNDEFINED';
    if (paymentMethod === 'credit' || paymentMethod === 'cartao') {
      billingType = 'CREDIT_CARD';
    } else if (paymentMethod === 'pix') {
      billingType = 'PIX';
    }

    const paymentResponse = await fetch(`${ASAAS_URL}/payments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        customer: customerId,
        billingType,
        value,
        dueDate: dueDateStr,
        description: `Pedido #${orderId} na Inkys`,
        externalReference: orderId
      })
    });

    if (!paymentResponse.ok) {
      const errBody = await paymentResponse.text();
      console.error('Falha ao criar cobrança no Asaas:', errBody);
      return res.status(400).json({ error: 'Falha ao criar cobrança no Asaas: ' + errBody });
    }

    const paymentData: any = await paymentResponse.json();

    let pixCode = '';
    let pixQrCodeUrl = '';

    if (billingType === 'PIX') {
      try {
        const pixResponse = await fetch(`${ASAAS_URL}/payments/${paymentData.id}/pixQrCode`, { headers });
        if (pixResponse.ok) {
          const pixData: any = await pixResponse.json();
          pixCode = pixData.payload;
          pixQrCodeUrl = `data:image/png;base64,${pixData.encodedImage}`;
        } else {
          console.error('Falha ao buscar QR Code PIX no Asaas:', await pixResponse.text());
        }
      } catch (err) {
        console.error('Erro ao carregar QR Code do PIX no Asaas:', err);
      }
    }

    return res.json({
      success: true,
      invoiceUrl: paymentData.invoiceUrl,
      asaasPaymentId: paymentData.id,
      billingType: paymentData.billingType,
      pixCode,
      pixQrCodeUrl
    });
  } catch (err: any) {
    console.error('Erro geral no endpoint create-payment:', err);
    return res.status(500).json({ error: 'Erro interno no servidor: ' + err.message });
  }
}
