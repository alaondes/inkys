// Função do painel: gera (ou mostra de novo) o PIX do Asaas de um pedido ainda não pago.
//
// POST /api/orders/cobrar   (Authorization: Bearer <token do painel>, quem tem permissão de pedidos)
//   { orderId, parte: 'total' | 'entrada' | 'restante', valor? }  ->  { pixCode, pixQrCodeUrl, invoiceUrl, valor, parte }
//
//   total     cobra o pedido inteiro de uma vez
//   entrada   cobra só a entrada (valor escolhido pelo painel); o pedido continua "Pendente" até o restante
//   restante  cobra o que falta depois que a entrada foi paga
//
// A cobrança sai com o número do pedido (externalReference; "INK-1:entrada" / "INK-1:restante" nas parciais).
// Quando o cliente paga, o Asaas avisa o webhook (api/asaas/webhook.ts).

import { panelUser, canOrders, getRow, mergeRow } from '../_lib/panel.js';
import { redact } from '../_lib/supabase.js';

const MIN_TOTAL = 5;
const arredonda = (v: number) => Math.round(v * 100) / 100;
const PAGOS = ['CONFIRMED', 'RECEIVED', 'RECEIVED_IN_CASH'];

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  if (!(await panelUser(req, canOrders))) return res.status(401).json({ error: 'Não autorizado' });

  const apiKey = process.env.ASAAS_API_KEY;
  if (!apiKey) return res.status(500).json({ error: 'Asaas não configurado no servidor.' });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const orderId = String(body.orderId || '').trim();
  if (!orderId || orderId.includes('/') || orderId.includes(':') || orderId.length > 60) return res.status(400).json({ error: 'Pedido inválido' });
  const parte: 'total' | 'entrada' | 'restante' = body.parte === 'entrada' ? 'entrada' : body.parte === 'restante' ? 'restante' : 'total';

  const base = apiKey.includes('hmlg') || apiKey.includes('sandbox') ? 'https://api-sandbox.asaas.com/v3' : 'https://api.asaas.com/v3';
  // O Asaas recusa chamadas sem User-Agent (a Cloudflare não manda um sozinha).
  const headers = { 'Content-Type': 'application/json', access_token: apiKey, 'User-Agent': 'inkys-loja' };

  const pixDe = async (paymentId: string) => {
    const r = await fetch(`${base}/payments/${encodeURIComponent(paymentId)}/pixQrCode`, { headers });
    if (!r.ok) return { pixCode: '', pixQrCodeUrl: '' };
    const p: any = await r.json();
    return { pixCode: String(p.payload || ''), pixQrCodeUrl: p.encodedImage ? `data:image/png;base64,${p.encodedImage}` : '' };
  };

  try {
    const order: any = (await getRow('orders', orderId))?.data;
    if (!order) return res.status(404).json({ error: 'Pedido não encontrado' });
    if (order.status !== 'Pendente' && order.status !== 'Orçamento') {
      return res.status(409).json({ error: 'Esse pedido já foi pago ou encerrado.' });
    }
    const total = arredonda(Number(order.total) || 0);
    const entradaPaga = Number(order.entradaPaga?.valor) || 0;

    // Quanto cobrar nesta parte, e onde guardar o número da cobrança
    let valor = total;
    let campo = 'asaasPaymentId';
    let referencia = orderId;
    let descricao = `Pedido #${orderId} na Inkys`;
    if (parte === 'entrada') {
      if (entradaPaga > 0) return res.status(409).json({ error: 'A entrada deste pedido já foi paga.' });
      valor = arredonda(Number(body.valor));
      if (!Number.isFinite(valor) || valor < MIN_TOTAL || valor > total - MIN_TOTAL) {
        return res.status(400).json({ error: `A entrada precisa ser de pelo menos R$ ${MIN_TOTAL},00 e deixar pelo menos R$ ${MIN_TOTAL},00 para o restante.` });
      }
      campo = 'asaasEntradaId'; referencia = `${orderId}:entrada`; descricao = `Entrada do pedido #${orderId} na Inkys`;
    } else if (parte === 'restante') {
      if (!(entradaPaga > 0)) return res.status(409).json({ error: 'A entrada ainda não foi paga.' });
      valor = arredonda(total - entradaPaga);
      campo = 'asaasRestanteId'; referencia = `${orderId}:restante`; descricao = `Restante do pedido #${orderId} na Inkys`;
    } else if (entradaPaga > 0) {
      return res.status(409).json({ error: 'A entrada já foi paga. Gere o PIX do restante.' });
    }
    if (valor < MIN_TOTAL) return res.status(400).json({ error: `O Asaas só cobra a partir de R$ ${MIN_TOTAL},00.` });

    // Já existe cobrança aberta para esta parte? Só mostra o PIX de novo (e acerta o valor, se mudou).
    const existente = String(order[campo] || '');
    if (existente) {
      const atual = await fetch(`${base}/payments/${encodeURIComponent(existente)}`, { headers });
      if (atual.ok) {
        const p: any = await atual.json();
        if (PAGOS.includes(p.status)) return res.status(409).json({ error: 'O cliente já pagou. Atualize a tela.' });
        if (p.status === 'PENDING' || p.status === 'OVERDUE') {
          if (Math.abs(Number(p.value) - valor) > 0.005) {
            const u = await fetch(`${base}/payments/${encodeURIComponent(existente)}`, { method: 'PUT', headers, body: JSON.stringify({ value: valor }) });
            if (!u.ok) return res.status(502).json({ error: 'O Asaas não aceitou o novo valor: ' + redact((await u.text()).slice(0, 200)) });
          }
          return res.status(200).json({ ok: true, parte, valor, invoiceUrl: p.invoiceUrl || '', ...(await pixDe(existente)) });
        }
      }
    }

    const si = order.shippingInfo || {};
    // Usa o primeiro CPF/CNPJ válido (11 ou 14 números): o digitado agora, o do pedido ou o do endereço
    const cpf = [body.cpf, order.doc, si.cpf].map(v => String(v || '').replace(/\D/g, '')).find(v => v.length === 11 || v.length === 14) || '';
    if (cpf.length !== 11 && cpf.length !== 14) return res.status(400).json({ error: 'Informe o CPF (11 números) ou CNPJ (14 números) do cliente.' });
    const nome = String(order.customer || '').trim();
    if (!nome) return res.status(400).json({ error: 'O pedido está sem nome do cliente.' });
    const email = String(order.email || si.email || '').trim();
    const telefone = String(order.phone || '').replace(/\D/g, '');

    let clienteId = '';
    if (cpf) {
      const busca = await fetch(`${base}/customers?cpfCnpj=${cpf}`, { headers });
      if (busca.ok) clienteId = ((await busca.json()) as any)?.data?.[0]?.id || '';
    }
    if (!clienteId) {
      const novo = await fetch(`${base}/customers`, {
        method: 'POST', headers,
        body: JSON.stringify({ name: nome, cpfCnpj: cpf || undefined, email: email || undefined, mobilePhone: telefone || undefined, notificationDisabled: true }),
      });
      if (!novo.ok) return res.status(400).json({ error: 'O Asaas não aceitou os dados do cliente: ' + redact((await novo.text()).slice(0, 200)) });
      clienteId = ((await novo.json()) as any).id;
    }

    const venc = new Date(Date.now() + 3 * 86_400_000).toISOString().slice(0, 10);
    const cobranca = await fetch(`${base}/payments`, {
      method: 'POST', headers,
      body: JSON.stringify({ customer: clienteId, billingType: 'PIX', value: valor, dueDate: venc, description: descricao, externalReference: referencia }),
    });
    if (!cobranca.ok) return res.status(400).json({ error: 'O Asaas não criou a cobrança: ' + redact((await cobranca.text()).slice(0, 200)) });
    const pago: any = await cobranca.json();

    const pix = await pixDe(pago.id);
    const patch: any = { [campo]: pago.id, paymentMethod: order.paymentMethod || 'PIX', updatedAt: new Date().toISOString() };
    if (String(order.doc || '').replace(/\D/g, '') !== cpf) patch.doc = cpf; // guarda para as próximas cobranças e para o recibo
    if (parte === 'total') patch.asaasInvoiceUrl = pago.invoiceUrl || '';
    if (parte === 'entrada') patch.downPayment = valor;
    await mergeRow('orders', orderId, patch);
    return res.status(200).json({ ok: true, parte, valor, invoiceUrl: pago.invoiceUrl || '', ...pix });
  } catch (err) {
    console.error('cobrar error', redact(err));
    return res.status(500).json({ error: 'Não foi possível gerar o PIX agora.' });
  }
}
