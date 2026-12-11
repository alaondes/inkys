// Pedidos do mesmo produto nos 3 dias depois de cada post (não prova que veio do Instagram, mas dá uma pista).
import React, { useEffect, useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import { subscribeShared } from '../../hooks/sharedSnapshot';
import type { useAgenda } from './agenda';

type Pedido = { quando: number; itens: string[] };
const DIAS = 3;
const DIA = 24 * 60 * 60 * 1000;
const limpa = (s: string) => s.replace(/\s+/g, ' ').trim().toLowerCase();

export function Vendas({ agenda }: { agenda: ReturnType<typeof useAgenda> }) {
  const [pedidos, setPedidos] = useState<Pedido[] | null>(null);

  useEffect(() => {
    if (!agenda.conta) return;
    try {
      return subscribeShared('orders', (snapshot: any) => {
        setPedidos(snapshot.docs.map((d: any) => {
          const x = d.data();
          const bruto = x.date || x.createdAt;
          const data = bruto?.toDate ? bruto.toDate() : new Date(bruto);
          const cancelado = /cancel|or[cç]amento/i.test(String(x.status || ''));
          return { quando: cancelado ? NaN : data.getTime(), itens: (x.items || []).map((i: any) => limpa(String(i.name || ''))) };
        }).filter((p: Pedido) => !isNaN(p.quando)));
      }, () => {});
    } catch { /* sem permissão para ver pedidos: o quadro some */ }
  }, [agenda.conta]);

  if (!agenda.conta || !pedidos) return null;
  const agora = Date.now();
  const linhas = agenda.posts
    .filter(p => p.status === 'publicado' && p.tipo !== 'story' && new Date(p.quando).getTime() + DIAS * DIA < agora)
    .map(p => {
      const ini = new Date(p.quando).getTime();
      const nome = limpa(p.produto);
      const vendas = pedidos.filter(o => o.quando >= ini && o.quando <= ini + DIAS * DIA && o.itens.some(n => n.startsWith(nome.slice(0, 60)))).length;
      return { p, vendas };
    })
    .sort((a, b) => b.vendas - a.vendas || b.p.quando.localeCompare(a.p.quando))
    .slice(0, 8);

  if (linhas.length === 0) return null;
  return (
    <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-3">
      <span className="flex items-center gap-2 text-[10px] uppercase tracking-wider font-black text-slate-500"><ShoppingBag size={14} /> Pedidos nos {DIAS} dias depois do post</span>
      <p className="text-xs text-slate-500">Conta os pedidos do mesmo produto logo após a publicação. É uma pista: o cliente pode ter vindo de outro lugar.</p>
      {linhas.map(({ p, vendas }) => (
        <div key={p.id} className="flex items-center gap-3 border border-slate-100 rounded-2xl p-2">
          <img src={p.image_url} alt="" loading="lazy" className="w-10 h-12 rounded-lg object-cover bg-slate-100" />
          <span className="min-w-0 flex-1">
            <span className="block text-xs font-bold text-slate-800 truncate">{p.produto}</span>
            <span className="block text-xs text-slate-500">{new Date(p.quando).toLocaleDateString('pt-BR')}</span>
          </span>
          <span className={`text-xs font-black px-2 py-1 rounded-lg ${vendas ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-500'}`}>
            {vendas === 0 ? 'nenhum pedido' : vendas === 1 ? '1 pedido' : `${vendas} pedidos`}
          </span>
        </div>
      ))}
    </div>
  );
}
