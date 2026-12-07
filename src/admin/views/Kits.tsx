import React, { useState } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from 'firebase/firestore';
import { Boxes, Plus, Trash2, Edit2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { useProducts } from '../../context/ProductContext';
import { PageHeader, EmptyState } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

const EMPTY = { name: '', category: '', items: [{ productId: '', qty: 1 }], price: '' as any };

export function Kits() {
  const { items: kits } = useCollection<any>('kits');
  const { products } = useProducts() as any;
  const [form, setForm] = useState<any>(null);
  const list: any[] = products || [];
  const priceOf = (id: string) => Number(list.find(p => String(p.id) === String(id))?.price) || 0;
  const nameOf = (id: string) => list.find(p => String(p.id) === String(id))?.name || 'Item removido';
  const suggested = (items: any[]) => items.reduce((s, i) => s + priceOf(i.productId) * (Number(i.qty) || 0), 0);

  const save = async () => {
    const items = form.items.filter((i: any) => i.productId && Number(i.qty) > 0);
    if (!form.name.trim()) return toast.error('Informe o nome do kit.');
    if (items.length < 2) return toast.error('Um kit precisa de pelo menos 2 itens.');
    const { id, ...data } = form;
    const payload = { ...data, items, price: Number(data.price) || suggested(items) };
    try {
      if (id) await updateDoc(doc(db, 'kits', id), payload);
      else await addDoc(collection(db, 'kits'), { ...payload, createdAt: new Date().toISOString() });
      toast.success('Kit salvo!'); setForm(null);
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };
  const remove = async (k: any) => { if (await confirmDialog(`Excluir o kit "${k.name}"?`)) await deleteDoc(doc(db, 'kits', k.id)); };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Boxes} title="Kits e Combos" subtitle="Monte um combo a partir dos produtos que você já vende. O preço vem da soma, e você pode ajustar."
        actions={<button className={btnPrimary} onClick={() => setForm(JSON.parse(JSON.stringify(EMPTY)))}><Plus size={18} /> Novo Kit</button>} />
      {kits.length === 0 ? (
        <EmptyState icon={Boxes} title="Nenhum kit criado" text="Ex.: Kit Festa Completo, Kit Presente." action={<button className={btnPrimary} onClick={() => setForm(JSON.parse(JSON.stringify(EMPTY)))}><Plus size={18} /> Novo Kit</button>} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {kits.map(k => (
            <div key={k.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
              <div className="flex justify-between gap-2"><div className="min-w-0"><p className="font-black truncate">{k.name}</p><p className="text-xs text-slate-500">{k.category || 'Sem categoria'}</p></div><p className="font-black text-emerald-600">{formatPrice(k.price)}</p></div>
              <ul className="text-xs text-slate-500 mt-2 space-y-0.5">{k.items.map((i: any, n: number) => <li key={n}>{i.qty}× {nameOf(i.productId)}</li>)}</ul>
              <div className="flex gap-2 mt-3">
                <button onClick={() => setForm(JSON.parse(JSON.stringify({ ...EMPTY, ...k })))} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Edit2 size={14} /> Editar</button>
                <button onClick={() => remove(k)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-red-50 text-red-600 text-xs font-bold"><Trash2 size={14} /> Excluir</button>
              </div>
            </div>
          ))}
        </div>
      )}
      {form && (
        <Modal title={form.id ? 'Editar Kit' : 'Novo Kit'} onClose={() => setForm(null)} footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={save}>{form.id ? 'Salvar' : 'Criar Kit'}</button></>}>
          <Field label="Nome do kit"><input className={inputCls} placeholder="Ex: Kit Festa Completo" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="Categoria (opcional)"><input className={inputCls} placeholder="Ex: Festas" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} /></Field>
          <p className="text-xs font-bold text-slate-600">Itens do kit</p>
          {form.items.map((it: any, n: number) => (
            <div key={n} className="flex gap-2">
              <select className={inputCls} value={it.productId} onChange={e => { const items = [...form.items]; items[n] = { ...it, productId: e.target.value }; setForm({ ...form, items }); }}>
                <option value="">Escolha um item...</option>{list.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
              <input type="number" min={1} className={inputCls + ' !w-20'} value={it.qty} onChange={e => { const items = [...form.items]; items[n] = { ...it, qty: e.target.value }; setForm({ ...form, items }); }} />
              <button onClick={() => setForm({ ...form, items: form.items.filter((_: any, i: number) => i !== n) })} className="text-red-500 p-2" aria-label="Remover"><Trash2 size={18} /></button>
            </div>
          ))}
          <button className={btnGhost} onClick={() => setForm({ ...form, items: [...form.items, { productId: '', qty: 1 }] })}>+ Adicionar item</button>
          <div className="rounded-2xl border border-slate-200 p-3 space-y-2">
            <div className="flex justify-between text-sm text-slate-500"><span>Preço sugerido (soma dos itens)</span><b>{formatPrice(suggested(form.items))}</b></div>
            <Field label="Preço do kit"><input type="number" min={0} step="0.01" className={inputCls} placeholder={String(suggested(form.items).toFixed(2))} value={form.price} onChange={e => setForm({ ...form, price: e.target.value })} /></Field>
          </div>
        </Modal>
      )}
    </div>
  );
}
