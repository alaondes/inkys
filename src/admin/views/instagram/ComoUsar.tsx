import React from 'react';
import { HelpCircle } from 'lucide-react';

const PASSOS: [string, string][] = [
  ['Escolha o produto', 'Na lista da esquerda. A arte e a legenda ficam prontas sozinhas. Quem já saiu tem o selo "Já postado".'],
  ['Escolha o modelo da arte', 'Clássico, Natal, Novidade ou Oferta (use Oferta só quando estiver em promoção). A legenda muda junto.'],
  ['Confira e ajuste', 'Cada post mostra 1 caneca: toque na foto que quiser usar. No carrossel, cada foto marcada vira um slide. Use "Outra legenda" se quiser outra frase.'],
  ['Escolha o formato', 'Um post, Carrossel (várias fotos para arrastar) ou Story (some em 24 horas, sem legenda).'],
  ['Escolha o dia e a hora e clique em Agendar', 'O post sai sozinho, com o computador desligado. Pode demorar até 5 minutos depois da hora marcada.'],
  ['Vários de uma vez', 'Clique em "Vários de uma vez", depois em "Sugerir 7 variados" (ou marque os que quiser). Sai um post por dia.'],
  ['Mudar ou apagar', 'Na lista "Posts agendados": o lápis muda o dia, a hora e a legenda; a lixeira apaga.'],
  ['Cores do calendário', 'Laranja forte = dia com mais de um post. Vermelho = post que não saiu (você também recebe um aviso no celular).'],
  ['Se o preço mudar', 'O painel avisa em laranja na lista. Em post simples, clique em "Refazer a arte". Em carrossel e story, apague e agende de novo.'],
];

export function ComoUsar() {
  return (
    <details className="bg-white border border-slate-200/80 rounded-3xl shadow-2xs group">
      <summary className="flex items-center gap-2 cursor-pointer select-none p-5 text-sm font-black text-slate-700 list-none">
        <HelpCircle size={18} className="text-blue-600" /> Como usar esta tela
        <span className="ml-auto text-xs font-bold text-slate-400 group-open:hidden">abrir</span>
        <span className="ml-auto text-xs font-bold text-slate-400 hidden group-open:inline">fechar</span>
      </summary>
      <ol className="px-6 pb-6 space-y-3">
        {PASSOS.map(([titulo, texto], i) => (
          <li key={titulo} className="flex gap-3">
            <span className="shrink-0 w-6 h-6 rounded-full bg-blue-50 text-blue-700 text-xs font-black flex items-center justify-center">{i + 1}</span>
            <span className="text-sm text-slate-600"><b className="text-slate-800">{titulo}.</b> {texto}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
