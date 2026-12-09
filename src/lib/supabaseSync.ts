import { Timestamp } from 'firebase/firestore';
import { auth } from './firebase';

// Converte tipos especiais do Firestore (datas) em JSON simples, no mesmo formato usado na importação.
function plain(v: any): any {
  if (v === null || v === undefined) return v ?? null;
  if (v instanceof Timestamp) return { __tipo: 'timestamp', iso: v.toDate().toISOString() };
  if (Array.isArray(v)) return v.map(plain);
  if (typeof v === 'object') {
    if (typeof v.toDate === 'function') return { __tipo: 'timestamp', iso: v.toDate().toISOString() };
    const out: Record<string, any> = {};
    for (const k of Object.keys(v)) out[k] = plain(v[k]);
    return out;
  }
  return v;
}

type Payload =
  | { action: 'upsert'; product: any }
  | { action: 'delete'; id: string }
  | { action: 'bulk'; products: any[]; prune?: boolean };

// Espelha uma alteração de produto no Supabase. Nunca atrapalha o painel: se falhar, só avisa no console
// (o botão "Enviar catálogo ao Supabase" em Configurações > Segurança refaz tudo de uma vez).
export async function syncProducts(payload: Payload): Promise<{ ok: boolean; detalhe?: any }> {
  try {
    const user = auth.currentUser;
    if (!user) return { ok: false, detalhe: 'sem login' };
    const token = await user.getIdToken();
    const body =
      payload.action === 'upsert' ? { ...payload, product: plain(payload.product) }
      : payload.action === 'bulk' ? { ...payload, products: payload.products.map(plain) }
      : payload;
    const r = await fetch('/api/products/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body),
    });
    const json = await r.json().catch(() => ({}));
    if (!r.ok) {
      console.warn('Espelho no Supabase falhou:', r.status, json);
      return { ok: false, detalhe: json?.error || r.status };
    }
    return { ok: true, detalhe: json };
  } catch (e) {
    console.warn('Espelho no Supabase indisponível:', e);
    return { ok: false, detalhe: String((e as any)?.message || e) };
  }
}
