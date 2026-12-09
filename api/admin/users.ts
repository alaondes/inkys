// Vercel function: cria e remove o LOGIN (Supabase Auth) de usuários do painel.
// Só quem é administrador (ou tem a permissão "users") pode chamar. A senha é escolhida por quem cadastra
// e nunca é guardada: vai direto para o Supabase.
//
// POST /api/admin/users  (Authorization: Bearer <token do painel>)
//   { action: 'create', email, password }
//   { action: 'delete', email }

import { sbConfig, redact } from '../_lib/supabase.js';
import { panelUser } from '../_lib/panel.js';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function authHeaders(key: string) {
  const h: Record<string, string> = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  const cfg = sbConfig();
  if (!cfg) return res.status(503).json({ error: 'Supabase não configurado' });

  try {
    const me = await panelUser(req, d => d?.role === 'admin' || d?.permissions?.users === true);
    if (!me) return res.status(403).json({ error: 'Sem permissão' });

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const email = String(body.email || '').toLowerCase().trim();
    if (!EMAIL.test(email)) return res.status(400).json({ error: 'E-mail inválido' });

    if (body.action === 'create') {
      const password = String(body.password || '');
      if (password.length < 6) return res.status(400).json({ error: 'A senha precisa ter pelo menos 6 caracteres' });
      const r = await fetch(`${cfg.url}/auth/v1/admin/users`, {
        method: 'POST',
        headers: authHeaders(cfg.key),
        body: JSON.stringify({ email, password, email_confirm: true }),
      });
      if (r.ok) return res.status(200).json({ ok: true });
      const j: any = await r.json().catch(() => ({}));
      if (j?.error_code === 'email_exists' || /already (been )?registered/i.test(String(j?.msg || j?.message || '')))
        return res.status(200).json({ ok: true, existed: true });
      if (j?.error_code === 'weak_password') return res.status(400).json({ error: 'Senha fraca demais' });
      return res.status(400).json({ error: redact(j?.msg || j?.message || 'Não foi possível criar o login') });
    }

    if (body.action === 'delete') {
      if (email === me) return res.status(400).json({ error: 'Você não pode excluir o seu próprio acesso' });
      const list = await fetch(`${cfg.url}/auth/v1/admin/users?per_page=200`, { headers: authHeaders(cfg.key) });
      const lj: any = await list.json().catch(() => ({}));
      const found = (lj?.users || []).find((u: any) => String(u.email || '').toLowerCase() === email);
      if (found) await fetch(`${cfg.url}/auth/v1/admin/users/${found.id}`, { method: 'DELETE', headers: authHeaders(cfg.key) });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Ação desconhecida' });
  } catch (err: any) {
    console.error('admin/users error', redact(err));
    return res.status(500).json({ error: redact(err) });
  }
}
