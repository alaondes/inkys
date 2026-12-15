// Frete dos Correios (PAC e SEDEX) pelo CEP do cliente, calculado no Melhor Envio.
//
// POST /api/frete/cotar   { cep, itens: [{ id, quantity }] }
// Responde { ok, fonte, opcoes: [{ id, name, price, days }] }. Se o serviço falhar ou o token não existir,
// responde { ok: false } e a loja usa a tabela fixa de antes (ninguém fica sem comprar).
//
// O peso e o tamanho vêm do cadastro do produto (se preenchido) ou do "perfil de embalagem" do tipo dele
// (caneca, azulejo, camiseta, outros). Os perfis podem ser mudados em settings.freightProfiles.

import { sb, redact, revive } from '../_lib/supabase.js';

type Perfil = { weight: number; length: number; width: number; height: number };

// estimativas de partida (kg e cm): a loja ajusta em settings.freightProfiles
const PERFIS_PADRAO: Record<string, Perfil> = {
  caneca: { weight: 0.6, length: 12, width: 12, height: 12 },
  azulejo: { weight: 0.5, length: 20, width: 20, height: 5 },
  camiseta: { weight: 0.3, length: 30, width: 25, height: 5 },
  outros: { weight: 0.5, length: 20, width: 15, height: 10 },
};
const CEP_ORIGEM_PADRAO = '71884300';

const num = (v: any) => { const n = Number(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : 0; };

function tipoDo(nome: string): string {
  if (/caneca|x[íi]cara/i.test(nome)) return 'caneca';
  if (/azulejo/i.test(nome)) return 'azulejo';
  if (/camis/i.test(nome)) return 'camiseta';
  return 'outros';
}

function perfilDo(produto: any, perfis: Record<string, Perfil>): Perfil {
  const base = perfis[tipoDo(String(produto?.name || ''))] || perfis.outros;
  const p = (v: any, padrao: number) => (num(v) > 0 ? num(v) : padrao);
  return {
    weight: p(produto?.weightKg, base.weight),
    length: p(produto?.lengthCm, base.length),
    width: p(produto?.widthCm, base.width),
    height: p(produto?.heightCm, base.height),
  };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
  const falha = (motivo: string) => res.status(200).json({ ok: false, motivo });

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const cep = String(body.cep || '').replace(/\D/g, '');
  if (cep.length !== 8) return res.status(400).json({ error: 'CEP inválido' });
  const itens: { id: string; quantity: number }[] = (Array.isArray(body.itens) ? body.itens : [])
    .slice(0, 30)
    .map((i: any) => ({ id: String(i?.id || ''), quantity: Math.min(Math.max(Math.floor(num(i?.quantity)) || 1, 1), 100) }))
    .filter((i: any) => /^[A-Za-z0-9]{1,40}$/.test(i.id));
  if (!itens.length) return res.status(400).json({ error: 'Sem itens' });

  const token = process.env.MELHORENVIO_TOKEN;
  if (!token) return falha('sem-token');

  try {
    const ids = [...new Set(itens.map(i => i.id))];
    const [prods, cfg] = await Promise.all([
      sb(`products?id=in.(${ids.map(encodeURIComponent).join(',')})&select=id,data`),
      sb('config?id=eq.settings&select=data'),
    ]);
    const mapa = new Map<string, any>((prods || []).map((r: any) => [String(r.id), revive(r.data)]));
    const settings = cfg?.[0] ? revive(cfg[0].data) : {};
    const perfis = { ...PERFIS_PADRAO, ...(settings?.freightProfiles || {}) };
    const origem = String(settings?.originCep || CEP_ORIGEM_PADRAO).replace(/\D/g, '') || CEP_ORIGEM_PADRAO;

    let subtotal = 0;
    const produtos = itens.filter(i => mapa.has(i.id)).map(i => {
      const p = mapa.get(i.id);
      const f = perfilDo(p, perfis);
      const preco = num(p.price);
      subtotal += preco * i.quantity;
      return {
        id: i.id,
        // os Correios exigem no mínimo 16 x 11 x 2 cm
        width: Math.max(f.width, 11), height: Math.max(f.height, 2), length: Math.max(f.length, 16),
        weight: Math.max(f.weight, 0.05),
        insurance_value: Math.round(preco * 100) / 100,
        quantity: i.quantity,
      };
    });
    if (!produtos.length) return falha('produtos-nao-encontrados');

    const r = await fetch('https://melhorenvio.com.br/api/v2/me/shipment/calculate', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json', 'Content-Type': 'application/json', 'User-Agent': 'Inkys-loja' },
      body: JSON.stringify({
        from: { postal_code: origem }, to: { postal_code: cep }, products: produtos,
        options: { receipt: false, own_hand: false }, services: '1,2', // 1 = PAC, 2 = SEDEX
      }),
    });
    if (!r.ok) { console.error('melhorenvio', r.status, redact((await r.text()).slice(0, 200))); return falha('servico-' + r.status); }
    const lista: any[] = await r.json();

    const gratisAcima = num(settings?.freeShippingThreshold);
    const opcoes = (Array.isArray(lista) ? lista : [])
      .filter(s => !s.error && (s.id === 1 || s.id === 2) && num(s.custom_price ?? s.price) > 0)
      .map(s => ({
        id: s.id === 1 ? 'pac' : 'sedex',
        name: s.id === 1 ? 'Correios PAC' : 'Correios SEDEX',
        price: s.id === 1 && gratisAcima > 0 && subtotal >= gratisAcima ? 0 : Math.round(num(s.custom_price ?? s.price) * 100) / 100,
        days: Math.max(1, Math.floor(num(s.custom_delivery_time ?? s.delivery_time)) || 7),
      }))
      .sort((a, b) => a.price - b.price);
    if (!opcoes.length) return falha('sem-opcoes');
    return res.status(200).json({ ok: true, fonte: 'correios', opcoes });
  } catch (err) {
    console.error('frete cotar error', redact(err));
    return falha('erro');
  }
}
