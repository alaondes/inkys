import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, setDoc, updateDoc } from '../../lib/db';
import { DollarSign, ShoppingCart, Plus, LayoutGrid, ArrowLeftRight, ArrowDownCircle, ArrowUpCircle, Repeat, TrendingUp, TrendingDown, Percent, Trash2, CheckCircle2, AlertTriangle, CalendarClock, Search } from 'lucide-react';
import toast from 'react-hot-toast';
import { Download } from 'lucide-react';
import { db } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { PageHeader, StatCard, StatGrid, SectionCard, EmptyState } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';
import { useNavigate } from 'react-router-dom';

type Tab = 'visao' | 'transacoes' | 'receber' | 'pagar' | 'fixos';
const REVENUE_ACCOUNT = '3.1 Vendas de Impressões & Comunicação Visual';
const EXPENSE_CATS: Record<string, string> = {
  'Insumos': '4.1 Custo dos Insumos e Materiais Vendidos (CPV)',
  'Manutenção': '4.4 Manutenção de Impressoras e Maquinário',
  'Energia/Água': '4.3 Despesas Operacionais e Aluguel',
  'Aluguel': '4.3 Despesas Operacionais e Aluguel',
  'Funcionários': '4.2 Despesas com Pessoal e Comissões (RH)',
  'Impostos': '4.5 Impostos e Taxas sobre Vendas (DAS)',
  'Outros': 'Outras Despesas',
};
const todayStr = () => new Date().toISOString().slice(0, 10);
const monthOf = (d: string) => (d || '').slice(0, 7);
const br = (d: string) => (d ? d.split('-').reverse().join('/') : '');
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

export function Cash() {
  const { items: entries } = useCollection<any>('accounting_entries');
  const { items: pending } = useCollection<any>('finance_pending');
  const { items: fixed } = useCollection<any>('fixed_costs');
  const { items: payrolls } = useCollection<any>('hr_payrolls');
  const { items: ordersAll } = useCollection<any>('orders');
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>('visao');
  const [month, setMonth] = useState(todayStr().slice(0, 7));
  const [q, setQ] = useState('');
  const [kind, setKind] = useState<'todos' | 'receita' | 'despesa'>('todos');
  const [form, setForm] = useState<any>(null);   // novo registro / venda
  const [fx, setFx] = useState<any>(null);       // custo fixo

  const inMonth = entries.filter(e => monthOf(e.date) === month);
  const sum = (arr: any[], t: string) => arr.filter(e => e.type === t).reduce((s, e) => s + (Number(e.amount) || 0), 0);
  const revenue = sum(inMonth, 'receita');
  const expense = sum(inMonth, 'despesa');
  const profit = revenue - expense;
  const margin = revenue ? (profit / revenue) * 100 : 0;
  const cpv = inMonth.filter(e => e.type === 'despesa' && String(e.category).startsWith('4.1')).reduce((s, e) => s + (Number(e.amount) || 0), 0);

  const prevMonth = (() => { const [y, m] = month.split('-').map(Number); const d = new Date(y, m - 2, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; })();
  const prev = entries.filter(e => monthOf(e.date) === prevMonth);
  const cmp = (cur: number, before: number) => (before ? `${cur >= before ? '+' : ''}${(((cur - before) / Math.abs(before)) * 100).toFixed(0)}% vs mês anterior` : undefined);

  const open = (t: 'receita' | 'despesa') => pending.filter(p => p.type === t && !p.paid);
  // Pedidos aguardando pagamento também são dinheiro a receber (o recebimento é confirmado em Pedidos, que já lança na contabilidade).
  const orderRecv = ordersAll.filter(o => o.status === 'Pendente' && !o.closedAt && Number(o.total) > 0).map(o => {
    const d = o.date?.toDate ? o.date.toDate() : null;
    return { id: 'ord_' + o.id, source: 'order', type: 'receita', amount: Number(o.total), dueDate: '', orderDate: d ? d.toISOString().slice(0, 10) : '', description: `Pedido ${o.id.length > 12 ? '#' + o.id.slice(0, 6) : o.id} · ${o.customer || 'Cliente'}` };
  });
  // Folhas do RH ainda não pagas também são contas a pagar (o pagamento lança a despesa na contabilidade).
  const payrollPay = payrolls.filter(x => x.status === 'Pendente' && Number(x.netSalary) > 0).map(x => ({ id: 'hr_' + x.id, source: 'payroll', payrollId: x.id, type: 'despesa', amount: Number(x.netSalary), dueDate: '', description: 'Folha ' + x.referenceMonth + ' · ' + x.employeeName, category: 'Funcionários' }));
  const receivables = [...open('receita'), ...orderRecv], payables = [...open('despesa'), ...payrollPay];
  const overdue = (arr: any[]) => arr.filter(p => p.dueDate && p.dueDate < todayStr());
  const in7 = (arr: any[]) => { const lim = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10); return arr.filter(p => p.dueDate >= todayStr() && p.dueDate <= lim); };
  const total = (arr: any[]) => arr.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const balance = revenue - expense;
  const [yy, mm] = month.split('-').map(Number);

  const writeEntry = async (data: { type: 'receita' | 'despesa'; amount: number; date: string; description: string; category?: string }) => {
    const id = `ent_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const account = data.type === 'receita' ? REVENUE_ACCOUNT : (EXPENSE_CATS[data.category || 'Outros'] || EXPENSE_CATS.Outros);
    await setDoc(doc(db, 'accounting_entries', id), {
      id, date: data.date, description: data.description.trim(), type: data.type, category: account, amount: data.amount,
      debitAccount: data.type === 'receita' ? '1.1.02 Bancos Conta Movimento (PIX)' : account,
      creditAccount: data.type === 'receita' ? REVENUE_ACCOUNT : '1.1.02 Bancos Conta Movimento (PIX)',
      paymentMethod: 'Manual', documentRef: 'MANUAL', notes: 'Lançado em Caixa', isAutoSynced: false,
    });
  };

  const saveRecord = async () => {
    const amount = Number(String(form.amount).replace(',', '.'));
    if (!(amount > 0) || !form.description.trim() || !form.date) return toast.error('Preencha valor, data e descrição.');
    if (form.mode === 'registro' && form.type === 'despesa' && !form.category) return toast.error('Escolha uma categoria.');
    try {
      if (form.notYet) {
        await addDoc(collection(db, 'finance_pending'), { type: form.type, amount, dueDate: form.date, description: form.description.trim(), category: form.category || '', paid: false, createdAt: new Date().toISOString() });
        toast.success(form.type === 'receita' ? 'Adicionado em A Receber.' : 'Adicionado em A Pagar.');
      } else {
        await writeEntry({ type: form.type, amount, date: form.date, description: form.description, category: form.category });
        toast.success('Registro criado!');
      }
      setForm(null);
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };

  const settle = async (p: any) => {
    try {
      await writeEntry({ type: p.type, amount: Number(p.amount), date: todayStr(), description: p.description, category: p.category });
      await deleteDoc(doc(db, 'finance_pending', p.id));
      toast.success(p.type === 'receita' ? 'Recebimento confirmado!' : 'Pagamento confirmado!');
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };
  const payPayroll = async (p: any) => {
    const x = payrolls.find(r => r.id === p.payrollId);
    if (!x) return;
    const date = todayStr();
    try {
      await updateDoc(doc(db, 'hr_payrolls', x.id), { status: 'Pago', paymentDate: date });
      const entryId = 'ent_hr_' + x.id;
      await setDoc(doc(db, 'accounting_entries', entryId), {
        id: entryId, date, description: 'Folha ' + x.referenceMonth + ' - ' + x.employeeName, type: 'despesa',
        category: EXPENSE_CATS['Funcionários'], amount: Number(Number(x.netSalary).toFixed(2)), debitAccount: '4.2 Despesas Pessoal',
        creditAccount: '1.1.02 Bancos Conta Movimento', paymentMethod: x.paymentMethod || 'PIX', documentRef: 'RH-' + x.referenceMonth,
        notes: 'Lançamento automático gerado pela folha de pagamento (RH).', isAutoSynced: true,
      });
      toast.success('Pagamento da folha confirmado!');
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };
  const removePending = async (p: any) => { if (await confirmDialog('Excluir esta conta?')) await deleteDoc(doc(db, 'finance_pending', p.id)); };

  const saveFixed = async () => {
    const amount = Number(String(fx.amount).replace(',', '.'));
    if (!fx.name.trim() || !(amount > 0)) return toast.error('Informe o nome e o valor.');
    const { id, ...d } = fx;
    try {
      if (id) await updateDoc(doc(db, 'fixed_costs', id), { ...d, amount, day: Number(d.day) || 1 });
      else await addDoc(collection(db, 'fixed_costs'), { ...d, amount, day: Number(d.day) || 1 });
      setFx(null); toast.success('Custo fixo salvo!');
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };
  const generateMonth = async () => {
    const thisMonth = todayStr().slice(0, 7);
    let n = 0;
    for (const c of fixed) {
      const due = `${thisMonth}-${String(Math.min(28, Number(c.day) || 1)).padStart(2, '0')}`;
      const exists = pending.some(p => p.fixedId === c.id && p.dueDate.slice(0, 7) === thisMonth);
      if (exists) continue;
      await addDoc(collection(db, 'finance_pending'), { type: 'despesa', amount: Number(c.amount), dueDate: due, description: c.name, category: 'Outros', fixedId: c.id, paid: false, createdAt: new Date().toISOString() });
      n++;
    }
    toast.success(n ? `${n} conta(s) criada(s) em A Pagar.` : 'Este mês já foi gerado.');
  };

  const txs = useMemo(() => {
    const t = q.trim().toLowerCase();
    return inMonth.filter(e => kind === 'todos' || e.type === kind).filter(e => !t || `${e.description} ${e.category}`.toLowerCase().includes(t))
      .sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  }, [inMonth, q, kind]);

  const exportCsv = () => {
    const q = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Data', 'Tipo', 'Descrição', 'Categoria', 'Valor'], ...txs.map(e => [br(e.date), e.type === 'receita' ? 'Receita' : 'Despesa', e.description, e.category, Number(e.amount || 0).toFixed(2).replace('.', ',')])];
    const blob = new Blob(['\ufeff' + rows.map(r => r.map(q).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'caixa-' + month + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  // Últimos 6 meses (até o período escolhido) e despesas do mês por categoria
  const chartData = Array.from({ length: 6 }, (_, k) => {
    const d = new Date(yy, mm - 1 - (5 - k), 1);
    const ym = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    const list = entries.filter(e => monthOf(e.date) === ym);
    return { ym, label: MONTHS[d.getMonth()].slice(0, 3), rec: sum(list, 'receita'), des: sum(list, 'despesa') };
  });
  const chartMax = Math.max(1, ...chartData.map(c => Math.max(c.rec, c.des)));
  const byCat = Object.entries(inMonth.filter(e => e.type === 'despesa').reduce((acc: Record<string, number>, e) => { const k = String(e.category || 'Outras despesas'); acc[k] = (acc[k] || 0) + (Number(e.amount) || 0); return acc; }, {} as Record<string, number>) as Record<string, number>).sort((a, b) => b[1] - a[1]) as [string, number][];

  const TabBtn = ({ id, label, icon: I }: { id: Tab; label: string; icon: any }) => (
    <button onClick={() => setTab(id)} className={`flex items-center gap-1.5 px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap ${tab === id ? 'bg-slate-900 text-white' : 'text-slate-600 bg-white border border-slate-200'}`}><I size={16} /> {label}</button>
  );

  const PendingList = ({ arr, t }: { arr: any[]; t: 'receita' | 'despesa' }) => (
    <SectionCard icon={CalendarClock} title={t === 'receita' ? 'Contas a Receber' : 'Contas a Pagar'}>
      <div className="px-5 pb-5 space-y-2">
        {arr.length === 0 && <p className="text-center text-sm text-slate-500 py-6">{t === 'receita' ? 'Nenhuma conta pendente no momento.' : 'Nenhuma conta pendente. Ao lançar uma despesa, marque como pendente e informe o vencimento para ela aparecer aqui.'}</p>}
        {arr.sort((a, b) => (a.dueDate || '').localeCompare(b.dueDate || '')).map(p => (
          <div key={p.id} className="flex items-center gap-3 border border-slate-200 rounded-2xl p-3">
            <div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{p.description}</p>{p.source === 'order' ? <p className="text-xs text-slate-500">Pedido aguardando pagamento{p.orderDate ? ` · feito em ${br(p.orderDate)}` : ''}</p> : <p className={`text-xs ${p.dueDate < todayStr() ? 'text-red-600 font-bold' : 'text-slate-500'}`}>Vence {br(p.dueDate)}</p>}</div>
            <b className={t === 'receita' ? 'text-emerald-600' : 'text-slate-900'}>{formatPrice(Number(p.amount))}</b>
            {p.source === 'order' ? (
              <button onClick={() => navigate('/admin/orders', { state: { openOrderId: String(p.id).replace('ord_', '') } })} className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">Receber</button>
            ) : p.source === 'payroll' ? (
              <button onClick={() => payPayroll(p)} className="px-3 py-2 rounded-xl bg-emerald-50 text-emerald-700 text-xs font-bold">Pagar</button>
            ) : (<>
              <button onClick={() => settle(p)} className="p-2 rounded-xl bg-emerald-50 text-emerald-600" aria-label="Confirmar"><CheckCircle2 size={18} /></button>
              <button onClick={() => removePending(p)} className="p-2 rounded-xl bg-red-50 text-red-500" aria-label="Excluir"><Trash2 size={16} /></button>
            </>)}
          </div>
        ))}
      </div>
    </SectionCard>
  );

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={DollarSign} title="Caixa" subtitle="Entradas, saídas, contas a receber e a pagar."
        actions={<button className={btnPrimary} onClick={() => setForm({ mode: 'registro', type: 'receita', amount: '', date: todayStr(), description: '', category: '', notYet: false })}><Plus size={18} /> Novo registro</button>} />

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <TabBtn id="visao" label="Visão" icon={LayoutGrid} /><TabBtn id="transacoes" label="Transações" icon={ArrowLeftRight} />
        <TabBtn id="receber" label="A Receber" icon={ArrowDownCircle} /><TabBtn id="pagar" label="A Pagar" icon={ArrowUpCircle} /><TabBtn id="fixos" label="Custos Fixos" icon={Repeat} />
      </div>

      {(tab === 'visao' || tab === 'transacoes') && (
        <div className="flex items-center gap-2"><span className="text-sm text-slate-500 font-semibold">Período:</span><input type="month" className={inputCls + ' !w-auto'} value={month} onChange={e => setMonth(e.target.value || month)} /></div>
      )}

      {tab === 'visao' && (
        <div className="space-y-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Resultado — {MONTHS[mm - 1]} de {yy}</p>
          <StatGrid>
            <StatCard icon={DollarSign} tone="blue" label="Faturamento" value={formatPrice(revenue)} hint={cmp(revenue, sum(prev, 'receita'))} />
            <StatCard icon={TrendingUp} tone="green" label="Resultado do mês" value={formatPrice(profit)} hint={cmp(profit, sum(prev, 'receita') - sum(prev, 'despesa'))} />
            <StatCard icon={Percent} tone="violet" label="Margem" value={`${margin.toFixed(1)}%`} hint={`custo de produção ${formatPrice(cpv)}`} />
            <StatCard icon={TrendingDown} tone="red" label="Despesas" value={formatPrice(expense)} />
          </StatGrid>
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Contas</p>
          <StatGrid>
            <StatCard icon={ArrowDownCircle} tone="green" label="A receber" value={formatPrice(total(receivables))} hint={`${receivables.length} conta(s)`} />
            <StatCard icon={ArrowUpCircle} tone="amber" label="A pagar" value={formatPrice(total(payables))} hint={`${payables.length} conta(s) pendente(s)`} />
            <StatCard icon={TrendingUp} tone="blue" label="Previsão de caixa" value={formatPrice(balance + total(receivables) - total(payables))} hint="saldo do mês + a receber – a pagar" />
          </StatGrid>
          {(overdue(receivables).length + overdue(payables).length + in7(payables).length) > 0 && (<>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500">Precisa de atenção</p>
            <StatGrid>
              {overdue(receivables).length > 0 && <StatCard icon={AlertTriangle} tone="red" label="Vencidos a receber" value={formatPrice(total(overdue(receivables)))} hint={`${overdue(receivables).length} conta(s) vencida(s)`} />}
              {overdue(payables).length > 0 && <StatCard icon={AlertTriangle} tone="red" label="Vencidos a pagar" value={formatPrice(total(overdue(payables)))} hint={`${overdue(payables).length} conta(s) vencida(s)`} />}
              {in7(payables).length > 0 && <StatCard icon={CalendarClock} tone="amber" label="Vence esta semana" value={formatPrice(total(in7(payables)))} hint={`${in7(payables).length} conta(s) nos próximos 7 dias`} />}
            </StatGrid>
          </>)}
          <div className="grid lg:grid-cols-2 gap-4">
            <SectionCard icon={TrendingUp} title="Receitas x despesas (6 meses)">
              <div className="px-5 pb-5">
                <div className="flex items-end gap-3 h-40">
                  {chartData.map(c => (
                    <div key={c.ym} className="flex-1 flex flex-col items-center gap-1 h-full justify-end" title={c.label + ': receitas ' + formatPrice(c.rec) + ' · despesas ' + formatPrice(c.des)}>
                      <div className="flex items-end gap-1 w-full justify-center flex-1">
                        <div className="w-1/2 max-w-[18px] rounded-t bg-emerald-500" style={{ height: (c.rec / chartMax * 100) + '%', minHeight: c.rec > 0 ? 3 : 0 }} />
                        <div className="w-1/2 max-w-[18px] rounded-t bg-rose-400" style={{ height: (c.des / chartMax * 100) + '%', minHeight: c.des > 0 ? 3 : 0 }} />
                      </div>
                      <span className="text-[10px] font-bold text-slate-500 uppercase">{c.label}</span>
                    </div>
                  ))}
                </div>
                <div className="flex gap-4 mt-3 text-[11px] font-bold text-slate-500"><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded bg-emerald-500" /> Receitas</span><span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded bg-rose-400" /> Despesas</span></div>
              </div>
            </SectionCard>
            <SectionCard icon={TrendingDown} title="Despesas por categoria">
              <div className="px-5 pb-5 space-y-3">
                {byCat.length === 0 && <p className="text-center text-sm text-slate-500 py-6">Sem despesas neste período.</p>}
                {byCat.map(([cat, v]) => (
                  <div key={cat}>
                    <div className="flex justify-between text-xs font-bold text-slate-700"><span className="truncate pr-2">{cat}</span><span>{formatPrice(v)}</span></div>
                    <div className="h-2 bg-slate-100 rounded-full mt-1 overflow-hidden"><div className="h-full bg-rose-400 rounded-full" style={{ width: (expense ? v / expense * 100 : 0) + '%' }} /></div>
                  </div>
                ))}
              </div>
            </SectionCard>
          </div>
          {inMonth.length === 0 && <EmptyState icon={DollarSign} title="Nenhum movimento neste período" text="Registre uma venda ou mude o período acima." />}
        </div>
      )}

      {tab === 'transacoes' && (
        <div className="space-y-4">
          <StatGrid>
            <StatCard icon={TrendingUp} tone="green" label="Receitas" value={formatPrice(revenue)} />
            <StatCard icon={TrendingDown} tone="red" label="Despesas" value={formatPrice(expense)} />
            <StatCard icon={DollarSign} tone="slate" label="Saldo" value={formatPrice(balance)} />
            <StatCard icon={LayoutGrid} tone="violet" label="Registros" value={inMonth.length} />
          </StatGrid>
          <div className="grid sm:grid-cols-2 gap-2">
            <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input className={inputCls + ' pl-9'} placeholder="Buscar..." value={q} onChange={e => setQ(e.target.value)} /></div>
            <select className={inputCls} value={kind} onChange={e => setKind(e.target.value as any)}><option value="todos">Todos</option><option value="receita">Receitas</option><option value="despesa">Despesas</option></select>
          </div>
          <div className="flex justify-end"><button className={btnGhost + ' bg-white flex items-center gap-2'} onClick={exportCsv}><Download size={16} /> Exportar {MONTHS[mm - 1]} (CSV)</button></div>
          <SectionCard icon={DollarSign} title="Movimentações">
            <div className="px-5 pb-5 divide-y divide-slate-100">
              {txs.length === 0 && <p className="text-center text-sm text-slate-500 py-6">Nenhum registro encontrado.</p>}
              {txs.map(e => (
                <div key={e.id} className="flex items-center gap-3 py-2.5"><div className="flex-1 min-w-0"><p className="text-sm font-bold truncate">{e.description}</p><p className="text-xs text-slate-400">{br(e.date)}</p></div>
                  <b className={e.type === 'receita' ? 'text-emerald-600' : 'text-red-600'}>{e.type === 'receita' ? '+' : '–'}{formatPrice(Number(e.amount))}</b>
                  {e.isAutoSynced === false && <button onClick={async () => { if (await confirmDialog('Excluir este lançamento?')) await deleteDoc(doc(db, 'accounting_entries', e.id)); }} className="p-2 rounded-xl bg-red-50 text-red-500" aria-label="Excluir"><Trash2 size={16} /></button>}</div>
              ))}
            </div>
          </SectionCard>
        </div>
      )}

      {tab === 'receber' && (
        <div className="space-y-4">
          <StatGrid>
            <StatCard icon={ArrowDownCircle} tone="amber" label="Total a receber" value={formatPrice(total(receivables))} hint={`${receivables.length} contas`} />
            <StatCard icon={AlertTriangle} tone="red" label="Vencidas" value={formatPrice(total(overdue(receivables)))} hint={`${overdue(receivables).length} contas`} />
            <StatCard icon={CalendarClock} tone="green" label="A vencer" value={formatPrice(total(receivables) - total(overdue(receivables)))} hint={`${receivables.length - overdue(receivables).length} contas`} />
          </StatGrid>
          <PendingList arr={receivables} t="receita" />
        </div>
      )}

      {tab === 'pagar' && (
        <div className="space-y-4">
          <StatGrid>
            <StatCard icon={ArrowUpCircle} tone="slate" label="Total a pagar" value={formatPrice(total(payables))} hint={`${payables.length} conta(s) pendente(s)`} />
            <StatCard icon={AlertTriangle} tone="red" label="Vencidas" value={formatPrice(total(overdue(payables)))} hint={`${overdue(payables).length} conta(s)`} />
          </StatGrid>
          <PendingList arr={payables} t="despesa" />
        </div>
      )}

      {tab === 'fixos' && (
        <SectionCard icon={Repeat} title="Custos Fixos (recorrentes)" action={<button className={btnPrimary} onClick={() => setFx({ name: '', amount: '', day: 5 })}><Plus size={16} /> Novo</button>}>
          <div className="px-5 pb-5 space-y-3">
            <p className="text-sm text-slate-500">Aluguel, internet, sistemas... Total por mês: <b>{formatPrice(fixed.reduce((s, c) => s + (Number(c.amount) || 0), 0))}</b>. Eles entram na Calculadora de Valor da Hora.</p>
            {fixed.length === 0 && <p className="text-center text-sm text-slate-500 py-4">Nenhum custo fixo cadastrado.</p>}
            {fixed.map(c => (
              <div key={c.id} className="flex items-center gap-3 border border-slate-200 rounded-2xl p-3">
                <button className="flex-1 min-w-0 text-left" onClick={() => setFx({ ...c })}><p className="text-sm font-bold truncate">{c.name}</p><p className="text-xs text-slate-500">Todo dia {c.day}</p></button>
                <b>{formatPrice(Number(c.amount))}</b>
                <button onClick={async () => { if (await confirmDialog('Excluir este custo fixo?')) deleteDoc(doc(db, 'fixed_costs', c.id)); }} className="p-2 rounded-xl bg-red-50 text-red-500" aria-label="Excluir"><Trash2 size={16} /></button>
              </div>
            ))}
            {fixed.length > 0 && <button className={btnGhost + ' w-full'} onClick={generateMonth}>Gerar contas deste mês em A Pagar</button>}
          </div>
        </SectionCard>
      )}

      {form && (
        <Modal title={form.mode === 'venda' ? 'Registrar Venda Manual' : 'Novo Registro Financeiro'} onClose={() => setForm(null)}
          footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={saveRecord}>{form.mode === 'venda' ? 'Registrar Venda' : 'Criar Registro'}</button></>}>
          {form.mode === 'venda'
            ? <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3 text-sm text-emerald-700"><b>✓ Registrando uma Venda</b><br />Será categorizada como receita de vendas de produtos.</div>
            : <Field label="Tipo de Movimentação"><div className="flex gap-4 text-sm font-bold">
                <label className="flex items-center gap-2 text-emerald-600"><input type="radio" checked={form.type === 'receita'} onChange={() => setForm({ ...form, type: 'receita' })} /> Receita (venda)</label>
                <label className="flex items-center gap-2 text-red-600"><input type="radio" checked={form.type === 'despesa'} onChange={() => setForm({ ...form, type: 'despesa' })} /> Despesa</label></div></Field>}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor *"><input className={inputCls} inputMode="decimal" placeholder="0,00" value={form.amount} onChange={e => setForm({ ...form, amount: e.target.value })} autoFocus /></Field>
            <Field label={form.notYet ? 'Vencimento *' : 'Data *'}><input type="date" className={inputCls} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
          </div>
          {form.mode === 'registro' && (
            <label className="flex gap-3 items-start rounded-2xl border border-slate-200 p-3 text-sm"><input type="checkbox" className="mt-1" checked={form.notYet} onChange={e => setForm({ ...form, notYet: e.target.checked })} />
              <span><b>{form.type === 'receita' ? 'Ainda não recebi este valor' : 'Ainda não paguei este valor'}</b><br /><span className="text-slate-500">{form.type === 'receita' ? 'Entra em Contas a Receber até você confirmar o recebimento.' : 'Entra em Contas a Pagar até você confirmar o pagamento.'}</span></span></label>)}
          {form.mode === 'registro' && form.type === 'despesa' && (
            <Field label="Categoria *"><select className={inputCls} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}><option value="">Selecione uma categoria</option>{Object.keys(EXPENSE_CATS).map(c => <option key={c}>{c}</option>)}</select></Field>)}
          <Field label="Descrição *"><textarea className={inputCls} rows={2} placeholder="Descreva a movimentação financeira..." value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
        </Modal>
      )}
      {fx && (
        <Modal title={fx.id ? 'Editar custo fixo' : 'Novo custo fixo'} onClose={() => setFx(null)} footer={<><button className={btnGhost} onClick={() => setFx(null)}>Cancelar</button><button className={btnPrimary} onClick={saveFixed}>Salvar</button></>}>
          <Field label="Nome *"><input className={inputCls} placeholder="Ex: Aluguel" value={fx.name} onChange={e => setFx({ ...fx, name: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Valor mensal (R$) *"><input className={inputCls} inputMode="decimal" value={fx.amount} onChange={e => setFx({ ...fx, amount: e.target.value })} /></Field>
            <Field label="Dia do vencimento"><input type="number" min={1} max={28} className={inputCls} value={fx.day} onChange={e => setFx({ ...fx, day: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
