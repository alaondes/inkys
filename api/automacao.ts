// Função das automações da loja. Quem chama é o relógio do banco (Supabase pg_cron), com o cabeçalho x-cron-key
// (a mesma chave do Instagram, guardada em instagram_secrets/cron). Nada aqui é público.
//
//   POST { tarefa: 'lembrete' }    e-mail para quem não pagou o PIX (2 h a 3 dias depois do pedido, uma vez só)
//   POST { tarefa: 'avaliacao' }   e-mail pedindo avaliação (5 a 30 dias depois do envio, uma vez só)
//   POST { tarefa: 'resumo' }      aviso diário no celular: pedidos, produtos novos sem post e datas comemorativas
//   POST { tarefa: 'email-teste' } manda um e-mail de teste para a própria loja

import nodemailer from 'nodemailer';
import { sb, sbConfig, redact } from './_lib/supabase.js';
import { mergeRow } from './_lib/panel.js';
import { avisar } from './_lib/avisar.js';

const SITE = 'https://www.inkys.com.br';
const LOJA = 'inkysbr@gmail.com';
const HORA = 3_600_000;
const DIA = 24 * HORA;

const esc = (v: any): string =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const dinheiro = (v: any) => `R$ ${Number(v || 0).toFixed(2).replace('.', ',')}`;

async function chaveDoRelogio(): Promise<string> {
  const linhas = await sb('instagram_secrets?id=eq.cron&select=data');
  return String(linhas?.[0]?.data?.cronKey || '');
}

async function enviar(para: string, assunto: string, html: string, responderPara?: string) {
  if (!process.env.GMAIL_USER || !process.env.GMAIL_PASS) throw new Error('E-mail não configurado');
  const t = nodemailer.createTransport({ service: 'gmail', auth: { user: process.env.GMAIL_USER, pass: process.env.GMAIL_PASS } });
  await t.sendMail({ from: `"Inkys" <${process.env.GMAIL_USER}>`, to: para, subject: assunto, html, replyTo: responderPara });
}

const moldura = (titulo: string, corpo: string, token?: string) => `
  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; color: #333;">
    <h2 style="color: #111827;">${titulo}</h2>
    ${corpo}
    ${token ? `<p style="margin-top: 16px;"><a href="${SITE}/pedido/${esc(token)}" style="background:#111827;color:#fff;padding:10px 18px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block;">Ver meu pedido</a></p>` : ''}
    <p style="margin-top: 40px; font-size: 12px; color: #9ca3af;">Inkys Personalizados · @inkyspersonalizados</p>
  </div>`;

const emailDoPedido = (o: any) => String(o?.email || o?.shippingInfo?.email || '').trim();
const quando = (v: any) => { const t = new Date(typeof v === 'string' ? v : '').getTime(); return Number.isNaN(t) ? 0 : t; };
const primeiroNome = (o: any) => String(o?.customer || '').trim().split(/\s+/)[0] || 'Cliente';

// 2) PIX que ficou sem pagar
async function lembretes() {
  const agora = Date.now();
  const linhas: { id: string; data: any }[] = (await sb('orders?select=id,data&data->>status=eq.Pendente&limit=100')) || [];
  let enviados = 0;
  for (const l of linhas) {
    const o = l.data || {};
    const criado = quando(o.date?.iso || (typeof o.date === 'string' ? o.date : ''));
    if (!o.trackToken || o.lembreteEm || !emailDoPedido(o)) continue;
    if (!criado || agora - criado < 2 * HORA || agora - criado > 3 * DIA) continue;
    if (enviados >= 15) break;
    // marca antes de enviar: se algo falhar, o cliente não recebe o mesmo e-mail várias vezes
    await mergeRow('orders', l.id, { lembreteEm: new Date().toISOString() });
    try {
      await enviar(emailDoPedido(o), `Seu pedido ${l.id} está esperando o pagamento`, moldura('Falta só o pagamento ⏳', `
        <p>Olá ${esc(primeiroNome(o))},</p>
        <p>Seu pedido <strong>#${esc(l.id)}</strong> (${dinheiro(o.total)}) ainda está aguardando o pagamento.</p>
        <p>Se o PIX expirou, é só fazer um novo pedido no nosso site ou nos chamar no Instagram que ajudamos você.</p>
        <p>Se já pagou, pode ignorar este e-mail: a confirmação chega em alguns minutos.</p>`, o.trackToken), LOJA);
      enviados++;
    } catch (e) {
      console.error('lembrete não enviado', l.id, redact(e));
    }
  }
  return { lembretes: enviados };
}

// 4) Pedido de avaliação depois da entrega
async function avaliacoes() {
  const agora = Date.now();
  const de = encodeURIComponent(new Date(agora - 30 * DIA).toISOString());
  const ate = encodeURIComponent(new Date(agora - 5 * DIA).toISOString());
  const linhas: { id: string; data: any }[] =
    (await sb(`orders?select=id,data&data->>status=eq.Enviado&updated_at=gte.${de}&updated_at=lte.${ate}&limit=100`)) || [];
  let enviados = 0;
  for (const l of linhas) {
    const o = l.data || {};
    if (!o.trackToken || o.avaliacaoEm || !emailDoPedido(o)) continue;
    if (enviados >= 15) break;
    await mergeRow('orders', l.id, { avaliacaoEm: new Date().toISOString() });
    try {
      await enviar(emailDoPedido(o), 'Gostou do seu pedido? Conta para a gente 💛', moldura('Como foi a sua experiência? 💛', `
        <p>Olá ${esc(primeiroNome(o))},</p>
        <p>Seu pedido <strong>#${esc(l.id)}</strong> já deve ter chegado. Esperamos que tenha amado!</p>
        <p>Pode responder este e-mail contando o que achou (e mandando uma foto, se quiser). Também adoramos ser marcados no Instagram: <strong>@inkyspersonalizados</strong>.</p>
        <p>Sua opinião ajuda outras pessoas a escolherem a Inkys. Obrigado!</p>
        <div style="margin:20px 0;padding:16px;border:2px dashed #facc15;border-radius:12px;text-align:center;background:#fffbeb;">
          <p style="margin:0 0 6px;">Para a sua próxima compra, use o cupom</p>
          <p style="margin:0;font-size:24px;font-weight:bold;letter-spacing:2px;color:#111827;">VOLTEI10</p>
          <p style="margin:6px 0 0;font-size:13px;color:#6b7280;">10% de desconto (até R$ 30) · uma vez por cliente · em <a href="${SITE}" style="color:#111827;">www.inkys.com.br</a></p>
        </div>`), LOJA);
      enviados++;
    } catch (e) {
      console.error('avaliação não enviada', l.id, redact(e));
    }
  }
  return { avaliacoes: enviados };
}

// 6) Datas comemorativas (no Brasil)
const enesimo = (ano: number, mes0: number, diaSemana: number, n: number) => {
  const primeiro = new Date(Date.UTC(ano, mes0, 1));
  const desvio = (diaSemana - primeiro.getUTCDay() + 7) % 7;
  return new Date(Date.UTC(ano, mes0, 1 + desvio + 7 * (n - 1)));
};
function pascoa(ano: number) {
  const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}
function datasDoAno(ano: number): { nome: string; dia: Date }[] {
  const fixa = (mes: number, dia: number) => new Date(Date.UTC(ano, mes - 1, dia));
  return [
    { nome: 'Dia da Mulher', dia: fixa(3, 8) },
    { nome: 'Páscoa', dia: pascoa(ano) },
    { nome: 'Dia das Mães', dia: enesimo(ano, 4, 0, 2) },
    { nome: 'Dia dos Namorados', dia: fixa(6, 12) },
    { nome: 'Dia dos Avós', dia: fixa(7, 26) },
    { nome: 'Dia dos Pais', dia: enesimo(ano, 7, 0, 2) },
    { nome: 'Dia do Cliente', dia: fixa(9, 15) },
    { nome: 'Dia das Crianças', dia: fixa(10, 12) },
    { nome: 'Dia do Professor', dia: fixa(10, 15) },
    { nome: 'Black Friday', dia: enesimo(ano, 10, 5, 4) },
    { nome: 'Natal', dia: fixa(12, 25) },
  ];
}
const MARCOS = [30, 14, 7];

async function datasProximas(hoje: number): Promise<string[]> {
  const ano = new Date(hoje).getUTCFullYear();
  const avisos: string[] = [];
  for (const d of [...datasDoAno(ano), ...datasDoAno(ano + 1)]) {
    const falta = Math.round((d.dia.getTime() - hoje) / DIA);
    if (MARCOS.includes(falta)) avisos.push(`${d.nome} em ${falta} dias`);
  }
  return avisos;
}

// 5) Produto novo que ainda não tem post no Instagram
async function produtosSemPost(agora: number): Promise<string[]> {
  const desde = agora - 3 * DIA;
  const produtos: { id: string; n: string; h: string | null }[] =
    (await sb(`products?select=id,n:data->>name,h:data->>hidden&id=gte.${desde}&limit=60`)) || [];
  const novos = produtos.filter(p => /^\d{13}$/.test(p.id) && Number(p.id) >= desde && p.h !== 'true');
  if (!novos.length) return [];
  const posts: { produto: string }[] = (await sb('instagram_posts?select=produto&status=in.(agendado,publicado)&limit=1000')) || [];
  const usados = posts.map(p => String(p.produto || '').trim().toLowerCase());
  return novos.map(p => String(p.n || '')).filter(n => n && !usados.includes(n.trim().toLowerCase()));
}

// 7) Resumo diário
async function resumoDiario() {
  const agora = Date.now();
  const brt = new Date(agora - 3 * HORA); // horário de Brasília
  const hojeBr = Date.UTC(brt.getUTCFullYear(), brt.getUTCMonth(), brt.getUTCDate());
  const hojeTexto = new Date(hojeBr).toISOString().slice(0, 10);

  const desde = encodeURIComponent(new Date(agora - 60 * DIA).toISOString());
  const pedidos: any[] = (await sb(
    `orders?select=id,u:updated_at,s:data->>status,t:data->>total,d:data->date->>iso,e:data->>productionStage,p:data->>deliveryDate&updated_at=gte.${desde}&limit=1000`)) || [];

  const novos = pedidos.filter(p => quando(p.d) >= agora - DIA);
  const pagos = novos.filter(p => p.s === 'Pago' || p.s === 'Enviado');
  const vendido = pagos.reduce((s, p) => s + (Number(p.t) || 0), 0);
  const aguardando = pedidos.filter(p => p.s === 'Pendente').length;
  const aProduzir = pedidos.filter(p => p.s === 'Pago' && !['Pronto', 'Entregue'].includes(String(p.e || ''))).length;
  const atrasados = pedidos.filter(p => p.s === 'Pago' && !['Pronto', 'Entregue'].includes(String(p.e || '')) && /^\d{4}-\d{2}-\d{2}/.test(String(p.p || '')) && String(p.p).slice(0, 10) < hojeTexto).length;

  const agendados: any[] = (await sb('instagram_posts?select=id,status,quando&status=in.(agendado,erro)&limit=200')) || [];
  const proximos3Dias = agendados.filter(p => p.status === 'agendado' && quando(p.quando) <= agora + 3 * DIA).length;
  const comErro = agendados.filter(p => p.status === 'erro').length;
  const proximos = agendados.length - comErro;

  const partes = [
    `${novos.length} pedido(s) novo(s) em 24h${vendido ? ` (${dinheiro(vendido)} pagos)` : ''}`,
    `${aProduzir} para produzir${atrasados ? `, ${atrasados} atrasado(s)` : ''}`,
    aguardando ? `${aguardando} aguardando pagamento` : '',
    `${proximos} post(s) agendado(s) no Instagram${comErro ? `, ${comErro} com erro` : ''}`,
  ].filter(Boolean);
  await avisar('📋 Resumo da Inkys', partes.join(' · '), '/admin');

  if (proximos3Dias === 0) {
    await avisar('📅 Fila do Instagram vazia', 'Não há post agendado para os próximos 3 dias. Toque para montar a próxima semana.', '/admin/instagram');
  }

  // Pedidos pagos parados na mesma etapa há mais de 3 dias
  const parados = pedidos.filter(p => p.s === 'Pago' && !['Pronto', 'Entregue'].includes(String(p.e || '')) && quando(p.u) < agora - 3 * DIA);
  if (parados.length) {
    await avisar('⏳ Pedidos parados', `${parados.length} pedido(s) pago(s) sem andar há mais de 3 dias: ${parados.slice(0, 4).map(p => '#' + p.id).join(', ')}${parados.length > 4 ? '…' : ''}`, '/admin');
  }

  // Materiais no estoque mínimo (só quando o mínimo foi preenchido na tela de Materiais)
  const materiais: any[] = (await sb('materials?select=n:data->>name,s:data->>stock,m:data->>minStock&limit=500').catch(() => [])) || [];
  const acabando = materiais.filter(m => m.m !== null && m.m !== '' && m.m !== undefined && Number(m.s) <= Number(m.m)).map(m => String(m.n || 'Material'));
  if (acabando.length) {
    await avisar('📦 Estoque baixo', `${acabando.slice(0, 4).join(', ')}${acabando.length > 4 ? ` e mais ${acabando.length - 4}` : ''}: hora de comprar`, '/admin');
  }

  const semPost = await produtosSemPost(agora).catch(() => []);
  if (semPost.length) {
    await avisar('📸 Produto novo sem post', `${semPost.slice(0, 3).join(', ')}${semPost.length > 3 ? ` e mais ${semPost.length - 3}` : ''}: agende no Instagram`, '/admin/instagram');
  }
  for (const d of await datasProximas(hojeBr)) {
    await avisar(`🎯 ${d}`, 'Hora de criar as artes, os produtos e agendar os posts da data.', '/admin/instagram');
  }
  return { resumo: partes, semPost: semPost.length, parados: parados.length, estoqueBaixo: acabando.length };
}

export default async function handler(req: any, res: any) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST' });
  if (!sbConfig()) return res.status(503).json({ error: 'Supabase não configurado' });
  try {
    const esperada = await chaveDoRelogio();
    if (!esperada || req.headers?.['x-cron-key'] !== esperada) return res.status(403).json({ error: 'Sem permissão' });
    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};

    if (body.tarefa === 'lembrete') return res.status(200).json(await lembretes());
    if (body.tarefa === 'avaliacao') return res.status(200).json(await avaliacoes());
    if (body.tarefa === 'resumo') return res.status(200).json(await resumoDiario());
    if (body.tarefa === 'email-teste') {
      await enviar(LOJA, 'Teste de e-mail da Inkys', moldura('Funcionou ✅', '<p>O envio de e-mails pelo site novo está funcionando.</p>'));
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ error: 'Tarefa desconhecida' });
  } catch (err) {
    console.error('automacao error', redact(err));
    return res.status(500).json({ error: redact(err) });
  }
}
