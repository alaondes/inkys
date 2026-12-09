// Vercel function: espelha no Supabase as alterações de produtos feitas no painel.
//
// O painel continua gravando no Firestore (fonte principal por enquanto). Logo depois, ele chama este
// endereço para copiar a mesma alteração para o Supabase, de onde a vitrine lê o catálogo.
// Só administradores podem chamar: o endereço confere o login do Firebase (token) e a lista de usuários.
//
// POST /api/products/sync   (Authorization: Bearer <token do Firebase>)
//   { action: 'upsert', product }            grava/atualiza um produto
//   { action: 'delete', id }                 apaga um produto
//   { action: 'bulk', products, prune? }     envia todos; prune=true remove do Supabase os que não estão na lista

import { sb, sbConfig } from '../_lib/supabase.js';

// Chave pública da web do Firebase (a mesma que já vai no site). Serve para o Google confirmar o login.
const WEB_API_KEY = 'AIzaSyB0zkgYZAg33H9AOXk2DT8GhPFLnoljXvo';

function stripId(p: any) {
  const { id, ...rest } = p || {};
  return rest;
}

async function assertAdmin(req: any) {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) throw Object.assign(new Error('Sem login'), { status: 401 });
  let email = '';
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${WEB_API_KEY}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ idToken: token }),
    });
    if (!r.ok) throw new Error('token recusado');
    const j: any = await r.json();
    email = String(j?.users?.[0]?.email || '').toLowerCase();
  } catch {
    throw Object.assign(new Error('Login inválido'), { status: 401 });
  }
  if (!email) throw Object.assign(new Error('Login sem e-mail'), { status: 403 });
  const rows = await sb(`admin_users?id=eq.${encodeURIComponent(email)}&select=data`);
  const data = rows?.[0]?.data;
  const allowed = data && (data.role === 'admin' || data.permissions?.products === true);
  if (!allowed) throw Object.assign(new Error('Sem permissão'), { status: 403 });
  return email;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!sbConfig()) return res.status(503).json({ error: 'Supabase não configurado' });
  try {
    await assertAdmin(req);
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (body.action === 'upsert') {
      const p = body.product;
      if (!p?.id) return res.status(400).json({ error: 'Produto sem id' });
      await sb('products?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: [{ id: String(p.id), data: stripId(p), updated_at: new Date().toISOString() }],
      });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'delete') {
      if (!body.id) return res.status(400).json({ error: 'Sem id' });
      await sb(`products?id=eq.${encodeURIComponent(String(body.id))}`, { method: 'DELETE', prefer: 'return=minimal' });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'bulk') {
      const list: any[] = Array.isArray(body.products) ? body.products.filter((p: any) => p?.id) : [];
      if (!list.length) return res.status(400).json({ error: 'Lista vazia' });
      const now = new Date().toISOString();
      await sb('products?on_conflict=id', {
        method: 'POST',
        prefer: 'resolution=merge-duplicates,return=minimal',
        body: list.map(p => ({ id: String(p.id), data: stripId(p), updated_at: now })),
      });
      let removed = 0;
      if (body.prune === true) {
        const keep = new Set(list.map(p => String(p.id)));
        const existing: { id: string }[] = (await sb('products?select=id')) || [];
        const extra = existing.map(r => r.id).filter(id => !keep.has(id));
        if (extra.length) {
          const inList = extra.map(id => `"${id.replace(/"/g, '\\"')}"`).join(',');
          await sb(`products?id=in.(${encodeURIComponent(inList)})`, { method: 'DELETE', prefer: 'return=minimal' });
          removed = extra.length;
        }
      }
      return res.status(200).json({ ok: true, enviados: list.length, removidos: removed });
    }

    return res.status(400).json({ error: 'Ação desconhecida' });
  } catch (err: any) {
    const status = err?.status || 500;
    if (status >= 500) console.error('products/sync error', err);
    return res.status(status).json({ error: String(err?.message || err) });
  }
}
