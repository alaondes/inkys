import { createClient } from '@supabase/supabase-js';

// A chave "publishable" é PÚBLICA por desenho: ela pode ir no navegador. Quem protege os dados são as
// regras de segurança por linha (RLS) no banco. A chave secreta nunca entra no código do navegador.
const url = (import.meta as any).env?.VITE_SUPABASE_URL || 'https://ihumboyuijpybndqyfag.supabase.co';
const key = (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_GbGsIKd-FN2tEIFfzaJRig_5wUQ0ERW';

// Lido ANTES de o cliente tratar o endereço: indica que a pessoa chegou pelo link de "esqueci a senha" / convite.
export const chegouPorLinkDeSenha = typeof window !== 'undefined' && /type=(recovery|invite)/.test(window.location.hash + window.location.search);

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'inkys-auth',
  },
  realtime: { params: { eventsPerSecond: 5 } },
});
