// Vercel function: catálogo e configurações da loja para a vitrine pública.
//
// A vitrine lê tudo daqui (e não do banco): o visitante não acessa as tabelas, e a Vercel guarda a resposta
// por alguns segundos, então milhares de visitas viram poucas consultas ao Supabase.

import { sb, sbConfig, redact, revive } from './_lib/supabase.js';
import { SITE, idDaUrl, mapaDoSite, feedDoGoogle, paginaDoProduto } from './_lib/seo.js';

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

// Dados internos (custo, lucro, materiais): só o painel enxerga, a vitrine pública nunca recebe.
const PRODUTO_PRIVADO = ['costPrice', 'desiredProfit', 'packagingCost', 'selectedMaterialIds', 'selectedPackagingId'];
const CONFIG_PRIVADA = ['rawMaterials', 'pricingRules', 'packagingModels'];
const sem = (o: any, campos: string[]) => {
  if (!o || typeof o !== 'object') return o;
  const c = { ...o };
  for (const k of campos) delete c[k];
  return c;
};

// O molde de arte (arquivo grande) não vai junto com o catálogo: a loja recebe só o endereço dele.
const comEnderecoDoMolde = (settings: any) => {
  if (!settings || !Array.isArray(settings.customProducts)) return settings;
  return {
    ...settings,
    customProducts: settings.customProducts.map((c: any) =>
      c?.templateFile ? { ...c, templateFile: `/api/catalog?template=${encodeURIComponent(String(c.name || ''))}` } : c),
  };
};

async function enviarMolde(res: any, nome: string) {
  const settings = await loadSettings();
  const c = (settings?.customProducts || []).find((x: any) => String(x?.name || '') === nome);
  const m = String(c?.templateFile || '').match(/^data:([^;,]*)(?:;base64)?,(.*)$/s);
  if (!m) return res.status(404).json({ error: 'Molde não encontrado' });
  const arquivo = String(c.templateFileName || 'molde').replace(/[^A-Za-z0-9._ -]/g, '_');
  res.setHeader('Content-Type', m[1] || 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${arquivo}"`);
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=3600');
  return res.status(200).send(Buffer.from(m[2], 'base64'));
}

// A página da loja (index.html) muda só a cada publicação: fica na memória por 5 minutos.
let indexMemo: { html: string; at: number } | null = null;

async function enviarPaginaDoProduto(req: any, res: any, parte: string) {
  const id = idDaUrl(parte);
  const volta = () => { res.setHeader('Location', '/'); res.setHeader('Cache-Control', 'public, s-maxage=60'); return res.status(302).end(); };
  if (!/^[A-Za-z0-9]{1,40}$/.test(id)) return volta();
  const rows = await sb(`products?id=eq.${encodeURIComponent(id)}&select=id,data`);
  if (!rows?.[0]) return volta();
  const produto = { ...sem(revive(rows[0].data), PRODUTO_PRIVADO), id: rows[0].id };
  if (produto.hidden) return volta();

  if (!indexMemo || Date.now() - indexMemo.at > 300_000) {
    // Busca o modelo da página no próprio site que está respondendo (só em endereços da Inkys).
    const host = String(req.headers?.host || '');
    const proprio = /^([a-z0-9-]+\.)*(inkys\.pages\.dev|inkys\.com\.br)$/i.test(host) ? `https://${host}` : SITE;
    const r = await fetch(`${proprio}/index.html`);
    if (!r.ok) return volta();
    indexMemo = { html: await r.text(), at: Date.now() };
  }
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=300');
  return res.status(200).send(paginaDoProduto(indexMemo.html, produto));
}

export default async function handler(req: any, res: any) {
  try {
    if (!sbConfig()) throw new Error('Supabase não configurado');
    if (req.query?.template) return await enviarMolde(res, String(req.query.template));
    if (req.query?.pagina) return await enviarPaginaDoProduto(req, res, String(req.query.pagina));
    if (req.query?.feed) {
      const todos: { id: string; data: any }[] = (await sb('products?select=id,data')) || [];
      const lista = todos.map(r => ({ ...sem(revive(r.data), PRODUTO_PRIVADO), id: r.id })).sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)));
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
      return res.status(200).send(feedDoGoogle(lista));
    }
    if (req.query?.sitemap) {
      const todos: { id: string; data: any }[] = (await sb('products?select=id,data')) || [];
      const lista = todos.map(r => ({ ...revive(r.data), id: r.id })).sort((a: any, b: any) => String(a.id).localeCompare(String(b.id)));
      res.setHeader('Content-Type', 'application/xml; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=3600');
      return res.status(200).send(mapaDoSite(lista));
    }

    const rows: { id: string; data: any }[] = (await sb('products?select=id,data')) || [];
    const products = rows.map(r => ({ ...sem(revive(r.data), PRODUTO_PRIVADO), id: r.id }));
    products.sort((a: any, b: any) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      return String(a.id).localeCompare(String(b.id));
    });

    const settings = comEnderecoDoMolde(sem(await loadSettings(), CONFIG_PRIVADA));

    // Cache curto e sem "tolerância" de resposta velha: o que se edita no painel aparece em ~10 segundos.
    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30');
    res.status(200).json({ products, settings, source: 'supabase', generatedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error('catalog error', redact(err));
    // Cache curto nos erros, para uma falha passageira não ficar presa na borda.
    res.setHeader('Cache-Control', 'public, s-maxage=10');
    res.status(502).json({ error: redact(err) });
  }
}
