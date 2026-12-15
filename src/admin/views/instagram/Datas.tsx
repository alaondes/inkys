// Datas que vendem: avisa com antecedência e já monta a semana de posts para cada uma.
import React from 'react';
import { CalendarHeart } from 'lucide-react';
import type { Product } from '../../../data/products';
import type { useAgenda } from './agenda';
import type { Modelo } from './arte';
import { nomeDo, temaDo } from './legendas';

type Data = { chave: string; nome: string; data: Date; combina: (nome: string) => boolean; modelo: Modelo; verbo: string };

const todos = () => true;

/** n-ésimo dia da semana (0 = domingo) do mês. */
const enesimo = (ano: number, mes: number, diaSemana: number, n: number) => {
  const primeiro = new Date(ano, mes, 1).getDay();
  return new Date(ano, mes, 1 + ((diaSemana - primeiro + 7) % 7) + (n - 1) * 7);
};

function datasDoAno(ano: number): Data[] {
  return [
    { chave: 'mulher', nome: 'Dia da Mulher', data: new Date(ano, 2, 8), combina: n => /mulher|esposa|filha|rainha|menina|\bm[ãa]es?\b/i.test(n), modelo: 'classico', verbo: 'presentes para elas' },
    { chave: 'maes', nome: 'Dia das Mães', data: enesimo(ano, 4, 0, 2), combina: n => /\bm[ãa]es?\b|mam[ãa]e|\bv[óo]\b|filh[ao]/i.test(n), modelo: 'classico', verbo: 'presentes para a mãe' },
    { chave: 'namorados', nome: 'Dia dos Namorados', data: new Date(ano, 5, 12), combina: n => /marido|esposa|namorad|casal|amor|carta/i.test(n), modelo: 'classico', verbo: 'presentes de casal' },
    { chave: 'avos', nome: 'Dia dos Avós', data: new Date(ano, 6, 26), combina: n => /\bav[óo]s?\b|\bv[óo]\b/i.test(n), modelo: 'classico', verbo: 'presentes para os avós' },
    { chave: 'pais', nome: 'Dia dos Pais', data: enesimo(ano, 7, 0, 2), combina: n => /\bpai\b|\bpais\b|papai/i.test(n), modelo: 'classico', verbo: 'presentes para o pai' },
    { chave: 'criancas', nome: 'Dia das Crianças', data: new Date(ano, 9, 12), combina: n => /crian|filh|infantil|kids/i.test(n), modelo: 'classico', verbo: 'presentes para as crianças' },
    { chave: 'bf', nome: 'Black Friday', data: enesimo(ano, 10, 5, 4), combina: todos, modelo: 'oferta', verbo: 'ofertas' },
    { chave: 'natal', nome: 'Natal', data: new Date(ano, 11, 25), combina: todos, modelo: 'natal', verbo: 'presentes de Natal' },
    { chave: 'anonovo', nome: 'Ano Novo', data: new Date(ano + 1, 0, 1), combina: todos, modelo: 'anonovo', verbo: 'presentes para começar o ano' },
  ];
}

const doisDigitos = (n: number) => String(n).padStart(2, '0');
const paraCampo = (d: Date) => `${d.getFullYear()}-${doisDigitos(d.getMonth() + 1)}-${doisDigitos(d.getDate())}`;
const DIA = 24 * 60 * 60 * 1000;

type Props = {
  agenda: ReturnType<typeof useAgenda>;
  produtos: Product[];
  disponivel: (p: Product, data: Date, modelo: Modelo) => boolean;
  sugerir: (ids: string[], modelo: Modelo, inicio: string) => void;
};

export function Datas({ agenda, produtos, disponivel, sugerir }: Props) {
  if (!agenda.conta) return null;
  const hoje = new Date();
  hoje.setHours(0, 0, 0, 0);

  const proximas = [...datasDoAno(hoje.getFullYear()), ...datasDoAno(hoje.getFullYear() + 1)]
    .filter(d => d.data.getTime() >= hoje.getTime())
    .sort((a, b) => a.data.getTime() - b.data.getTime())
    .slice(0, 3);

  const montar = (d: Data, candidatos: Product[]) => {
    // reveza os temas (nostalgia, fé, casal…) para a semana não ficar repetida
    const grupos = new Map<string | number, Product[]>();
    for (const p of candidatos) grupos.set(temaDo(nomeDo(p)), [...(grupos.get(temaDo(nomeDo(p))) || []), p]);
    const filas = [...grupos.values()].sort((a, b) => b.length - a.length);
    const escolhidos: Product[] = [];
    const nomes = new Set<string>();
    while (escolhidos.length < 7 && filas.some(f => f.length)) {
      for (const fila of filas) {
        const p = fila.shift();
        if (!p || escolhidos.length >= 7 || nomes.has(nomeDo(p))) continue;
        nomes.add(nomeDo(p));
        escolhidos.push(p);
      }
    }
    // termina no dia anterior à data; se não der tempo, começa amanhã (mesmo que já haja posts na fila: pode ter 2 no dia)
    const ideal = d.data.getTime() - escolhidos.length * DIA;
    sugerir(escolhidos.map(p => String(p.id)), d.modelo, paraCampo(new Date(Math.max(ideal, hoje.getTime() + DIA))));
  };

  return (
    <div className="bg-white border border-slate-200/80 p-6 rounded-3xl shadow-2xs space-y-3">
      <span className="flex items-center gap-2 text-[10px] uppercase tracking-wider font-black text-slate-500"><CalendarHeart size={14} /> Próximas datas que vendem</span>
      {proximas.map(d => {
        const dias = Math.round((d.data.getTime() - hoje.getTime()) / DIA);
        const candidatos = produtos.filter(p => disponivel(p, d.data, d.modelo) && d.combina(nomeDo(p)));
        return (
          <div key={d.chave} className="flex flex-wrap items-center gap-3 border border-slate-100 rounded-2xl p-3">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-black text-slate-800">{d.nome}</p>
              <p className="text-xs text-slate-500">
                {d.data.toLocaleDateString('pt-BR', { day: '2-digit', month: 'long' })} · {dias === 0 ? 'é hoje' : dias === 1 ? 'falta 1 dia' : `faltam ${dias} dias`}
                {' · '}{candidatos.length ? `${candidatos.length} ${candidatos.length === 1 ? 'produto combina' : 'produtos combinam'}` : 'nenhum produto combina ainda'}
              </p>
            </div>
            <button type="button" disabled={!candidatos.length} onClick={() => montar(d, candidatos)}
              className="text-xs font-black text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-40 px-4 py-2.5 rounded-xl">
              Montar posts para essa data
            </button>
          </div>
        );
      })}
    </div>
  );
}
