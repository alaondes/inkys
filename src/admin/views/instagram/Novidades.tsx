// Avisa dos produtos cadastrados há pouco que ainda não foram para o Instagram.
import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import type { Product } from '../../../data/products';
import type { useAgenda } from './agenda';
import { fotosDo } from './fotos';
import { nomeDo } from './legendas';
import { smallImageUrl } from '../../../lib/urlUtils';

const DIAS_DE_NOVIDADE = 30;
const CHAVE = 'inkys-insta-dispensados';

// o código de um produto novo é a data em que ele foi cadastrado, em milissegundos
const cadastradoEm = (p: Product) => (/^\d{12,}$/.test(String(p.id)) ? Number(p.id) : 0);

const lerDispensados = (): string[] => {
  try { return JSON.parse(localStorage.getItem(CHAVE) || '[]'); } catch { return []; }
};

type Props = {
  agenda: ReturnType<typeof useAgenda>;
  produtos: Product[];
  jaPostado: (p: Product) => boolean;
  montar: (ids: string[]) => void;
};

export function Novidades({ agenda, produtos, jaPostado, montar }: Props) {
  const [dispensados, setDispensados] = useState<string[]>(lerDispensados);
  const [desmarcados, setDesmarcados] = useState<string[]>([]);
  if (!agenda.conta) return null;

  const limite = Date.now() - DIAS_DE_NOVIDADE * 24 * 60 * 60 * 1000;
  const novos = produtos
    .filter(p => cadastradoEm(p) > limite && !dispensados.includes(String(p.id)) && !jaPostado(p))
    .sort((a, b) => cadastradoEm(b) - cadastradoEm(a))
    .slice(0, 7);
  if (novos.length === 0) return null;
  const escolhidos = novos.filter(p => !desmarcados.includes(String(p.id)));

  const dispensar = () => {
    const todos = [...new Set([...dispensados, ...novos.map(p => String(p.id))])];
    localStorage.setItem(CHAVE, JSON.stringify(todos));
    setDispensados(todos);
  };

  return (
    <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-3">
      <span className="flex items-center gap-2 text-[10px] uppercase tracking-wider font-black text-slate-500">
        <Sparkles size={14} /> {novos.length === 1 ? '1 produto novo' : `${novos.length} produtos novos`} sem post no Instagram
      </span>
      <div className="flex flex-wrap gap-2">
        {novos.map(p => {
          const marcado = !desmarcados.includes(String(p.id));
          return (
            <button key={p.id} type="button" aria-pressed={marcado} onClick={() => setDesmarcados(d => marcado ? [...d, String(p.id)] : d.filter(x => x !== String(p.id)))}
              className={`flex items-center gap-2 border rounded-2xl p-2 pr-3 max-w-full text-left ${marcado ? 'border-blue-500 bg-blue-50' : 'border-slate-100 opacity-60'}`}>
              <input type="checkbox" checked={marcado} readOnly tabIndex={-1} className="pointer-events-none" />
              <img src={smallImageUrl(fotosDo(p)[0] || p.image, 80)} referrerPolicy="no-referrer" alt="" className="w-10 h-10 rounded-lg object-cover bg-slate-100" />
              <span className="text-xs font-bold text-slate-800 truncate">{nomeDo(p)}</span>
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="button" disabled={escolhidos.length === 0} onClick={() => montar(escolhidos.map(p => String(p.id)))}
          className="text-xs font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 px-4 py-2.5 rounded-xl">
          ✨ Montar com {escolhidos.length === 1 ? '1 marcado' : `os ${escolhidos.length} marcados`}
        </button>
        <button type="button" onClick={dispensar} className="text-xs font-bold text-slate-500 underline">Não postar esses</button>
      </div>
      <p className="text-xs text-slate-500">Clique nos produtos para marcar ou desmarcar. Você confere a arte e o dia antes de agendar. Cada produto sai em um dia.</p>
    </div>
  );
}
