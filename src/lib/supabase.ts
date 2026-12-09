import { createClient } from '@supabase/supabase-js';

// A chave "publishable" é PÚBLICA por desenho: ela pode ir no navegador. Quem protege os dados são as
// regras de segurança por linha (RLS) no banco. A chave secreta nunca entra no código do navegador.
const url = (import.meta as any).env?.VITE_SUPABASE_URL || 'https://ihumboyuijpybndqyfag.supabase.co';
const key = (import.meta as any).env?.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_GbGsIKd-FN2tEIFfzaJRig_5wUQ0ERW';

export const supabase = createClient(url, key, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    storageKey: 'inkys-auth',
  },
  realtime: { params: { eventsPerSecond: 5 } },
});
