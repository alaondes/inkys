// Vercel function: the store's product catalog, cached at Vercel's edge.
//
// Before this, every visitor's browser (and every search-engine robot) opened a live listener on the
// whole `products` collection: about one Firestore read per product per visit. That used up the free
// daily read quota and took the store and the admin panel down. Now the store asks this address
// instead; Vercel keeps the answer for CACHE_SECONDS, so Firestore is read at most a few times an hour
// no matter how many people visit. The admin panel still reads products live.
//
// Products are publicly readable in firestore.rules, so this uses the Firestore REST API with no
// credentials (no environment variables needed).

import { sb, sbConfig, revive, redact } from './_lib/supabase.js';

const PROJECT_ID = 'inkys-1ce80';
const DATABASE_ID = 'ai-studio-inkyscatlogo-4cbfc1a5-15ef-4f8c-8f9d-c3d7b22d0d15';
const CACHE_SECONDS = 300;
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
  if ('referenceValue' in value) return value.referenceValue;
  if ('geoPointValue' in value) return value.geoPointValue;
  if ('bytesValue' in value) return value.bytesValue;
  if ('arrayValue' in value) return (value.arrayValue.values || []).map(decode);
  if ('mapValue' in value) return decodeFields(value.mapValue.fields || {});
  return null;
}

function decodeFields(fields: Record<string, any>) {
  const out: Record<string, any> = {};
  for (const [key, v] of Object.entries(fields)) out[key] = decode(v);
  return out;
}

// Produtos vindos do Supabase (sem limite diário de leituras). Se o Supabase não estiver configurado,
// estiver vazio ou falhar, quem chama cai para o Firestore, como era antes.
let fallbackReason = '';
async function productsFromSupabase(): Promise<any[] | null> {
  if (!sbConfig()) { fallbackReason = 'Supabase não configurado'; return null; }
  try {
    const rows: { id: string; data: any }[] = (await sb('products?select=id,data')) || [];
    if (!rows.length) { fallbackReason = 'tabela products vazia'; return null; } // banco novo ainda vazio: não troca a loja por um catálogo vazio
    return rows.map(r => ({ ...revive(r.data), id: r.id }));
  } catch (err: any) {
    fallbackReason = redact(err).slice(0, 200);
    console.warn('catalog: Supabase indisponível, usando Firestore:', err);
    return null;
  }
}

async function productsFromFirestore(): Promise<any[]> {
  // runQuery (not the plain list call, which the database refuses without sign-in) returns every product.
  const r = await fetch(`${BASE}:runQuery`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'products' }] } }),
  });
  if (!r.ok) throw new Error(`Firestore ${r.status}: ${(await r.text()).slice(0, 300)}`);
  const rows: any[] = await r.json();
  const out: any[] = [];
  for (const row of rows) {
    const d = row.document;
    if (!d) continue;
    const id = String(d.name).split('/').pop();
    out.push({ ...decodeFields(d.fields || {}), id });
  }
  return out;
}

let settingsMemo: { value: any; at: number } | null = null;
const SETTINGS_MEMO_MS = 120_000;

export default async function handler(req: any, res: any) {
  try {
    let source = 'supabase';
    fallbackReason = '';
    let products = await productsFromSupabase();
    if (!products) {
      source = 'firestore';
      products = await productsFromFirestore();
    }

    products.sort((a, b) => {
      if (a.order !== undefined && b.order !== undefined) return a.order - b.order;
      return String(a.id).localeCompare(String(b.id));
    });

    // Configurações da loja (banners, cores, menu…): também em cache, para visitantes não lerem o Firestore.
    // Como o cache dos produtos agora é curto, as configurações ficam guardadas na memória da função por
    // alguns minutos: assim o Firestore continua sendo lido poucas vezes por hora.
    let settings: any = null;
    if (settingsMemo && Date.now() - settingsMemo.at < SETTINGS_MEMO_MS) {
      settings = settingsMemo.value;
    } else {
      try {
        const sr = await fetch(`${BASE}/config/settings`);
        if (sr.ok) {
          const sd: any = await sr.json();
          settings = decodeFields(sd.fields || {});
          settingsMemo = { value: settings, at: Date.now() };
        } else if (settingsMemo) settings = settingsMemo.value;
      } catch { settings = settingsMemo ? settingsMemo.value : null; /* sem configurações: a loja usa o que já tem guardado */ }
    }

    // s-maxage: a Vercel entrega a mesma resposta durante esse tempo.
    // Do Supabase (sem limite de leituras) o cache é curto e SEM "tolerância" de resposta velha,
    // para o preço editado no painel aparecer logo (no máximo ~10 segundos).
    // Do Firestore (cota diária limitada) continua longo, para não gastar leituras.
    const cache = source === 'supabase'
      ? 'public, max-age=0, s-maxage=10'
      : `public, max-age=60, s-maxage=${CACHE_SECONDS}, stale-while-revalidate=86400`;
    res.setHeader('Cache-Control', cache);
    res.status(200).json({ products, settings, source, ...(source === 'firestore' && fallbackReason ? { fallbackReason } : {}), generatedAt: new Date().toISOString() });
  } catch (err: any) {
    console.error('catalog error', err);
    // Short cache on errors so a quota problem doesn't get stuck at the edge for long.
    res.setHeader('Cache-Control', 'public, s-maxage=30');
    res.status(502).json({ error: String(err?.message || err) });
  }
}
