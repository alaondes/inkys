import React, { useState } from 'react';
import { Calculator, Clock, Printer, TrendingUp, Hammer } from 'lucide-react';
import { Link } from 'react-router-dom';
import { formatPrice } from '../../data/products';
import { useSettings } from '../../context/SettingsContext';
import { PageHeader, SectionCard } from '../components/ui';
import { Field, inputCls } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

const num = (v: string) => Math.max(0, Number(String(v).replace(',', '.')) || 0);

export function Calculators() {
  const { settings, updateSettings } = useSettings();
  const r: any = settings?.pricingRules || {};
  const { items: fixedCosts } = useCollection<any>('fixed_costs');
  const fixedFromList = fixedCosts.reduce((t, c) => t + (Number(c.amount) || 0), 0);
  const fixedFromRules = ['rentCostMonthly', 'utilitiesCostMonthly', 'salariesCostMonthly', 'marketingCostMonthly', 'softwareAccountingCostMonthly', 'otherFixedCostsMonthly']
    .reduce((s, k) => s + (Number(r[k]) || 0), 0);
  const fixedMonthly = fixedFromList > 0 ? fixedFromList : fixedFromRules;

  const [hpd, setHpd] = useState(''); const [dpw, setDpw] = useState(''); const [goal, setGoal] = useState('');
  const hoursMonth = num(hpd) * num(dpw) * 4.33;
  const basic = hoursMonth ? num(goal) / hoursMonth : 0;
  const real = hoursMonth ? (num(goal) + fixedMonthly) / hoursMonth : 0;

  const [ink, setInk] = useState(''); const [unit, setUnit] = useState('Garrafinha'); const [colors, setColors] = useState('4'); const [pages, setPages] = useState('');
  const totalInk = num(ink) * num(colors);
  const perPage = num(pages) ? totalInk / num(pages) : 0;

  // Mão de obra: quanto custa o tempo gasto em cada produto.
  const [rate, setRate] = useState(String((settings as any)?.laborHourlyRate || ''));
  const [minutes, setMinutes] = useState('');
  const hourRate = num(rate) || real || basic;
  const laborCost = (hourRate / 60) * num(minutes);

  const Row = ({ a, b, strong }: { a: string; b: string; strong?: boolean }) => (
    <div className={`flex justify-between text-sm py-1 ${strong ? 'font-black border-t border-slate-100 mt-1 pt-2' : ''}`}><span className="text-slate-500">{a}</span><span>{b}</span></div>
  );

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Calculator} title="Calculadoras" subtitle="Descubra quanto vale a sua hora e quanto custa cada impressão." />
      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard icon={Clock} title="Calculadora de Valor da Hora">
          <div className="px-5 pb-5 space-y-3">
            <p className="flex items-center gap-2 text-sm font-bold text-slate-700"><TrendingUp size={16} /> Seus Parâmetros de Trabalho</p>
            <Field label="Horas por dia"><input className={inputCls} inputMode="decimal" placeholder="0" value={hpd} onChange={e => setHpd(e.target.value)} /></Field>
            <Field label="Dias por semana"><input className={inputCls} inputMode="decimal" placeholder="0" value={dpw} onChange={e => setDpw(e.target.value)} /></Field>
            <Field label="Ganho desejado (R$)"><input className={inputCls} inputMode="decimal" placeholder="0" value={goal} onChange={e => setGoal(e.target.value)} /></Field>
            <div className="rounded-2xl bg-slate-50 p-3">
              <p className="text-sm font-bold">Seus Custos Fixos Mensais</p>
              {fixedMonthly > 0
                ? <p className="text-sm text-slate-600">{formatPrice(fixedMonthly)} por mês <span className="text-slate-400">(vem de Financeiro → Custos Fixos)</span></p>
                : <p className="text-sm text-slate-500">Nenhum custo fixo cadastrado. Adicione em <Link to="/admin/cash" className="font-bold underline">Financeiro → Custos Fixos</Link>.</p>}
            </div>
            <div className="rounded-2xl bg-pink-50 p-4 text-center"><p className="text-[11px] font-bold text-slate-500 uppercase">Valor básico da hora</p><p className="text-3xl font-black text-pink-600">{formatPrice(basic)}</p><p className="text-xs text-slate-500">{hoursMonth.toFixed(0)} horas/mês × {formatPrice(basic)}</p></div>
            <div className="rounded-2xl bg-red-50 p-4 text-center"><p className="text-[11px] font-bold text-slate-500 uppercase">Valor real da hora</p><p className="text-3xl font-black text-red-600">{formatPrice(real)}</p><p className="text-xs text-slate-500">Com custos fixos inclusos</p></div>
            <div className="rounded-2xl border border-slate-200 p-3">
              <p className="text-sm font-black mb-1">Faturamento necessário</p>
              <Row a="Ganho desejado" b={formatPrice(num(goal))} /><Row a="Custos fixos" b={formatPrice(fixedMonthly)} />
              <Row a="Total necessário" b={formatPrice(num(goal) + fixedMonthly)} strong />
            </div>
            <div className="rounded-2xl border border-slate-200 p-3 text-center">
              <p className="text-sm font-black mb-2">Comparação de Valores</p>
              <p className="text-xs text-slate-500">Valor básico (sem custos fixos)</p><p className="text-xl font-black text-pink-600">{formatPrice(basic)}</p>
              <p className="text-xs text-slate-500 mt-2">Valor real (com custos fixos)</p><p className="text-xl font-black text-red-600">{formatPrice(real)}</p>
              <p className="text-xs text-slate-500 mt-2">Diferença</p><p className="text-xl font-black">{formatPrice(real - basic)}</p>
            </div>
          </div>
        </SectionCard>

        <SectionCard icon={Hammer} title="Mão de Obra">
          <div className="px-5 pb-5 space-y-3">
            <p className="text-sm text-slate-500">Quanto vale o seu tempo em cada produto. Se você não preencher, uso o valor real da hora calculado ao lado.</p>
            <Field label="Valor da sua hora (R$)" hint={real ? `Sugestão: ${formatPrice(real)}` : undefined}><input className={inputCls} inputMode="decimal" placeholder="0" value={rate} onChange={e => setRate(e.target.value)} /></Field>
            <Field label="Minutos gastos no item"><input className={inputCls} inputMode="decimal" placeholder="0" value={minutes} onChange={e => setMinutes(e.target.value)} /></Field>
            <div className="rounded-2xl bg-pink-50 p-4 text-center"><p className="text-[11px] font-bold text-slate-500 uppercase">Custo de mão de obra do item</p><p className="text-3xl font-black text-pink-600">{formatPrice(laborCost)}</p></div>
            <button type="button" className="w-full border border-slate-200 rounded-xl py-2.5 text-sm font-bold" onClick={() => { updateSettings({ laborHourlyRate: num(rate) || real } as any); }}>Salvar como minha hora padrão</button>
          </div>
        </SectionCard>

        <SectionCard icon={Printer} title="Calculadora de Impressão">
          <div className="px-5 pb-5 space-y-3">
            <Field label="Preço da tinta (R$)"><input className={inputCls} inputMode="decimal" placeholder="0" value={ink} onChange={e => setInk(e.target.value)} /></Field>
            <Field label="Unidade da tinta"><select className={inputCls} value={unit} onChange={e => setUnit(e.target.value)}>{['Garrafinha', 'Cartucho', 'Litro', 'Frasco'].map(u => <option key={u}>{u}</option>)}</select></Field>
            <Field label="Quantidade de cores" hint="Exemplo: 4 cores (preto, ciano, magenta, amarelo)"><input className={inputCls} inputMode="numeric" value={colors} onChange={e => setColors(e.target.value)} /></Field>
            <Field label="Páginas por conjunto completo" hint="Quantas páginas consegue imprimir com todas as cores cheias"><input className={inputCls} inputMode="numeric" placeholder="0" value={pages} onChange={e => setPages(e.target.value)} /></Field>
            <div className="rounded-2xl bg-pink-50 p-4 flex justify-between items-center"><div><p className="text-[11px] font-bold text-slate-500 uppercase">Custo total das tintas</p><p className="text-xs text-slate-500">{num(colors)} cores × {formatPrice(num(ink))}</p></div><p className="text-2xl font-black text-pink-600">{formatPrice(totalInk)}</p></div>
            <div className="rounded-2xl bg-pink-50 p-4 text-center"><p className="text-[11px] font-bold text-slate-500 uppercase">Custo por impressão</p><p className="text-3xl font-black text-pink-500">{formatPrice(perPage)}</p><p className="text-xs text-slate-500">Por página impressa</p></div>
            <p className="text-sm font-black">Exemplos de quantidade:</p>
            <div className="grid grid-cols-2 gap-2">{[10, 50, 100, 500].map(n => <div key={n} className="bg-slate-50 rounded-xl p-3"><p className="text-sm font-bold">{n} páginas</p><p className="text-sm text-slate-500">{formatPrice(perPage * n)}</p></div>)}</div>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
