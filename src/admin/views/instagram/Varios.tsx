// Agendar vários produtos de uma vez: um post por dia, no mesmo horário.
import React, { useState } from 'react';
import { CalendarClock, X } from 'lucide-react';
import toast from 'react-hot-toast';
import { type Product } from '../../../data/products';
import type { useAgenda } from './agenda';
import type { Modelo } from './arte';
import { EscolherModelo } from './EscolherModelo';
import { arteEmJpeg, fotosDo, slidesEmJpeg, storyEmJpeg } from './fotos';
import { legendaDo, nomeDo } from './legendas';

const rotulo = 'text-[10px] uppercase tracking-wider font-black text-slate-500';
const campo = 'w-full text-sm border border-slate-200 rounded-2xl px-3 py-2.5 outline-none focus:border-blue-500';
const dois = (n: number) => String(n).padStart(2, '0');
const paraCampo = (d: Date) => `${d.getFullYear()}-${dois(d.getMonth() + 1)}-${dois(d.getDate())}`;

type Props = {
  agenda: ReturnType<typeof useAgenda>; escolhidos: Product[]; tirar: (id: string) => void;
  modelo: Modelo; mudarModelo: (m: Modelo) => void; inicioSugerido?: string; formatoSugerido?: { formato: Formato };
};

type Formato = 'post' | 'carrossel' | 'story';
const FOTOS_POR_CARROSSEL = 3;
const NOMES: Record<Formato, [string, string]> = { post: ['post', 'posts'], carrossel: ['carrossel', 'carrosséis'], story: ['story', 'stories'] };

export function AgendarVarios({ agenda, escolhidos, tirar, modelo, mudarModelo, inicioSugerido, formatoSugerido }: Props) {
  const [inicio, setInicio] = useState('');
  const [hora, setHora] = useState('19:00');
  const [andamento, setAndamento] = useState('');
  const [formato, setFormato] = useState<Formato>('post');
  // quando o painel monta a semana de uma data especial, já vem com o primeiro dia certo
  React.useEffect(() => { if (inicioSugerido) setInicio(inicioSugerido); }, [inicioSugerido]);
  // um objeto novo a cada clique: só reage ao pedido, não a mudanças na lista
  React.useEffect(() => { if (formatoSugerido) setFormato(formatoSugerido.formato); }, [formatoSugerido]);

  // sugestão: o dia seguinte ao último post agendado (ou amanhã)
  const ultimo = Math.max(Date.now(), ...agenda.posts.filter(p => p.status === 'agendado').map(p => new Date(p.quando).getTime()));
  const primeiroDia = inicio || paraCampo(new Date(ultimo + 24 * 60 * 60 * 1000));

  const dia = (i: number) => {
    const d = new Date(`${primeiroDia}T${hora}`);
    d.setDate(d.getDate() + i);
    return d;
  };

  const agendar = async () => {
    if (!(dia(0).getTime() > Date.now())) { toast.error('Escolha um dia e hora no futuro.'); return; }
    // guarda a lista e as datas: a sugestão muda conforme os posts vão entrando
    const fila = escolhidos.map((produto, i) => ({ produto, quando: dia(i).toISOString(), variante: i }));
    setInicio(primeiroDia);
    let feitos = 0;
    try {
      for (const { produto, quando, variante } of fila) {
        setAndamento(`Agendando ${feitos + 1} de ${fila.length}...`);
        const urls = fotosDo(produto).slice(0, FOTOS_POR_CARROSSEL);
        const legenda = legendaDo(produto, variante, modelo);
        const base = { legenda, quando, produto: nomeDo(produto), preco: '', modelo };
        if (formato === 'story') {
          await agenda.agendar({ ...base, imagem: await storyEmJpeg(produto, modelo, urls.slice(0, 1)), tipo: 'story' });
        } else if (formato === 'carrossel' && urls.length > 1) {
          const slides = await slidesEmJpeg(produto, modelo, urls);
          await agenda.agendar({ ...base, imagem: slides[0], extras: slides.slice(1) });
        } else {
          await agenda.agendar({ ...base, imagem: await arteEmJpeg(produto, modelo) });
        }
        tirar(String(produto.id));
        feitos++;
      }
      setInicio('');
      toast.success(`${feitos} ${feitos === 1 ? NOMES[formato][0] : NOMES[formato][1]} agendados!`);
    } catch (e: any) {
      const nome = nomeDo(fila[feitos].produto);
      toast.error(`Parei em "${nome}" (${feitos} agendados). ${/^https?:/.test(e.message) ? 'Uma foto não carregou.' : e.message}`);
      // o próximo começa no dia que ficou faltando
      setInicio(paraCampo(new Date(fila[feitos].quando)));
    } finally {
      setAndamento('');
    }
  };

  return (
    <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-4">
      <EscolherModelo modelo={modelo} mudar={mudarModelo} travado={!!andamento} />
      <div className="space-y-1.5">
        <span className="block text-xs text-slate-500">Formato</span>
        <div className="grid grid-cols-3 gap-1 bg-slate-100 p-1 rounded-2xl">
          {([['post', 'Posts'], ['carrossel', 'Carrosséis'], ['story', 'Stories']] as [Formato, string][]).map(([v, texto]) => (
            <button key={v} type="button" onClick={() => setFormato(v)} disabled={!!andamento} aria-pressed={formato === v}
              className={`text-xs font-black py-2 rounded-xl ${formato === v ? 'bg-white text-blue-700 shadow-sm' : 'text-slate-500'}`}>{texto}</button>
          ))}
        </div>
        {formato === 'carrossel' && <p className="text-xs text-slate-500">Cada produto vira um carrossel com as {FOTOS_POR_CARROSSEL} primeiras fotos dele, uma caneca por foto. Produto com 1 foto só sai como post.</p>}
        {formato === 'story' && <p className="text-xs text-slate-500">Cada produto vira um Story (some em 24 horas, sem legenda).</p>}
      </div>
      <span className={`${rotulo} block`}>2. Quando publicar (um por dia)</span>
      <div className="grid grid-cols-2 gap-3">
        <label className="block space-y-1.5">
          <span className="text-xs text-slate-500">Primeiro dia</span>
          <input type="date" value={primeiroDia} onChange={e => setInicio(e.target.value)} disabled={!!andamento} className={campo} />
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs text-slate-500">Horário</span>
          <input type="time" value={hora} onChange={e => setHora(e.target.value)} disabled={!!andamento} className={campo} />
        </label>
      </div>

      {escolhidos.length === 0 && <p className="text-sm text-slate-500">Marque os produtos na lista ao lado.</p>}
      <ul className="space-y-1">
        {escolhidos.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 border border-slate-100 rounded-2xl px-3 py-2">
            <span className="text-xs font-black text-blue-700 w-24 shrink-0">
              {primeiroDia && hora ? dia(i).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' }) : '—'}
            </span>
            <span className="text-xs font-bold text-slate-800 truncate flex-1 min-w-0">{nomeDo(p)}</span>
            {formato === 'carrossel' && <span className="text-[11px] text-slate-500 shrink-0">{Math.min(fotosDo(p).length, FOTOS_POR_CARROSSEL) > 1 ? `${Math.min(fotosDo(p).length, FOTOS_POR_CARROSSEL)} fotos` : '1 foto (post)'}</span>}
            <button type="button" onClick={() => tirar(String(p.id))} disabled={!!andamento} aria-label="Tirar" className="p-1 text-slate-400 hover:text-red-600"><X size={14} /></button>
          </li>
        ))}
      </ul>

      <button type="button" onClick={agendar} disabled={!escolhidos.length || !primeiroDia || !hora || !!andamento}
        className="w-full text-sm font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-5 py-3 rounded-2xl flex items-center justify-center gap-2">
        <CalendarClock size={18} /> {andamento || `Agendar ${escolhidos.length || ''} ${escolhidos.length === 1 ? NOMES[formato][0] : NOMES[formato][1]}`}
      </button>
      <p className="text-xs text-slate-500">A arte e a legenda de cada um são criadas sozinhas. Deixe esta tela aberta até terminar.</p>
    </div>
  );
}
