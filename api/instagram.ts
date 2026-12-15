// Vercel function: agenda e publica os posts do Instagram.
//
// Painel (Authorization: Bearer <token do painel>, quem tem a permissão "products"):
//   GET  /api/instagram                                      -> { conta, posts, usados, externos, recentes }
//   POST { action: 'chave', chave }                          salva a chave de publicação
//   POST { action: 'agendar', imagem, legenda, quando, produto, preco, modelo }
//   POST { action: 'editar', id, quando, legenda, imagem?, preco? }  muda um post que ainda não saiu
//   POST { action: 'apagar', id }
//
// Relógio do banco (Supabase, a cada 5 minutos; cabeçalho x-cron-key):
//   POST { action: 'publicar' }                              publica o que já chegou na hora
//
// A chave do Instagram fica em instagram_secrets, que só o servidor lê. Ela nunca volta para o navegador.

import { sb, sbConfig, redact } from './_lib/supabase.js';
import { panelUser } from './_lib/panel.js';
import { avisar } from './_lib/avisar.js';

const BALDE = 'instagram';
const IG_DA_LOJA = '17841410929487059'; // @inkyspersonalizados (número público da conta)
const MAX_IMAGEM = 3_000_000; // bytes
const MAX_SLIDES = 5; // capa + 4 fotos
const RENOVAR_APOS = 30 * 24 * 60 * 60 * 1000; // a chave do Instagram vale 60 dias

type Conta = { chave: string; servidor: string; igId: string; usuario: string; salvaEm: string };

const semChave = (e: unknown) =>
  redact(e).replace(/access_token=[^&\s"]+/g, 'access_token=[chave]').replace(/\b(IG|EAA)[A-Za-z0-9_-]{30,}/g, '[chave]');

async function segredo(id: string): Promise<any> {
  const linhas = await sb(`instagram_secrets?id=eq.${id}&select=data`);
  return linhas?.[0]?.data || null;
}

async function salvarSegredo(id: string, data: any) {
  await sb('instagram_secrets?on_conflict=id', {
    method: 'POST', prefer: 'resolution=merge-duplicates,return=minimal', body: [{ id, data }],
  });
}

/** Chama a API da Meta e transforma a resposta de erro em mensagem. */
async function meta(url: string, params: Record<string, string>, method: 'GET' | 'POST' = 'GET') {
  const corpo = new URLSearchParams(params);
  const r = await fetch(method === 'GET' ? `${url}?${corpo}` : url, method === 'GET' ? undefined : { method, body: corpo });
  const j: any = await r.json().catch(() => ({}));
  if (!r.ok || j?.error) throw new Error(j?.error?.error_user_msg || j?.error?.message || `A Meta respondeu ${r.status}`);
  return j;
}

/** A Meta às vezes responde "erro inesperado, tente mais tarde": tenta de novo antes de desistir. Nunca usar em media_publish. */
async function tentar<T>(passo: string, fn: () => Promise<T>): Promise<T> {
  let ultimo: any;
  for (let i = 0; i < 3; i++) {
    try {
      return await fn();
    } catch (e: any) {
      ultimo = e;
      if (!/unexpected error|try again|retry|temporar|tente novamente|tente mais tarde/i.test(String(e?.message))) break;
      await new Promise(r => setTimeout(r, 3000));
    }
  }
  throw new Error(`${passo}: ${ultimo?.message || 'falhou'}`);
}

/** Descobre de qual dos dois endereços da Meta a chave é, e de qual conta. */
async function identificar(chave: string): Promise<Omit<Conta, 'salvaEm'>> {
  // chaves "EAA..." vêm do login do Facebook; as outras, do login do Instagram
  if (!chave.startsWith('EAA')) {
    const eu = await meta('https://graph.instagram.com/me', { fields: 'user_id,username', access_token: chave });
    return { chave, servidor: 'https://graph.instagram.com', igId: String(eu.user_id || eu.id), usuario: eu.username };
  }
  const servidor = 'https://graph.facebook.com';
  try {
    const contas = await meta(`${servidor}/me/accounts`, { fields: 'instagram_business_account{id,username}', access_token: chave });
    const ig = (contas.data || []).map((c: any) => c.instagram_business_account).find(Boolean);
    if (ig) return { chave, servidor, igId: String(ig.id), usuario: ig.username };
  } catch { /* a chave pode não ter Página do Facebook: segue para a conta direta */ }
  // chave liberada só para o Instagram (sem Página): pergunta direto pela conta da loja
  const ig = await meta(`${servidor}/${IG_DA_LOJA}`, { fields: 'id,username', access_token: chave });
  return { chave, servidor, igId: String(ig.id), usuario: ig.username };
}

function cabecalhos(key: string, extra: Record<string, string> = {}) {
  const h: Record<string, string> = { apikey: key, ...extra };
  if (key.startsWith('eyJ')) h.Authorization = `Bearer ${key}`;
  return h;
}

async function enviarImagem(bytes: Buffer, nome: string): Promise<string> {
  const cfg = sbConfig()!;
  const enviar = () => fetch(`${cfg.url}/storage/v1/object/${BALDE}/${nome}`, {
    method: 'POST', headers: cabecalhos(cfg.key, { 'Content-Type': 'image/jpeg' }), body: new Uint8Array(bytes),
  });
  let r = await enviar();
  if (!r.ok) {
    // primeira vez: a pasta pública ainda não existe
    await fetch(`${cfg.url}/storage/v1/bucket`, {
      method: 'POST', headers: cabecalhos(cfg.key, { 'Content-Type': 'application/json' }),
      body: JSON.stringify({ id: BALDE, name: BALDE, public: true }),
    });
    r = await enviar();
  }
  if (!r.ok) throw new Error('Não consegui guardar a imagem: ' + redact((await r.text()).slice(0, 200)));
  return `${cfg.url}/storage/v1/object/public/${BALDE}/${nome}`;
}

async function apagarImagem(nome: string) {
  const cfg = sbConfig()!;
  await fetch(`${cfg.url}/storage/v1/object/${BALDE}/${nome}`, { method: 'DELETE', headers: cabecalhos(cfg.key) }).catch(() => {});
}

const MODELOS = ['classico', 'natal', 'anonovo', 'novidade', 'oferta', 'original'];

/** Os últimos posts do Instagram, com curtidas e comentários; `doPainel` marca os que saíram pelo painel. */
async function postsDoInstagram(conta: Conta, jaDoPainel: Set<string>) {
  try {
    const url = `${conta.servidor}/${conta.igId}/media?${new URLSearchParams({
      fields: 'id,caption,timestamp,media_type,media_url,thumbnail_url,like_count,comments_count,permalink', limit: '50', access_token: conta.chave,
    })}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(6000) });
    const j: any = await r.json();
    if (!r.ok || j?.error) return [];
    return (j.data || []).map((m: any) => ({
      id: m.id, quando: m.timestamp, image_url: m.thumbnail_url || m.media_url || '', legenda: String(m.caption || '').slice(0, 400),
      curtidas: Number(m.like_count) || 0, comentarios: Number(m.comments_count) || 0, link: String(m.permalink || ''),
      doPainel: jaDoPainel.has(m.id),
    }));
  } catch {
    return [];
  }
}

const atualizar = (filtro: string, mudanca: any) =>
  sb(`instagram_posts?${filtro}`, { method: 'PATCH', prefer: 'return=representation', body: mudanca });

/** A Meta leva alguns segundos para baixar a imagem: espera o rascunho ficar pronto. */
async function esperarPronto(id: string, conta: Conta) {
  for (let i = 0; i < 10; i++) {
    const s = await meta(`${conta.servidor}/${id}`, { fields: 'status_code', access_token: conta.chave });
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('O Instagram não aceitou a imagem.');
    await new Promise(r => setTimeout(r, 2000));
  }
}

async function publicarUm(post: any, conta: Conta) {
  const base = `${conta.servidor}/${conta.igId}`;
  const extras: { url: string }[] = Array.isArray(post.extras) ? post.extras : [];
  let rascunho: any;
  if (extras.length) {
    // carrossel: um rascunho por slide e, no fim, um rascunho que reúne todos
    // um de cada vez: a Meta falha mais quando recebe vários ao mesmo tempo
    const slides: string[] = [];
    const urls = [post.image_url, ...extras.map(e => e.url)];
    for (let i = 0; i < urls.length; i++) {
      const filho = await tentar(`slide ${i + 1}`, async () => {
        const novo = await meta(`${base}/media`, { image_url: urls[i], is_carousel_item: 'true', access_token: conta.chave }, 'POST');
        await esperarPronto(novo.id, conta);
        return novo;
      });
      slides.push(filho.id as string);
    }
    rascunho = await tentar('montar o carrossel', () => meta(`${base}/media`, { media_type: 'CAROUSEL', children: slides.join(','), caption: post.legenda, access_token: conta.chave }, 'POST'));
  } else if (post.tipo === 'story') {
    // story não tem legenda e some depois de 24 horas
    rascunho = await tentar('criar o story', () => meta(`${base}/media`, { image_url: post.image_url, media_type: 'STORIES', access_token: conta.chave }, 'POST'));
  } else {
    rascunho = await tentar('criar o post', () => meta(`${base}/media`, { image_url: post.image_url, caption: post.legenda, access_token: conta.chave }, 'POST'));
  }
  await tentar('preparar a publicação', () => esperarPronto(rascunho.id, conta));
  const final = await meta(`${base}/media_publish`, { creation_id: rascunho.id, access_token: conta.chave }, 'POST');
  return String(final.id);
}

async function renovarChave(conta: Conta) {
  if (conta.servidor !== 'https://graph.instagram.com') return;
  if (Date.now() - new Date(conta.salvaEm).getTime() < RENOVAR_APOS) return;
  try {
    const novo = await meta(`${conta.servidor}/refresh_access_token`, { grant_type: 'ig_refresh_token', access_token: conta.chave });
    if (novo.access_token) {
      conta.chave = novo.access_token;
      await salvarSegredo('conta', { ...conta, salvaEm: new Date().toISOString() });
    }
  } catch (e) {
    console.error('instagram: não renovou a chave', semChave(e));
  }
}

async function publicarPendentes() {
  const conta: Conta | null = await segredo('conta');
  if (!conta) return { publicados: 0 };
  await renovarChave(conta);
  const agora = encodeURIComponent(new Date().toISOString());
  const pendentes = await sb(`instagram_posts?status=eq.agendado&quando=lte.${agora}&order=quando.asc&limit=2&select=*`);
  let publicados = 0;
  for (const post of pendentes || []) {
    // só segue quem conseguir marcar o post primeiro: evita publicar duas vezes
    const pego = await atualizar(`id=eq.${post.id}&status=eq.agendado`, { status: 'publicando' });
    if (!pego?.length) continue;
    try {
      const mediaId = await publicarUm(post, conta);
      await atualizar(`id=eq.${post.id}`, { status: 'publicado', media_id: mediaId, erro: null });
      publicados++;
    } catch (e) {
      const motivo = semChave(e).slice(0, 300);
      await atualizar(`id=eq.${post.id}`, { status: 'erro', erro: motivo });
      await avisar('⚠️ Post do Instagram não saiu', `${post.produto || 'Um post'}: ${motivo}`, '/admin/instagram');
    }
  }
  return { publicados };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (!sbConfig()) return res.status(503).json({ error: 'Supabase não configurado' });

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (req.method === 'POST' && body.action === 'publicar') {
      const esperada = (await segredo('cron'))?.cronKey;
      if (!esperada || req.headers?.['x-cron-key'] !== esperada) return res.status(403).json({ error: 'Sem permissão' });
      return res.status(200).json(await publicarPendentes());
    }

    const eu = await panelUser(req, d => d?.role === 'admin' || d?.permissions?.products === true);
    if (!eu) return res.status(403).json({ error: 'Sem permissão' });

    if (req.method === 'GET') {
      const conta: Conta | null = await segredo('conta');
      const posts = await sb('instagram_posts?select=id,produto,image_url,legenda,quando,status,erro,preco,modelo,tipo,media_id,extras&order=quando.desc&limit=60');
      // nomes de tudo que já foi publicado, para marcar "Já postado" na lista de produtos
      const publicados = await sb('instagram_posts?select=produto&status=eq.publicado&limit=1000');
      const usados = [...new Set((publicados || []).map((p: any) => p.produto))];
      const recentes = conta ? await postsDoInstagram(conta, new Set((posts || []).map((p: any) => p.media_id).filter(Boolean))) : [];
      // os que saíram por fora do painel (ex.: Meta Business Suite)
      const externos = recentes.filter((m: any) => !m.doPainel);
      return res.status(200).json({
        conta: conta ? { usuario: conta.usuario } : null,
        // o navegador só precisa saber quantos slides o post tem
        posts: (posts || []).map(({ media_id, extras, ...resto }: any) => ({ ...resto, slides: 1 + (Array.isArray(extras) ? extras.length : 0) })),
        usados, externos, recentes,
      });
    }
    if (req.method !== 'POST') return res.status(405).json({ error: 'Use GET ou POST' });

    if (body.action === 'chave') {
      const chave = String(body.chave || '').replace(/\s+/g, '');
      if (chave.length < 30) return res.status(400).json({ error: 'Essa chave está incompleta. Copie de novo, inteira.' });
      let conta;
      try {
        conta = await identificar(chave);
      } catch (e) {
        return res.status(400).json({ error: 'A Meta não aceitou essa chave: ' + semChave(e).slice(0, 200) });
      }
      await salvarSegredo('conta', { ...conta, salvaEm: new Date().toISOString() });
      return res.status(200).json({ conta: { usuario: conta.usuario } });
    }

    if (body.action === 'agendar') {
      const quando = new Date(body.quando);
      const legenda = String(body.legenda || '').trim();
      const imagem = String(body.imagem || '').replace(/^data:image\/jpeg;base64,/, '');
      const bytes = Buffer.from(imagem, 'base64');
      if (!(await segredo('conta'))) return res.status(400).json({ error: 'Conecte o Instagram primeiro.' });
      if (Number.isNaN(quando.getTime()) || quando.getTime() < Date.now() - 60_000)
        return res.status(400).json({ error: 'Escolha um dia e hora no futuro.' });
      if (!legenda || legenda.length > 2200) return res.status(400).json({ error: 'A legenda precisa ter de 1 a 2200 letras.' });
      if (bytes.length < 1000 || bytes.length > MAX_IMAGEM || bytes[0] !== 0xff || bytes[1] !== 0xd8)
        return res.status(400).json({ error: 'Imagem inválida.' });
      // carrossel: os outros slides vêm em "extras" (no máximo 4, além da capa)
      const brutos: string[] = Array.isArray(body.extras) ? body.extras.slice(0, MAX_SLIDES - 1) : [];
      const extrasBytes = brutos.map(b => Buffer.from(String(b).replace(/^data:image\/jpeg;base64,/, ''), 'base64'));
      if (extrasBytes.some(b => b.length < 1000 || b.length > MAX_IMAGEM || b[0] !== 0xff || b[1] !== 0xd8))
        return res.status(400).json({ error: 'Imagem inválida.' });
      const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const url = await enviarImagem(bytes, nome);
      const extras = [];
      for (const b of extrasBytes) {
        const n = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        extras.push({ url: await enviarImagem(b, n), path: n });
      }
      await sb('instagram_posts', {
        method: 'POST', prefer: 'return=minimal',
        body: [{
          produto: String(body.produto || '').slice(0, 200), legenda, quando: quando.toISOString(), image_url: url, image_path: nome, extras,
          preco: String(body.preco || '').slice(0, 20),
          modelo: MODELOS.includes(body.modelo) ? body.modelo : 'classico',
          tipo: body.tipo === 'story' ? 'story' : 'feed',
        }],
      });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'editar') {
      const id = String(body.id || '');
      const quando = new Date(body.quando);
      const legenda = String(body.legenda || '').trim();
      if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Post inválido' });
      if (Number.isNaN(quando.getTime()) || quando.getTime() < Date.now() - 60_000)
        return res.status(400).json({ error: 'Escolha um dia e hora no futuro.' });
      if (!legenda || legenda.length > 2200) return res.status(400).json({ error: 'A legenda precisa ter de 1 a 2200 letras.' });
      const mudanca: any = { quando: quando.toISOString(), legenda, status: 'agendado', erro: null };
      let antigaImagem = '';
      if (body.imagem) {
        // arte refeita (ex.: preço novo): guarda a nova e depois apaga a velha
        const bytes = Buffer.from(String(body.imagem).replace(/^data:image\/jpeg;base64,/, ''), 'base64');
        if (bytes.length < 1000 || bytes.length > MAX_IMAGEM || bytes[0] !== 0xff || bytes[1] !== 0xd8)
          return res.status(400).json({ error: 'Imagem inválida.' });
        const atual = await sb(`instagram_posts?id=eq.${id}&status=in.(agendado,erro)&select=image_path`);
        if (!atual?.length) return res.status(409).json({ error: 'Esse post já saiu ou está saindo agora.' });
        antigaImagem = atual[0].image_path;
        const nome = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
        mudanca.image_url = await enviarImagem(bytes, nome);
        mudanca.image_path = nome;
        mudanca.preco = String(body.preco || '').slice(0, 20);
      }
      // só mexe no que ainda não saiu; um post que deu erro volta para a fila
      const mudados = await atualizar(`id=eq.${id}&status=in.(agendado,erro)`, mudanca);
      if (!mudados?.length) return res.status(409).json({ error: 'Esse post já saiu ou está saindo agora.' });
      if (antigaImagem) await apagarImagem(antigaImagem);
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'apagar') {
      const id = String(body.id || '');
      if (!/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Post inválido' });
      const apagados = await sb(`instagram_posts?id=eq.${id}`, { method: 'DELETE', prefer: 'return=representation' });
      if (apagados?.[0]?.image_path) await apagarImagem(apagados[0].image_path);
      for (const e of Array.isArray(apagados?.[0]?.extras) ? apagados[0].extras : []) await apagarImagem(e.path);
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Ação desconhecida' });
  } catch (err) {
    console.error('instagram error', semChave(err));
    return res.status(500).json({ error: semChave(err) });
  }
}
