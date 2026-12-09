// Ajudantes das funções da Vercel que servem o painel: confere o login (Supabase Auth) e lê/grava linhas.
// Roda só no servidor, com a chave secreta (veja _lib/supabase.ts).

import { sb, sbConfig, revive } from './supabase.js';

// Chave PÚBLICA do projeto (a mesma que vai no site). Serve só para perguntar ao Supabase quem é o dono do token.
const PUBLISHABLE_KEY = 'sb_publishable_GbGsIKd-FN2tEIFfzaJRig_5wUQ0ERW';

/**
 * Lê "Authorization: Bearer <token do Supabase>", pergunta ao próprio Supabase quem é a pessoa e confere se ela
 * está em admin_users. `check` decide se a função/permissão dela basta. Devolve o e-mail ou null (recusar).
 */
export async function panelUser(req: any, check?: (data: any) => boolean): Promise<string | null> {
  const header = String(req.headers?.authorization || '');
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  const cfg = sbConfig();
  if (!token || !cfg) return null;
  try {
    const r = await fetch(`${cfg.url}/auth/v1/user`, { headers: { apikey: PUBLISHABLE_KEY, Authorization: `Bearer ${token}` } });
    if (!r.ok) return null;
    const u: any = await r.json();
    const email = String(u?.email || '').toLowerCase();
    if (!email || !u?.email_confirmed_at) return null;
    const row = await getRow('admin_users', email);
    if (!row) return null;
    return !check || check(row.data) ? email : null;
  } catch {
    return null;
  }
}

export const canOrders = (d: any) => d?.role === 'admin' || d?.permissions?.orders === true || d?.permissions?.pos === true;

const q = (v: string) => encodeURIComponent(v);

export async function getRow(table: string, id: string): Promise<{ id: string; data: any } | null> {
  const rows = await sb(`${table}?id=eq.${q(id)}&select=id,data`);
  const row = rows?.[0];
  return row ? { id: row.id, data: revive(row.data) } : null;
}

/** Grava a linha inteira (cria ou substitui). */
export async function putRow(table: string, id: string, data: any) {
  await sb(`${table}?on_conflict=id`, {
    method: 'POST',
    prefer: 'resolution=merge-duplicates,return=minimal',
    body: [{ id, data, updated_at: new Date().toISOString() }],
  });
}

/** Atualiza só alguns campos (mescla com o que já existe). */
export async function mergeRow(table: string, id: string, patch: any) {
  const rows = await sb(`${table}?id=eq.${q(id)}&select=data`);
  if (!rows?.[0]) throw new Error('Registro não encontrado: ' + table + '/' + id);
  await putRow(table, id, { ...rows[0].data, ...patch });
}
