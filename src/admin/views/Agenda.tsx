import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Truck, Wallet, Receipt, Cake, CheckSquare, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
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
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
const dateOf = (v: any): string => (typeof v === 'string' ? v.slice(0, 10) : '');

export function Agenda({ permissions }: { permissions: Record<string, boolean> | null }) {
  const today = new Date();
  const [cursor, setCursor] = useState({ y: today.getFullYear(), m: today.getMonth() });
  const [active, setActive] = useState<Record<Kind, boolean>>({ entrega: true, receber: true, pagar: true, aniversario: true, tarefa: true });
  const [selected, setSelected] = useState<string | null>(iso(today.getFullYear(), today.getMonth(), today.getDate()));
  const [form, setForm] = useState<any>(null);

  const { items: tasks } = useCollection<any>('agenda_tasks');
  const { items: orders } = useCollection<any>('orders', !!permissions?.orders);
  const { items: staff } = useCollection<any>('hr_employees', !!permissions?.hr);
  const { items: entries } = useCollection<any>('accounting_entries', !!permissions?.accounting);

  // Todos os eventos do calendário, por dia (AAAA-MM-DD).
  const events = useMemo(() => {
    const map: Record<string, { kind: Kind; title: string; id?: string; done?: boolean }[]> = {};
    const add = (d: string, e: { kind: Kind; title: string; id?: string; done?: boolean }) => { if (d) (map[d] ||= []).push(e); };
    tasks.forEach(t => add(dateOf(t.date), { kind: 'tarefa', title: t.title, id: t.id, done: t.done }));
    orders.forEach(o => {
      const d = dateOf(o.deliveryDate || o.dueDate);
      if (d && !['Entregue', 'Cancelado', 'Encerrado'].includes(o.status)) add(d, { kind: 'entrega', title: `Pedido ${o.id}${o.customerName ? ' · ' + o.customerName : ''}` });
    });
    entries.forEach(e => {
      const d = dateOf(e.dueDate);
      if (d && e.paid === false) add(d, { kind: e.type === 'receita' || e.type === 'income' ? 'receber' : 'pagar', title: e.description || 'Lançamento' });
    });
    staff.forEach(s => {
      if (!s.birthDate) return;
      const [, mm, dd] = String(s.birthDate).split('-');
      add(`${cursor.y}-${mm}-${dd}`, { kind: 'aniversario', title: `Aniversário de ${s.name}` });
    });
    return map;
  }, [tasks, orders, staff, entries, cursor.y]);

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
  const todayKey = iso(today.getFullYear(), today.getMonth(), today.getDate());
  const dayEvents = (selected ? events[selected] || [] : []).filter(e => active[e.kind]);

  const saveTask = async () => {
    if (!form.title.trim() || !form.date) return toast.error('Informe o título e a data.');
    try {
      await addDoc(collection(db, 'agenda_tasks'), { title: form.title.trim(), date: form.date, done: false, createdAt: new Date().toISOString() });
      toast.success('Tarefa criada!'); setForm(null);
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };

  return (
    <div className="space-y-4">
      <PageHeader icon={CalendarDays} title="Agenda" actions={<button className={btnPrimary} onClick={() => setForm({ title: '', date: selected || todayKey })}><Plus size={18} /> Nova tarefa</button>} />

      <div className="flex items-center gap-2">
        <button onClick={() => go(-1)} className="p-2.5 rounded-xl bg-white border border-slate-200" aria-label="Mês anterior"><ChevronLeft size={18} /></button>
        <button onClick={() => go(1)} className="p-2.5 rounded-xl bg-white border border-slate-200" aria-label="Próximo mês"><ChevronRight size={18} /></button>
        <h3 className="flex-1 text-lg font-black">{MONTHS[cursor.m]} de {cursor.y}</h3>
        <button onClick={() => { setCursor({ y: today.getFullYear(), m: today.getMonth() }); setSelected(todayKey); }} className={btnGhost + ' bg-white'}>Hoje</button>
      </div>

      <div className="flex flex-wrap gap-2">
        {(Object.keys(KINDS) as Kind[]).map(k => {
          const K = KINDS[k]; const Icon = K.icon;
          return (
            <button key={k} onClick={() => setActive({ ...active, [k]: !active[k] })}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-sm font-semibold bg-white ${K.chip} ${active[k] ? '' : 'opacity-40'}`}>
              <Icon size={15} /> {K.label}
            </button>
          );
        })}
      </div>

      <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="grid grid-cols-7 bg-slate-50 text-center text-xs font-bold text-slate-500">
          {['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'].map(d => <div key={d} className="py-2">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((c, i) => {
            const ev = (events[c.key] || []).filter(e => active[e.kind]);
            return (
              <button key={i} onClick={() => setSelected(c.key)}
                className={`h-14 sm:h-20 border-t border-l border-slate-100 p-1 flex flex-col items-center sm:items-start gap-1 ${c.inMonth ? '' : 'text-slate-300'} ${selected === c.key ? 'bg-slate-50' : ''}`}>
                <span className={`w-7 h-7 flex items-center justify-center rounded-full text-sm ${c.key === todayKey ? 'bg-[var(--color-primary)] text-white font-bold' : ''}`}>{c.d}</span>
                <span className="flex flex-wrap gap-0.5 justify-center">
                  {Array.from(new Set(ev.map(e => e.kind))).map(k => <span key={k} className={`w-1.5 h-1.5 rounded-full ${KINDS[k].dot}`} />)}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {selected && (
        <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4 space-y-2 mb-24">
          <p className="font-black text-slate-900">{selected.split('-').reverse().join('/')}</p>
          {dayEvents.length === 0 && <p className="text-sm text-slate-400">Nada neste dia.</p>}
          {dayEvents.map((e, i) => {
            const K = KINDS[e.kind]; const Icon = K.icon;
            return (
              <div key={i} className="flex items-center gap-3 py-1.5">
                <span className={`w-8 h-8 rounded-xl flex items-center justify-center text-white ${K.dot}`}><Icon size={15} /></span>
                <span className={`flex-1 text-sm ${e.done ? 'line-through text-slate-400' : ''}`}>{e.title}</span>
                {e.kind === 'tarefa' && e.id && (
                  <>
                    <button onClick={() => updateDoc(doc(db, 'agenda_tasks', e.id!), { done: !e.done })} className="text-xs font-bold text-slate-600 px-2 py-1 rounded-lg bg-slate-100">{e.done ? 'Reabrir' : 'Concluir'}</button>
                    <button onClick={() => deleteDoc(doc(db, 'agenda_tasks', e.id!))} className="p-1.5 text-red-500" aria-label="Excluir"><Trash2 size={15} /></button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <Modal title="Nova tarefa" onClose={() => setForm(null)} footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={saveTask}>Criar</button></>}>
          <Field label="Título *"><input className={inputCls} value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} autoFocus /></Field>
          <Field label="Data *"><input type="date" className={inputCls} value={form.date} onChange={e => setForm({ ...form, date: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}
