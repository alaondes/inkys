import React from 'react';
import { HelpCircle, PlayCircle, Lightbulb } from 'lucide-react';
import { Link } from 'react-router-dom';
import { PageHeader, SectionCard } from '../components/ui';
import { useSettings } from '../../context/SettingsContext';

const TIPS: [string, string, string][] = [
  ['Materiais', '/admin/materials', 'Comece cadastrando seus Materiais com os preços de compra'],
  ['Produtos', '/admin/products', 'Crie seus Produtos associando os materiais utilizados'],
  ['Clientes', '/admin/customers', 'Cadastre seus Clientes para organizar os pedidos'],
  ['Pedidos', '/admin/orders', 'Gere Pedidos e acompanhe tudo pelo Início'],
  ['Calculadoras', '/admin/calculators', 'Use as Calculadoras para simular preços rapidamente'],
];

export function Help() {
  const { settings } = useSettings();
  const url = String((settings as any).tutorialVideoUrl || '');
  const yt = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1];
  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={HelpCircle} title="Ajuda" subtitle="Aprenda a usar todas as funcionalidades da plataforma" />
      <SectionCard icon={PlayCircle} title="Tutorial Completo">
        <div className="px-5 pb-5">
          <p className="text-sm text-slate-500 mb-3">Assista ao vídeo e aprenda como utilizar o painel. </p>
          {yt
            ? <iframe className="w-full aspect-video rounded-2xl" src={`https://www.youtube.com/embed/${yt}`} title="Tutorial" allowFullScreen />
            : <div className="aspect-video rounded-2xl bg-slate-100 flex items-center justify-center text-slate-400 text-sm text-center px-4">Vídeo ainda não configurado (Configurações → Empresa & Orçamento)</div>}
        </div>
      </SectionCard>
      <SectionCard icon={Lightbulb} title="Dicas Rápidas">
        <ol className="px-5 pb-5 space-y-3">
          {TIPS.map(([name, path, text], i) => (
            <li key={name} className="flex gap-3 text-sm text-slate-600"><b className="text-slate-400">{i + 1}.</b><Link to={path} className="hover:underline">{text}</Link></li>
          ))}
        </ol>
      </SectionCard>
    </div>
  );
}
