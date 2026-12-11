// Calendário do mês: mostra em que dias há post e destaca dias com mais de um.
import React, { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { useAgenda } from './agenda';

const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

export function Calendario({ agenda }: { agenda: ReturnType<typeof useAgenda> }) {
  const hoje = new Date();
  const [mes, setMes] = useState(() => new Date(hoje.getFullYear(), hoje.getMonth(), 1));
  if (!agenda.conta) return null;

  const diasNoMes = new Date(mes.getFullYear(), mes.getMonth() + 1, 0).getDate();
  const casas = [
    ...Array<null>(mes.getDay()).fill(null),
    ...Array.from({ length: diasNoMes }, (_, i) => new Date(mes.getFullYear(), mes.getMonth(), i + 1)),
  ];
  // posts do painel + os que já estão no Instagram (feitos por fora), todos no mesmo formato
  const itens = [
    ...agenda.posts.map(p => ({ id: p.id, quando: p.quando, image_url: p.image_url, produto: p.produto, status: p.status })),
    ...agenda.externos.map(x => ({ id: x.id, quando: x.quando, image_url: x.image_url, produto: x.legenda.split(String.fromCharCode(10))[0], status: 'publicado' as const })),
  ];
  const andar = (n: number) => setMes(new Date(mes.getFullYear(), mes.getMonth() + n, 1));
  const seta = 'p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50';

  return (
    <div className="bg-white border border-slate-200/80 p-4 sm:p-6 rounded-3xl shadow-2xs space-y-3">
      <div className="flex items-center gap-3">
        <span className="text-[10px] uppercase tracking-wider font-black text-slate-500 mr-auto">Calendário</span>
        <button type="button" onClick={() => andar(-1)} aria-label="Mês anterior" className={seta}><ChevronLeft size={16} /></button>
        <span className="text-sm font-black text-slate-800 first-letter:uppercase w-36 text-center">
          {mes.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}
        </span>
        <button type="button" onClick={() => andar(1)} aria-label="Próximo mês" className={seta}><ChevronRight size={16} /></button>
      </div>

      <div className="grid grid-cols-7 gap-1">
        {SEMANA.map(d => <span key={d} className="text-[10px] font-black text-slate-400 text-center">{d}</span>)}
        {casas.map((dia, i) => {
          if (!dia) return <span key={`v${i}`} />;
          const doDia = itens
            .filter(p => new Date(p.quando).toDateString() === dia.toDateString())
            .sort((a, b) => a.quando.localeCompare(b.quando));
          const eHoje = dia.toDateString() === hoje.toDateString();
          const cor = doDia.some(p => p.status === 'erro') ? 'border-red-400 bg-red-50'
            : doDia.length > 1 ? 'border-2 border-orange-600 bg-orange-200'
            : doDia.length ? 'border-blue-200 bg-blue-50'
            : 'border-slate-100';
          return (
            <div key={i} className={`min-h-[72px] border rounded-xl p-1 ${cor}`}>
              <span className={`text-[11px] font-black ${eHoje ? 'bg-slate-900 text-white rounded-md px-1.5' : 'text-slate-500'}`}>{dia.getDate()}</span>
              <div className="flex flex-wrap gap-0.5 mt-1">
                {doDia.map(p => (
                  <img key={p.id} src={p.image_url || undefined} alt={p.produto} loading="lazy"
                    title={`${new Date(p.quando).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} – ${p.produto}`}
                    className={`w-8 h-10 rounded object-cover bg-slate-200 ${p.status === 'publicado' ? 'opacity-50' : ''}`} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-slate-500">Laranja forte: dia com mais de um post. Foto clarinha: já publicado.</p>
    </div>
  );
}
