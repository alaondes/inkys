// Quais posts renderam mais curtidas e comentários (dados do próprio Instagram).
import React from 'react';
import { Heart, MessageCircle } from 'lucide-react';
import type { useAgenda } from './agenda';

export function Desempenho({ agenda }: { agenda: ReturnType<typeof useAgenda> }) {
  if (!agenda.conta || agenda.recentes.length === 0) return null;
  // comentário vale mais que curtida: quem comenta quer comprar ou perguntar
  const nota = (p: { curtidas: number; comentarios: number }) => p.curtidas + p.comentarios * 3;
  const ranking = [...agenda.recentes].sort((a, b) => nota(b) - nota(a)).slice(0, 8);
  const media = Math.round(agenda.recentes.reduce((s, p) => s + p.curtidas, 0) / agenda.recentes.length);

  return (
    <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-3">
      <div className="flex flex-wrap items-baseline gap-x-3">
        <span className="text-[10px] uppercase tracking-wider font-black text-slate-500">Posts que mais funcionaram</span>
        <span className="text-xs text-slate-500">média de {media} curtidas nos últimos {agenda.recentes.length} posts</span>
      </div>
      {ranking.map((p, i) => {
        const titulo = p.legenda.split(String.fromCharCode(10))[0] || 'Sem legenda';
        return (
          <a key={p.id} href={p.link || undefined} target="_blank" rel="noreferrer" className="flex items-center gap-3 border border-slate-100 rounded-2xl p-2 hover:bg-slate-50">
            <span className="w-5 text-center text-xs font-black text-slate-400">{i + 1}</span>
            <img src={p.image_url || undefined} alt="" loading="lazy" className="w-10 h-12 rounded-lg object-cover bg-slate-100" />
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-slate-800 truncate">{titulo}</span>
              <span className="block text-xs text-slate-500">{new Date(p.quando).toLocaleDateString('pt-BR')}</span>
            </span>
            <span className="flex items-center gap-1 text-xs font-bold text-slate-600"><Heart size={14} /> {p.curtidas}</span>
            <span className="flex items-center gap-1 text-xs font-bold text-slate-600"><MessageCircle size={14} /> {p.comentarios}</span>
          </a>
        );
      })}
    </div>
  );
}
