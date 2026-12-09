// Pequeno cliente do Supabase (REST) para as funções da Vercel. Roda só no servidor.
//
// Variáveis de ambiente na Vercel:
//   SUPABASE_URL                 ex.: https://ihumboyuijpybndqyfag.supabase.co
//   SUPABASE_SERVICE_ROLE_KEY    chave secreta do projeto (nunca vai para o navegador)
// Sem elas, quem chama volta a usar o Firestore.

// Remove qualquer espaço ou quebra de linha que tenha vindo junto ao colar a chave/endereço.
const clean = (v: string | undefined) => (v || '').replace(/\s+/g, '');

export function sbConfig(): { url: string; key: string } | null {
  const url = clean(process.env.SUPABASE_URL).replace(/\/+$/, '');
  const key = clean(process.env.SUPABASE_SERVICE_ROLE_KEY);
  return url && key ? { url, key } : null;
}

// Nunca deixa uma chave aparecer em mensagens de erro (que podem ir para respostas públicas ou logs).
export function redact(message: unknown): string {
  let m = String(message instanceof Error ? message.message : (message ?? ''));
  const cfg = sbConfig();
  if (cfg) m = m.split(cfg.key).join('[chave]');
  m = m
    .replace(/sb_secret_\S*/g, '[chave]')
    .replace(/sb_publishable_\S*/g, '[chave]')
    .replace(/eyJ[\w-]+\.[\w-]+\.[\w-]+/g, '[chave]');
  return m;
}

export async function sb(path: string, init: { method?: string; body?: any; prefer?: string } = {}) {
  const cfg = sbConfig();
  if (!cfg) throw new Error('Supabase não configurado (SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY)');
  const headers: Record<string, string> = { apikey: cfg.key, 'Content-Type': 'application/json' };
  // Chaves antigas (JWT) também vão em Authorization; as novas "sb_secret_..." só em apikey.
  if (cfg.key.startsWith('eyJ')) headers.Authorization = `Bearer ${cfg.key}`;
  if (init.prefer) headers.Prefer = init.prefer;
  let r: Response;
  try {
    r = await fetch(`${cfg.url}/rest/v1/${path}`, {
      method: init.method || 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch (e) {
    throw new Error('Falha ao falar com o Supabase: ' + redact(e));
  }
  if (!r.ok) throw new Error(`Supabase ${r.status}: ${redact((await r.text()).slice(0, 300))}`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

// No banco, datas do Firestore ficam como { __tipo: 'timestamp', iso }. Ao ler, voltam a ser texto ISO,
// que é o formato que a vitrine já recebia do catálogo.
export function revive(v: any): any {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(revive);
  if (v.__tipo === 'timestamp' && typeof v.iso === 'string') return v.iso;
  const out: Record<string, any> = {};
  for (const k of Object.keys(v)) out[k] = revive(v[k]);
  return out;
}
