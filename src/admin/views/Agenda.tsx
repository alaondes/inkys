import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { addDoc, collection, deleteDoc, doc, updateDoc } from '../../lib/db';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Truck, Wallet, Receipt, Cake, CheckSquare, Trash2, Edit2, ExternalLink, MessageCircle, AlertTriangle } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/banco';
import { confirmDialog } from '../../lib/confirmDialog';
import { formatPrice } from '../../data/products';
import { PageHeader } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

type Kind = 'entrega' | 'receber' | 'pagar' | 'aniversario' | 'tarefa';
const KINDS: Record<Kind, { label: string; icon: any; chip: string; dot: string }> = {
  entrega: { label: 'Entregas', icon: Truck, chip: 'border-blue-400 text-blue-600', dot: 'bg-blue-500' },
  receber: { label: 'A receber', icon: Wallet, chip: 'border-emerald-400 text-emerald-600', dot: 'bg-emerald-500' },
  pagar: { label: 'A pagar', icon: Receipt, chip: 'border-orange-400 text-orange-600', dot: 'bg-orange-500' },
  aniversario: { label: 'Aniversários', icon: Cake, chip: 'border-pink-400 text-pink-600', dot: 'bg-pink-500' },
  tarefa: { label: 'Tarefas', icon: CheckSquare, chip: 'border-violet-400 text-violet-600', dot: 'bg-violet-500' },
};
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];
const WEEK = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dateOf = (v: any): string => (typeof v === 'string' ? v.slice(0, 10) : '');
const fmt = (d: string) => d.split('-').reverse().join('/');
const dayDiff = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / 86400000);
const addDays = (d: string, n: number) => new Date(new Date(d + 'T12:00:00').getTime() + n * 86400000).toLocaleDateString('en-CA');
const waNum = (phone?: string) => { const d = (phone || '').replace(/\D/g, ''); return d ? (d.startsWith('55') || d.length > 11 ? d : '55' + d) : ''; };

type Ev = { kind: Kind; title: string; sub?: string; date: string; time?: string; id?: string; done?: boolean; task?: any; go?: () => void; goLabel?: string };

export function Agenda({ permissions }: { permissions: Record<string, boolean> | null }) {
  const navigate = useNavigate();
  const today = new Date();
  const todayKey = iso(today.getFullYear(), today.getMonth(), today.getDate());
  const [view, setView] = useState<'lista' | 'mes'>('lista');
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [active, setActive] = useState<Record<Kind, boolean>>({ entrega: true, receber: true, pagar: true, aniversario: true, tarefa: true });
  const [selected, setSelected] = useState<string | null>(todayKey);
  const [form, setForm] = useState<any>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const { items: tasks } = useCollection<any>('agenda_tasks');
  const { items: orders } = useCollection<any>('orders', !!permissions?.orders);
  const { items: staff } = useCollection<any>('hr_employees', !!permissions?.hr);
  const { items: pending } = useCollection<any>('finance_pending', !!permissions?.financial);
  const { items: customers } = useCollection<any>('customers', !!permissions?.customers);

  // Todos os eventos (lista simples). Cada um sabe para onde levar quando clicado em "Abrir".
  const all = useMemo(() => {
    const out: Ev[] = [];
    tasks.forEach(t => { const d = dateOf(t.date); if (d) out.push({ kind: 'tarefa', title: t.title, sub: t.description || '', date: d, time: t.time || '', id: t.id, done: !!t.done, task: t }); });
    orders.forEach(o => {
      const d = dateOf(o.deliveryDate || o.dueDate);
      const isQuote = o.isQuote || ['Orçamento', 'Recusado', 'Expirado', 'Cancelado', 'Enviado'].includes(o.status);
      if (!d || isQuote || o.closedAt || o.productionStage === 'Entregue') return;
      out.push({ kind: 'entrega', title: `Pedido #${String(o.id).slice(0, 8)}${o.customer ? ' · ' + o.customer : ''}`, sub: o.total ? formatPrice(Number(o.total)) : '', date: d, go: () => navigate('/admin/orders', { state: { openOrderId: o.id } }), goLabel: 'Abrir pedido' });
    });
    pending.forEach(p => {
      const d = dateOf(p.dueDate);
      if (!d) return;
      out.push({ kind: p.type === 'receita' ? 'receber' : 'pagar', title: p.description || 'Conta', sub: p.amount ? formatPrice(Number(p.amount)) : '', date: d, go: () => navigate('/admin/cash'), goLabel: 'Abrir Caixa' });
    });
    const years = Array.from(new Set([cursor.y, today.getFullYear(), today.getFullYear() + 1]));
    staff.forEach(s => {
      if (!s.birthDate || s.status === 'Inativo') return;
      const [, mm, dd] = String(s.birthDate).split('-');
      years.forEach(y => out.push({ kind: 'aniversario', title: `Aniversário de ${s.name}`, sub: 'Equipe', date: `${y}-${mm}-${dd}` }));
    });
    customers.forEach(c => {
      if (!c.birthDate || c.deleted) return;
      const [, mm, dd] = String(c.birthDate).split('-');
      const num = waNum(c.phone);
      years.forEach(y => out.push({
        kind: 'aniversario', title: `Aniversário de ${c.name}`, sub: 'Cliente', date: `${y}-${mm}-${dd}`,
        go: num ? () => window.open(`https://wa.me/${num}?text=${encodeURIComponent(`Parabéns, ${String(c.name).split(' ')[0]}! 🎉 A Inkys deseja um dia lindo. Temos um mimo para você, é só falar com a gente!`)}`, '_blank') : undefined,
        goLabel: 'Dar parabéns',
      }));
    });
    return out;
  }, [tasks, orders, staff, pending, customers, cursor.y]);

  const byDay = useMemo(() => {
    const map: Record<string, Ev[]> = {};
    all.forEach(e => (map[e.date] ||= []).push(e));
    Object.values(map).forEach(list => list.sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')));
    return map;
  }, [all]);

  const visible = (e: Ev) => active[e.kind];
  const overdue = all.filter(e => visible(e) && e.kind !== 'aniversario' && !e.done && e.date < todayKey).sort((a, b) => a.date.localeCompare(b.date));
  const todayEv = (byDay[todayKey] || []).filter(visible);
  const limit = addDays(todayKey, 7);
  const next = all.filter(e => visible(e) && e.date > todayKey && e.date <= limit).sort((a, b) => a.date.localeCompare(b.date) || (a.time || '99').localeCompare(b.time || '99'));
  const nextByDate: Record<string, Ev[]> = {};
  next.forEach(e => (nextByDate[e.date] ||= []).push(e));

  const monthPrefix = `${cursor.y}-${String(cursor.m + 1).padStart(2, '0')}`;
  const countKind = (k: Kind) => view === 'mes'
    ? all.filter(e => e.kind === k && e.date.startsWith(monthPrefix)).length
    : all.filter(e => e.kind === k && ((e.date <= limit && e.date >= todayKey) || (k !== 'aniversario' && !e.done && e.date < todayKey))).length;

  const first = new Date(cursor.y, cursor.m, 1);
  const daysInMonth = new Date(cursor.y, cursor.m + 1, 0).getDate();
  const cells: { d: number; inMonth: boolean; key: string }[] = [];
  for (let i = 0; i < first.getDay(); i++) {
    const d = new Date(cursor.y, cursor.m, -(first.getDay() - 1 - i));
    cells.push({ d: d.getDate(), inMonth: false, key: iso(d.getFullYear(), d.getMonth(), d.getDate()) });
  }
  for (let d = 1; d <= daysInMonth; d++) cells.push({ d, inMonth: true, key: iso(cursor.y, cursor.m, d) });
  while (cells.length % 7) { const d = new Date(cursor.y, cursor.m + 1, cells.length - first.getDay() - daysInMonth + 1); cells.push({ d: d.getDate(), inMonth: false, key: iso(d.getFullYear(), d.getMonth(), d.getDate()) }); }

  const go = (delta: number) => setCursor(c => { const d = new Date(c.y, c.m + delta, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const dayEvents = (selected ? byDay[selected] || [] : []).filter(visible);

  const pickDay = (key: string) => {
    setSelected(key);
    if (window.innerWidth < 1024) setTimeout(() => panelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }), 50);
  };

  const saveTask = async () => {
    if (!form.title.trim() || !form.date) return toast.error('Informe o título e a data.');
    const data = { title: form.title.trim(), date: form.date, time: form.time || '', description: (form.description || '').trim() };
    try {
      if (form.id) await updateDoc(doc(db, 'agenda_tasks', form.id), data);
      else await addDoc(collection(db, 'agenda_tasks'), { ...data, done: false, createdAt: new Date().toISOString() });
      toast.success(form.id ? 'Tarefa atualizada!' : 'Tarefa criada!'); setForm(null);
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };
  const removeTask = async (e: Ev) => {
    if (!(await confirmDialog(`Excluir a tarefa "${e.title}"?`))) return;
    try { await deleteDoc(doc(db, 'agenda_tasks', e.id!)); toast.success('Tarefa excluída.'); } catch (er: any) { toast.error('Erro: ' + er.message); }
  };

  const Row = ({ e, showDate }: { e: Ev; showDate?: boolean }) => {
    const K = KINDS[e.kind]; const Icon = K.icon;
    const late = e.kind !== 'aniversario' && !e.done && e.date < todayKey;
    return (
      <div className="flex items-center gap-3 py-2">
        <span className={`w-9 h-9 rounded-xl flex items-center justify-center text-white shrink-0 ${K.dot}`}><Icon size={16} /></span>
        <div className="flex-1 min-w-0">
          <p className={`text-sm font-semibold truncate ${e.done ? 'line-through text-slate-400' : 'text-slate-900'}`}>{e.time ? <span className="text-slate-500 font-bold mr-1.5">{e.time}</span> : null}{e.title}</p>
          <p className="text-[11px] text-slate-500 truncate">
            {late && <span className="text-red-600 font-bold">Atrasado {dayDiff(todayKey, e.date)} dia(s) · </span>}
            {showDate && !late ? <>{fmt(e.date)} · </> : null}{showDate && late ? <>{fmt(e.date)} · </> : null}{e.sub}
          </p>
        </div>
        {e.go && <button onClick={e.go} className="text-xs font-bold text-slate-600 px-2.5 py-1.5 rounded-lg bg-slate-100 flex items-center gap-1 shrink-0">{e.kind === 'aniversario' ? <MessageCircle size={13} /> : <ExternalLink size={13} />}<span className="hidden sm:inline">{e.goLabel || 'Abrir'}</span></button>}
        {e.kind === 'tarefa' && e.id && (
          <>
            <button onClick={() => updateDoc(doc(db, 'agenda_tasks', e.id!), { done: !e.done })} className="text-xs font-bold text-slate-600 px-2.5 py-1.5 rounded-lg bg-slate-100 shrink-0">{e.done ? 'Reabrir' : 'Concluir'}</button>
            <button onClick={() => setForm({ id: e.id, title: e.task.title, date: e.task.date, time: e.task.time || '', description: e.task.description || '' })} className="p-1.5 text-slate-500 shrink-0" aria-label="Editar"><Edit2 size={15} /></button>
            <button onClick={() => removeTask(e)} className="p-1.5 text-red-500 shrink-0" aria-label="Excluir"><Trash2 size={15} /></button>
          </>
        )}
      </div>
    );
  };

  const Section = ({ title, tone, children, count }: { title: string; tone?: string; children: React.ReactNode; count: number }) => (
    <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
      <p className={`font-black text-sm mb-1 flex items-center gap-2 ${tone || 'text-slate-900'}`}>{title}<span className="text-[11px] font-bold bg-slate-100 text-slate-600 rounded-full px-2 py-0.5">{count}</span></p>
      <div className="divide-y divide-slate-100">{children}</div>
    </div>
  );

  const newTask = (date?: string) => setForm({ title: '', date: date || selected || todayKey, time: '', description: '' });

  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarDays} title="Agenda" subtitle="Entregas, contas, tarefas e aniversários em um só lugar."
        actions={<button className={btnPrimary} onClick={() => newTask(view === 'mes' ? selected || todayKey : todayKey)}><Plus size={18} /> Nova tarefa</button>} />

      <div className="flex items-center gap-2 flex-wrap">
        <div className="flex p-1 bg-slate-200/70 rounded-2xl">
          {(['lista', 'mes'] as const).map(v => (
            <button key={v} onClick={() => setView(v)} className={`px-4 py-1.5 rounded-xl text-sm font-bold ${view === v ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'}`}>{v === 'lista' ? 'Lista' : 'Mês'}</button>
          ))}
        </div>
        {view === 'mes' && (
          <>
            <button onClick={() => go(-1)} className="p-2.5 rounded-xl bg-white border border-slate-200" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
            <button onClick={() => go(1)} className="p-2.5 rounded-xl bg-white border border-slate-200" aria-label="Próximo mês"><ChevronRight size={18} /></button>
            <h3 className="text-lg font-black">{MONTHS[cursor.m]} de {cursor.y}</h3>
            <button onClick={() => { setCursor({ y: today.getFullYear(), m: today.getMonth() }); setSelected(todayKey); }} className={btnGhost + ' bg-white ml-auto'}>Hoje</button>
          </>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {(Object.keys(KINDS) as Kind[]).map(k => {
          const K = KINDS[k]; const Icon = K.icon; const n = countKind(k);
          return (
            <button key={k} onClick={() => setActive({ ...active, [k]: !active[k] })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold bg-white ${K.chip} ${active[k] ? '' : 'opacity-40'}`}>
              <Icon size={15} /> {K.label}{n ? ` (${n})` : ''}
            </button>
          );
        })}
      </div>

      {view === 'lista' ? (
        <div className="space-y-3 mb-24">
          {overdue.length > 0 && (
            <Section title="Atrasados" tone="text-red-600" count={overdue.length}>
              {overdue.map((e, i) => <Row key={'o' + i} e={e} showDate />)}
            </Section>
          )}
          <Section title={`Hoje · ${WEEK[today.getDay()]}, ${fmt(todayKey)}`} count={todayEv.length}>
            {todayEv.length === 0 ? <p className="text-sm text-slate-400 py-2">Nada para hoje. 🎉</p> : todayEv.map((e, i) => <Row key={'t' + i} e={e} />)}
          </Section>
          <Section title="Próximos 7 dias" count={next.length}>
            {next.length === 0 && <p className="text-sm text-slate-400 py-2">Nada marcado para os próximos dias.</p>}
            {Object.keys(nextByDate).map(d => (
              <div key={d} className="py-1">
                <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 pt-2">{WEEK[new Date(d + 'T12:00:00').getDay()]}, {fmt(d)}{dayDiff(d, todayKey) === 1 ? ' · amanhã' : ''}</p>
                {nextByDate[d].map((e, i) => <Row key={i} e={e} />)}
              </div>
            ))}
          </Section>
        </div>
      ) : (
        <>
          <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] overflow-hidden">
            <div className="grid grid-cols-7 bg-slate-50 text-center text-xs font-bold text-slate-500">
              {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => <div key={d} className="py-2">{d}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {cells.map((c, i) => {
                const ev = (byDay[c.key] || []).filter(visible);
                const hasLate = ev.some(e => e.kind !== 'aniversario' && !e.done && e.date < todayKey);
                return (
                  <button key={i} onClick={() => pickDay(c.key)}
                    className={`h-14 sm:h-20 border-t border-l border-slate-100 p-1 flex flex-col items-center sm:items-start gap-1 ${c.inMonth ? '' : 'text-slate-300'} ${selected === c.key ? 'bg-amber-50 ring-2 ring-inset ring-amber-300' : ''}`}>
                    <span className="flex items-center gap-1 w-full sm:justify-between">
                      <span className={`w-7 h-7 flex items-center justify-center rounded-full text-sm ${c.key === todayKey ? 'bg-[var(--color-primary)] text-white font-bold' : ''}`}>{c.d}</span>
                      {ev.length > 0 && <span className={`hidden sm:inline text-[10px] font-black rounded-full px-1.5 ${hasLate ? 'bg-red-100 text-red-700' : 'bg-slate-100 text-slate-600'}`}>{ev.length}</span>}
                    </span>
                    <span className="flex flex-wrap gap-0.5 justify-center">
                      {Array.from(new Set(ev.map(e => e.kind))).map(k => <span key={k} className={`w-1.5 h-1.5 rounded-full ${KINDS[k].dot}`} />)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (
            <div ref={panelRef} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4 mb-24">
              <div className="flex items-center justify-between mb-1">
                <p className="font-black text-slate-900">{WEEK[new Date(selected + 'T12:00:00').getDay()]}, {fmt(selected)}{selected === todayKey ? ' · hoje' : ''}</p>
                <button onClick={() => newTask(selected)} className="text-xs font-bold text-slate-600 px-2.5 py-1.5 rounded-lg bg-slate-100 flex items-center gap-1"><Plus size={13} /> Tarefa neste dia</button>
              </div>
              {dayEvents.length === 0 && <p className="text-sm text-slate-400 py-2">Nada neste dia.</p>}
              <div className="divide-y divide-slate-100">{dayEvents.map((e, i) => <Row key={i} e={e} />)}</div>
            </div>
          )}
        </>
      )}

      {form && (
        <Modal title={form.id ? 'Editar tarefa' : 'Nova tarefa'} onClose={() => setForm(null)} footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={saveTask}>{form.id ? 'Salvar' : 'Criar'}</button></>}>
          <Field label="Título *"><input className={inputCls} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Data *"><input type="date" className={inputCls} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
            <Field label="Hora (opcional)"><input type="time" className={inputCls} value={form.time} onChange={e => setForm({ ...form, time: e.target.value })} /></Field>
          </div>
          <Field label="Detalhes (opcional)"><textarea rows={3} className={inputCls} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}
