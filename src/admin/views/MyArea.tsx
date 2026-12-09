import React, { useMemo, useState } from 'react';
import { UserCircle, ChevronLeft, ChevronRight, ShoppingBag, Wallet, Hourglass, TrendingUp, Target, Clock, Palmtree } from 'lucide-react';
import { auth } from '../../lib/banco';
import { useCollection } from '../hooks/useCollection';
import { PageHeader, StatCard, StatGrid, EmptyState, SectionCard, Pill } from '../components/ui';
import { toDate } from '../utils/saleProfit';

// Tela do próprio colaborador: só mostra os dados ligados ao e-mail com que ele entrou.
// A segurança é no banco (cada pessoa só consegue ler o que é dela); aqui é só a apresentação.

const brl = (n: number) => 'R$ ' + (Number(n) || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const NOMES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const monthName = (ym: string) => { const [y, m] = ym.split('-'); return `${NOMES[(Number(m) || 1) - 1]} de ${y}`; };
const shortMonth = (ym: string) => { const [y, m] = ym.split('-'); return NOMES[(Number(m) || 1) - 1].slice(0, 3) + '/' + y.slice(2); };
const shift = (ym: string, d: number) => { const [y, m] = ym.split('-').map(Number); const t = new Date(y, m - 1 + d, 1); return `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}`; };
const br = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '—');
const mins = (a?: string, b?: string) => {
  if (!a || !b) return 0;
  const [h1, m1] = a.split(':').map(Number); const [h2, m2] = b.split(':').map(Number);
  const d = h2 * 60 + m2 - (h1 * 60 + m1);
  return d > 0 ? d : 0;
};
const hm = (m: number) => `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;

// O SectionCard não dá margem ao conteúdo; aqui ele ganha o respiro padrão dos cartões.
const Card = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <SectionCard title={title}><div className="px-5 pb-5 pt-1">{children}</div></SectionCard>
);

const PAID = ['Pago', 'Enviado'];
const NOT_SALE = ['Orçamento', 'Cancelado', 'Recusado', 'Expirado'];

export function MyArea() {
  const email = (auth.currentUser?.email || '').toLowerCase();
  const { items: emps, loading } = useCollection<any>('hr_employees');
  const { items: allPayrolls } = useCollection<any>('hr_payrolls');
  const { items: allTimes } = useCollection<any>('hr_time_records');
  const { items: allVacations } = useCollection<any>('hr_vacations');
  const { items: orders } = useCollection<any>('orders');
  const [month, setMonth] = useState(() => new Date().toLocaleDateString('en-CA').slice(0, 7));

  // O banco só entrega a ficha de quem entrou; o filtro por e-mail é uma segunda trava.
  const me = emps.find(e => String(e.email || '').trim().toLowerCase() === email) || null;
  const pct = Number(me?.commissionPct) || 0;
  const own = (l: any[]) => l.filter(x => me && x.employeeId === me.id); // o administrador também recebe os dados de todos
  const payrolls = own(allPayrolls), times = own(allTimes), vacations = own(allVacations);

  const mine = useMemo(() => {
    if (!me) return [];
    const mail = String(me.email || '').trim().toLowerCase();
    return orders.filter((o: any) =>
      !o.isQuote && !NOT_SALE.includes(String(o.status || '')) &&
      ((mail && String(o.sellerEmail || '').toLowerCase() === mail) || (o.sellerName && o.sellerName === me.name))
    ).map((o: any) => {
      const paid = PAID.includes(String(o.status));
      const date = paid ? (toDate(o.paidAt) || toDate(o.createdAt) || toDate(o.date)) : (toDate(o.createdAt) || toDate(o.date));
      const total = Number(o.total) || 0;
      return { id: String(o.id), customer: o.customer || 'Cliente balcão', paid, date, total, commission: Math.round(total * pct) / 100, status: String(o.status) };
    });
  }, [orders, me, pct]);

  const ofMonth = (ym: string) => mine.filter(s => s.date.slice(0, 7) === ym);
  const cur = ofMonth(month);
  const paid = cur.filter(s => s.paid);
  const pending = cur.filter(s => !s.paid);
  const sum = (l: typeof cur, k: 'total' | 'commission') => l.reduce((n, s) => n + s[k], 0);
  const soldPaid = sum(paid, 'total');
  const goal = Number(me?.salesGoalMonthly) || 0;
  const goalPct = goal > 0 ? Math.min(100, Math.round((soldPaid / goal) * 100)) : 0;

  const pay = payrolls.find((p: any) => p.referenceMonth === month);
  const myTimes = times.filter((t: any) => String(t.date || '').slice(0, 7) === month).sort((a: any, b: any) => String(a.date).localeCompare(String(b.date)));
  const worked = myTimes.reduce((n: number, t: any) => n + (t.type === 'normal' ? mins(t.entry1, t.exit1) + mins(t.entry2, t.exit2) : 0), 0);
  const faltas = myTimes.filter((t: any) => t.type === 'falta').length;
  const myVac = [...vacations].sort((a: any, b: any) => String(b.startDate).localeCompare(String(a.startDate)));

  const history = Array.from({ length: 6 }, (_, i) => shift(month, -i)).map(ym => {
    const l = ofMonth(ym).filter(s => s.paid);
    const p = payrolls.find((x: any) => x.referenceMonth === ym);
    return { ym, count: l.length, total: sum(l, 'total'), commission: sum(l, 'commission'), net: p ? Number(p.netSalary) || 0 : null, status: p?.status || '' };
  });

  if (loading) return <div className="p-8 text-center text-slate-400 text-sm">Carregando...</div>;
  if (!me) {
    return (
      <div className="space-y-4">
        <PageHeader icon={UserCircle} title="Minha área" subtitle="Suas vendas, comissão e pagamento." />
        <EmptyState icon={UserCircle} title="Seu cadastro de colaborador ainda não está ligado"
          text={`Peça ao administrador para cadastrar você no RH usando o e-mail ${email || 'com que você entrou'}. Depois disso, suas vendas, comissão e holerite aparecem aqui.`} />
      </div>
    );
  }

  const estimated = (Number(me.baseSalary) || 0) + sum(paid, 'commission');

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={UserCircle} title="Minha área" subtitle={`${me.name} · ${me.roleTitle || 'Colaborador'}`} />

      <div className="flex items-center justify-between bg-white rounded-2xl border border-amber-100 px-2 py-1.5">
        <button onClick={() => setMonth(shift(month, -1))} className="p-2 rounded-xl hover:bg-slate-100" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <span className="font-black text-slate-800">{monthName(month).replace(/^./, c => c.toUpperCase())}</span>
        <button onClick={() => setMonth(shift(month, 1))} className="p-2 rounded-xl hover:bg-slate-100" aria-label="Próximo mês"><ChevronRight size={18} /></button>
      </div>

      <StatGrid>
        <StatCard icon={ShoppingBag} tone="blue" label="Vendas pagas" value={paid.length} hint={brl(soldPaid)} />
        <StatCard icon={Wallet} tone="green" label="Comissão a receber" value={brl(sum(paid, 'commission'))} hint={pct ? `${pct}% das vendas pagas` : 'sem comissão cadastrada'} />
        <StatCard icon={Hourglass} tone="amber" label="Comissão prevista" value={brl(sum(pending, 'commission'))} hint={`${pending.length} venda(s) ainda não paga(s)`} />
        <StatCard icon={TrendingUp} tone="violet" label="Total vendido" value={brl(sum(cur, 'total'))} hint="pagas + pendentes" />
      </StatGrid>

      {goal > 0 && (
        <Card title="Meta do mês">
          <div className="flex items-center gap-3">
            <Target size={20} className="text-violet-500 shrink-0" />
            <div className="flex-1">
              <div className="h-3 rounded-full bg-slate-100 overflow-hidden"><div className="h-full bg-violet-500 rounded-full" style={{ width: goalPct + '%' }} /></div>
              <p className="text-xs text-slate-500 mt-1.5">{brl(soldPaid)} de {brl(goal)} · {goalPct}%{soldPaid >= goal ? ' 🎉 meta batida!' : ` · faltam ${brl(goal - soldPaid)}`}</p>
            </div>
          </div>
        </Card>
      )}

      <Card title={`Holerite de ${shortMonth(month)}`}>
        {pay ? (
          <div className="space-y-1.5 text-sm">
            {[['Salário base', pay.baseSalary], ['Comissão', pay.commissionAmount], ['Bônus', pay.bonusAmount], ['Horas extras', pay.overtimeAmount]].filter(r => Number(r[1]) > 0).map(r => (
              <div key={String(r[0])} className="flex justify-between"><span className="text-slate-600">{r[0]}</span><span className="font-semibold">{brl(Number(r[1]))}</span></div>
            ))}
            {[['Vales / adiantamentos', pay.advancesAmount], ['Descontos', pay.deductionsAmount]].filter(r => Number(r[1]) > 0).map(r => (
              <div key={String(r[0])} className="flex justify-between"><span className="text-slate-600">{r[0]}</span><span className="font-semibold text-red-600">- {brl(Number(r[1]))}</span></div>
            ))}
            <div className="flex justify-between items-center border-t border-slate-100 pt-2 mt-2">
              <span className="font-black">Líquido</span>
              <span className="font-black text-lg">{brl(pay.netSalary)}</span>
            </div>
            <div className="flex items-center gap-2 pt-1">
              <Pill tone={pay.status === 'Pago' ? 'green' : 'amber'}>{pay.status === 'Pago' ? 'Pago' : 'A pagar'}</Pill>
              {pay.paymentDate && <span className="text-xs text-slate-500">em {br(pay.paymentDate)}</span>}
            </div>
          </div>
        ) : (
          <p className="text-sm text-slate-500">A folha deste mês ainda não foi lançada. Estimativa (salário + comissão das vendas pagas, sem vales e descontos): <b className="text-slate-800">{brl(estimated)}</b>.</p>
        )}
      </Card>

      <Card title={`Minhas vendas em ${shortMonth(month)} (${cur.length})`}>
        {cur.length === 0 ? <p className="text-sm text-slate-500">Nenhuma venda sua neste mês.</p> : (
          <div className="divide-y divide-slate-100">
            {[...cur].sort((a, b) => b.date.localeCompare(a.date)).map(s => (
              <div key={s.id} className="py-2.5 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-bold text-slate-800 truncate">#{s.id} · {s.customer}</p>
                  <p className="text-[11px] text-slate-400">{br(s.date)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-bold">{brl(s.total)}</p>
                  <p className="text-[11px] text-emerald-600 font-semibold">comissão {brl(s.commission)}</p>
                </div>
                <Pill tone={s.paid ? 'green' : 'amber'}>{s.paid ? 'Paga' : 'Pendente'}</Pill>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Últimos 6 meses">
        <div className="overflow-x-auto">
          <table className="w-full text-sm min-w-[420px]">
            <thead><tr className="text-[11px] uppercase text-slate-400 text-left"><th className="py-1.5">Mês</th><th>Vendas</th><th>Vendido</th><th>Comissão</th><th className="text-right">Recebido (líquido)</th></tr></thead>
            <tbody className="divide-y divide-slate-100">
              {history.map(h => (
                <tr key={h.ym}><td className="py-2 font-semibold capitalize">{shortMonth(h.ym)}</td><td>{h.count}</td><td>{brl(h.total)}</td><td className="text-emerald-600 font-semibold">{brl(h.commission)}</td>
                  <td className="text-right">{h.net === null ? <span className="text-slate-300">—</span> : <>{brl(h.net)} <span className="text-[10px] text-slate-400">{h.status === 'Pago' ? 'pago' : 'a pagar'}</span></>}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={`Ponto de ${shortMonth(month)}`}>
          <div className="flex gap-4 text-sm mb-2"><span className="flex items-center gap-1.5"><Clock size={14} className="text-slate-400" /> <b>{hm(worked)}</b> trabalhadas</span><span><b>{faltas}</b> falta(s)</span></div>
          {myTimes.length === 0 ? <p className="text-sm text-slate-500">Sem registros de ponto neste mês.</p> : (
            <div className="divide-y divide-slate-100 max-h-64 overflow-y-auto">
              {myTimes.map((t: any) => (
                <div key={t.id} className="py-1.5 flex justify-between text-xs"><span className="font-semibold">{br(t.date)}</span>
                  <span className="text-slate-500">{t.type === 'normal' ? [t.entry1 && `${t.entry1}–${t.exit1 || '?'}`, t.entry2 && `${t.entry2}–${t.exit2 || '?'}`].filter(Boolean).join(' · ') : t.type}</span></div>
              ))}
            </div>
          )}
        </Card>

        <Card title="Férias">
          {myVac.length === 0 ? <p className="text-sm text-slate-500">Nenhuma férias registrada.</p> : (
            <div className="divide-y divide-slate-100">
              {myVac.map((v: any) => (
                <div key={v.id} className="py-2 flex items-center gap-2 text-sm"><Palmtree size={14} className="text-emerald-500" />
                  <span className="flex-1">{br(v.startDate)} a {br(v.endDate)} <span className="text-slate-400">({v.daysCount} dias)</span></span><Pill tone="slate">{v.status}</Pill></div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <Card title="Meus dados">
        <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm">
          {[['Cargo', me.roleTitle], ['Setor', me.department], ['Contrato', me.contractType], ['Admissão', br(me.admissionDate)], ['Jornada', me.workSchedule], ['Comissão', pct ? pct + '%' : '—'], ['Meta mensal', goal ? brl(goal) : '—'], ['Situação', me.status]].map(([k, v]) => (
            <div key={String(k)}><p className="text-[11px] text-slate-400 uppercase font-semibold">{k}</p><p className="font-semibold text-slate-800">{v || '—'}</p></div>
          ))}
        </div>
        <p className="text-[11px] text-slate-400 mt-3">Algum dado errado? Fale com o administrador, que corrige no RH.</p>
      </Card>
    </div>
  );
}
