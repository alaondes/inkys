import { useState } from 'react';
import { HelpCircle, PlayCircle, Lightbulb, BookOpen, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader, SectionCard } from '../components/ui';
import { useSettings } from '../../context/SettingsContext';
import { AJUDA_TELAS, GLOSSARIO } from '../helpCatalog';

// Na ordem em que a loja funciona de verdade: do cadastro até olhar o resultado.
const PRIMEIROS_PASSOS: [string, string, string][] = [
  ['Cadastre seus produtos', '/admin/products', 'Produtos: nome, foto, categoria e preço. Na aba Precificação, informe o custo para ver o lucro.'],
  ['Cadastre seus clientes', '/admin/customers', 'Clientes: assim os dados já vêm preenchidos nos pedidos.'],
  ['Faça o primeiro pedido', '/admin/pos', 'Novo Pedido: escolha os produtos, o cliente e a forma de pagamento.'],
  ['Acompanhe a produção', '/admin/orders', 'Pedidos & Produção: use o Quadro para levar cada pedido da arte até a entrega.'],
  ['Controle o dinheiro', '/admin/cash', 'Caixa & Contabilidade: lance despesas e veja o que vence.'],
  ['Veja o resultado', '/admin/reports', 'Relatórios: faturamento, ticket médio e lucro de cada venda.'],
];

export function Help() {
  const { settings } = useSettings();
  const [busca, setBusca] = useState('');
  const url = String((settings as any).tutorialVideoUrl || '');
  const yt = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1];
  const q = busca.trim().toLowerCase();
  const termos = GLOSSARIO.filter(t => !q || (t.termo + ' ' + t.significado).toLowerCase().includes(q));

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={HelpCircle} title="Ajuda" subtitle="Primeiros passos, o que faz cada tela e o significado dos termos" />

      <SectionCard icon={Lightbulb} title="Primeiros passos">
        <ol className="px-5 pb-5 space-y-3">
          {PRIMEIROS_PASSOS.map(([titulo, path, texto], i) => (
            <li key={path} className="flex gap-3 text-sm text-slate-600">
              <b className="w-6 h-6 shrink-0 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center text-xs">{i + 1}</b>
              <Link to={path} className="hover:underline"><b className="text-slate-800">{titulo}.</b> {texto}</Link>
            </li>
          ))}
        </ol>
      </SectionCard>

      <SectionCard icon={BookOpen} title="O que faz cada tela">
        <div className="px-5 pb-5 divide-y divide-slate-100">
          {AJUDA_TELAS.filter(t => t.path !== '/admin/help').map(t => (
            <details key={t.path} className="group py-3">
              <summary className="cursor-pointer list-none flex items-center justify-between gap-3">
                <span className="font-bold text-slate-800 text-sm">{t.titulo}</span>
                <span className="text-xs text-slate-400 group-open:hidden">ver</span>
              </summary>
              <p className="text-sm text-slate-600 mt-2">{t.oQueE}</p>
              {t.passos.length > 0 && (
                <ol className="mt-2 space-y-1 text-sm text-slate-500 list-decimal pl-5">
                  {t.passos.map((p, i) => <li key={i}>{p}</li>)}
                </ol>
              )}
              <Link to={t.path} className="inline-block mt-2 text-xs font-bold text-blue-600 hover:underline">Abrir esta tela →</Link>
            </details>
          ))}
        </div>
      </SectionCard>

      <SectionCard icon={Search} title="Dicionário: o que significa cada termo">
        <div className="px-5 pb-5 space-y-3">
          <input
            value={busca}
            onChange={e => setBusca(e.target.value)}
            placeholder="Procurar um termo (ex.: DRE, margem, SKU)"
            className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-slate-400"
          />
          <dl className="space-y-3">
            {termos.map(t => (
              <div key={t.termo}>
                <dt className="text-sm font-bold text-slate-800">{t.termo}</dt>
                <dd className="text-sm text-slate-600">{t.significado}{t.exemplo && <span className="block text-xs text-slate-400 italic mt-0.5">Exemplo: {t.exemplo}</span>}</dd>
              </div>
            ))}
            {termos.length === 0 && <p className="text-sm text-slate-400">Nenhum termo encontrado.</p>}
          </dl>
        </div>
      </SectionCard>

      <SectionCard icon={PlayCircle} title="Tutorial em vídeo">
        <div className="px-5 pb-5">
          {yt
            ? <iframe className="w-full aspect-video rounded-2xl" src={`https://www.youtube.com/embed/${yt}`} title="Tutorial" allowFullScreen />
            : <div className="aspect-video rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm text-center px-4">Vídeo ainda não configurado (Configurações → Empresa & Orçamento)</div>}
        </div>
      </SectionCard>
    </div>
  );
}
