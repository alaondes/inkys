import React, { useState } from 'react';
import { CheckCircle2, Pencil, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import type { PostAgendado, useAgenda } from './agenda';

type Agenda = ReturnType<typeof useAgenda>;

const rotulo = 'text-[10px] uppercase tracking-wider font-black text-slate-500';
const cartao = 'bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs';

/** Mostra a conta conectada, ou o campo para colar a chave. */
export function Conexao({ agenda }: { agenda: Agenda }) {
  const [chave, setChave] = useState('');
  const [trocando, setTrocando] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    setSalvando(true);
    try {
      await agenda.salvarChave(chave);
      setChave('');
      setTrocando(false);
      toast.success('Instagram conectado!');
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSalvando(false);
    }
  };

  if (agenda.carregando) return <div className={`${cartao} text-sm text-slate-500`}>Verificando o Instagram...</div>;
  if (agenda.falha) return <div className={`${cartao} text-sm text-amber-700`}>O agendamento não está disponível: {agenda.falha}</div>;

  if (agenda.conta && !trocando) {
    return (
      <div className={`${cartao} flex flex-wrap items-center gap-3`}>
        <CheckCircle2 size={20} className="text-emerald-600" />
        <p className="text-sm font-bold text-slate-700">Conectado ao @{agenda.conta.usuario}</p>
        <button type="button" onClick={() => setTrocando(true)} className="ml-auto text-xs font-bold text-slate-500 underline">Trocar a chave</button>
      </div>
    );
  }

  return (
    <form onSubmit={salvar} className={`${cartao} space-y-3`}>
      <span className={rotulo}>Conectar o Instagram (para agendar)</span>
      <p className="text-xs text-slate-500">Cole aqui a chave gerada no site da Meta. Ela fica guardada no servidor e não aparece mais.</p>
      <div className="flex flex-col sm:flex-row gap-2">
        <input type="password" value={chave} onChange={e => setChave(e.target.value)} placeholder="Cole a chave aqui" autoComplete="off"
          className="flex-1 min-w-0 text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500" />
        <button type="submit" disabled={!chave.trim() || salvando} className="text-sm font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 rounded-2xl">
          {salvando ? 'Conferindo...' : 'Conectar'}
        </button>
        {trocando && <button type="button" onClick={() => setTrocando(false)} className="text-xs font-bold text-slate-500 underline">Cancelar</button>}
      </div>
    </form>
  );
}

const SITUACAO: Record<PostAgendado['status'], [string, string]> = {
  agendado: ['Agendado', 'bg-blue-50 text-blue-700'],
  publicando: ['Publicando', 'bg-amber-50 text-amber-700'],
  publicado: ['Publicado', 'bg-emerald-50 text-emerald-700'],
  erro: ['Não publicou', 'bg-red-50 text-red-700'],
};

// data no formato do campo de data e hora (horário do computador)
const paraCampo = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
};

function Edicao({ post, agenda, fechar }: { post: PostAgendado; agenda: Agenda; fechar: () => void }) {
  const [quando, setQuando] = useState(paraCampo(post.quando));
  const [legenda, setLegenda] = useState(post.legenda);
  const [salvando, setSalvando] = useState(false);

  const salvar = async (e: React.FormEvent) => {
    e.preventDefault();
    const hora = new Date(quando);
    if (!(hora.getTime() > Date.now())) { toast.error('Escolha um dia e hora no futuro.'); return; }
    setSalvando(true);
    try {
      await agenda.editar(post.id, hora.toISOString(), legenda);
      toast.success('Post atualizado!');
      fechar();
    } catch (err: any) {
      toast.error(err.message);
      setSalvando(false);
    }
  };

  const campo = 'w-full text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500';
  return (
    <form onSubmit={salvar} className="w-full space-y-2 pt-2">
      <label className="block space-y-1">
        <span className={rotulo}>Quando publicar</span>
        <input type="datetime-local" value={quando} onChange={e => setQuando(e.target.value)} className={campo} />
      </label>
      <label className="block space-y-1">
        <span className={rotulo}>Legenda</span>
        <textarea value={legenda} onChange={e => setLegenda(e.target.value)} rows={7} className={campo} />
      </label>
      <div className="flex gap-3">
        <button type="submit" disabled={salvando || !legenda.trim()} className="text-sm font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-2.5 rounded-2xl">{salvando ? 'Salvando...' : 'Salvar'}</button>
        <button type="button" onClick={fechar} className="text-xs font-bold text-slate-500 underline">Cancelar</button>
      </div>
    </form>
  );
}

export function ListaDePosts({ agenda }: { agenda: Agenda }) {
  const [editando, setEditando] = useState('');
  if (!agenda.conta) return null;

  // primeiro o que ainda vai sair (o mais próximo no topo), depois o que já saiu
  const espera = (p: PostAgendado) => p.status !== 'publicado';
  const ordenados = [...agenda.posts].sort((a, b) =>
    espera(a) !== espera(b) ? (espera(a) ? -1 : 1) : (espera(a) ? 1 : -1) * a.quando.localeCompare(b.quando));

  const apagar = async (p: PostAgendado) => {
    const aviso = p.status === 'publicado' ? 'Tirar da lista? O post continua no Instagram.' : 'Apagar este agendamento?';
    if (!window.confirm(aviso)) return;
    try { await agenda.apagar(p.id); } catch (e: any) { toast.error(e.message); }
  };

  return (
    <div className={`${cartao} space-y-3`}>
      <span className={rotulo}>Posts agendados</span>
      {agenda.posts.length === 0 && <p className="text-sm text-slate-500">Nenhum post agendado ainda.</p>}
      {ordenados.map(p => (
        <div key={p.id} className="flex flex-wrap items-center gap-3 border border-slate-100 rounded-2xl p-2">
          <img src={p.image_url} alt="" loading="lazy" className="w-12 h-[60px] rounded-lg object-cover bg-slate-100" />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-slate-800 truncate">{p.produto || p.legenda}</p>
            <p className="text-xs text-slate-500">{new Date(p.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' })}</p>
            {p.erro && <p className="text-xs text-red-600">{p.erro}</p>}
          </div>
          <span className={`text-[11px] font-black px-2 py-1 rounded-lg ${SITUACAO[p.status][1]}`}>{SITUACAO[p.status][0]}</span>
          {(p.status === 'agendado' || p.status === 'erro') && (
            <button type="button" onClick={() => setEditando(editando === p.id ? '' : p.id)} aria-label="Mudar dia ou legenda" title="Mudar dia ou legenda" className="p-2 text-slate-400 hover:text-blue-600"><Pencil size={16} /></button>
          )}
          <button type="button" onClick={() => apagar(p)} aria-label="Apagar" className="p-2 text-slate-400 hover:text-red-600"><Trash2 size={16} /></button>
          {editando === p.id && <Edicao post={p} agenda={agenda} fechar={() => setEditando('')} />}
        </div>
      ))}
    </div>
  );
}
