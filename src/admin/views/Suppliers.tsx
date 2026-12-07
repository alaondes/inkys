import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { Truck, Plus, Search, Edit2, Trash2, Boxes, Wallet } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { PageHeader, StatCard, StatGrid, EmptyState } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

const EMPTY = { name: '', category: '', phone: '', email: '', notes: '' };

export function Suppliers() {
  const { items: suppliers } = useCollection<any>('suppliers');
  const { items: materials } = useCollection<any>('materials');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<any>(null);

  const linked = (name: string) => materials.filter(m => (m.supplier || '').trim().toLowerCase() === name.trim().toLowerCase());
  const totalBought = (name: string) => linked(name).reduce((s, m) => s + Number(m.totalSpent) || 0, 0);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return suppliers
      .filter(s => !t || `${s.name} ${s.category}`.toLowerCase().includes(t))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [suppliers, q]);

  const save = async () => {
    if (!form.name.trim()) return toast.error('Informe o nome do fornecedor.');
    const { id, ...data } = form;
    try {
      if (id) await updateDoc(doc(db, 'suppliers', id), data);
      else await addDoc(collection(db, 'suppliers'), { ...data, createdAt: new Date().toISOString() });
      toast.success('Fornecedor salvo!');
      setForm(null);
    } catch (e: any) { toast.error('Erro ao salvar: ' + e.message); }
  };

  const remove = async (s: any) => {
    if (!(await confirmDialog(`Excluir o fornecedor "${s.name}"?`))) return;
    try { await deleteDoc(doc(db, 'suppliers', s.id)); toast.success('Fornecedor excluído.'); }
    catch (e: any) { toast.error('Erro ao excluir: ' + e.message); }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Truck} title="Fornecedores" subtitle="Cadastre seus fornecedores para acompanhar preços e histórico de compras."
        actions={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo fornecedor</button>} />

      <StatGrid>
        <StatCard icon={Truck} tone="amber" label="Fornecedores" value={suppliers.length} />
        <StatCard icon={Wallet} tone="green" label="Total comprado" value={formatPrice(suppliers.reduce((s, x) => s + totalBought(x.name || ''), 0))} />
        <StatCard icon={Boxes} tone="blue" label="Insumos ligados" value={materials.filter(m => (m.supplier || '').trim()).length} />
      </StatGrid>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={inputCls + ' pl-9'} placeholder="Buscar por nome ou categoria..." value={q} onChange={e => setQ(e.target.value)} />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Truck} title="Nenhum fornecedor ainda" text="Cadastre seus fornecedores para acompanhar preços e histórico de compras."
          action={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo fornecedor</button>} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {list.map(s => (
            <div key={s.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-black text-slate-900 truncate">{s.name}</p>
                  <p className="text-xs text-slate-500">{s.category || 'Sem categoria'}</p>
                </div>
                <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600 shrink-0">{linked(s.name || '').length} insumo(s)</span>
              </div>
              {(s.phone || s.email) && <p className="text-xs text-slate-500 mt-2">{[s.phone, s.email].filter(Boolean).join(' · ')}</p>}
              {s.notes && <p className="text-xs text-slate-400 mt-1">{s.notes}</p>}
              <div className="flex gap-2 mt-3">
                <button onClick={() => setForm({ ...EMPTY, ...s })} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Edit2 size={14} /> Editar</button>
                <button onClick={() => remove(s)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-red-50 text-red-600 text-xs font-bold"><Trash2 size={14} /> Excluir</button>
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Editar fornecedor' : 'Novo fornecedor'} onClose={() => setForm(null)}
          footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={save}>Salvar</button></>}>
          <Field label="Nome *"><input className={inputCls} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="Categoria" hint="Ex.: Papelaria, Sublimação, Embalagens"><input className={inputCls} value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Telefone / WhatsApp"><input className={inputCls} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="E-mail"><input className={inputCls} value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} /></Field>
          </div>
          <Field label="Observações"><textarea className={inputCls} rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}
