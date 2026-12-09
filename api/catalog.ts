// Vercel function: catálogo e configurações da loja para a vitrine pública.
//
// A vitrine lê tudo daqui (e não do banco): o visitante não acessa as tabelas, e a Vercel guarda a resposta
// por alguns segundos, então milhares de visitas viram poucas consultas ao Supabase.

import { sb, sbConfig, redact, revive } from './_lib/supabase.js';

// As configurações são grandes e mudam pouco: ficam na memória da função por 2 minutos.
let settingsMemo: { value: any; at: number } | null = null;
const SETTINGS_MEMO_MS = 120_000;

async function loadSettings(): Promise<any> {
  if (settingsMemo && Date.now() - settingsMemo.at < SETTINGS_MEMO_MS) return settingsMemo.value;
  try {
    const rows = await sb('config?id=eq.settings&select=data');
    const value = rows?.[0] ? revive(rows[0].data) : null;
    settingsMemo = { value, at: Date.now() };
    return value;
  } catch {
    return settingsMemo ? settingsMemo.value : null;
  }
}

export default async function handler(req: any, res: any) {
  try {
    if (!sbConfig()) throw new Error('Supabase não configurado');

    const rows: { id: string; data: any }[] = (await sb('products?select=id,data')) || [];
    const products = rows.map(r => ({ ...revive(r.data), id: r.id }));
    products.sort((a: any, b: any) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      return String(a.id).localeCompare(String(b.id));
    });

    const settings = await loadSettings();

    // Cache curto e sem "tolerância" de resposta velha: o que se edita no painel aparece em ~10 segundos.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=10');
    res.status(200).json({ products, settings, source: 'supabase', generatedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error('catalog error', redact(err));
    // Cache curto nos erros, para uma falha passageira não ficar presa na borda.
    res.setHeader('Cache-Control', 'public, s-maxage=10');
    res.status(502).json({ error: redact(err) });
  }
}
