import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, updateDoc } from '../../lib/db';
import { Truck, Plus, Search, Edit2, Trash2, Boxes, Wallet, MessageCircle, Phone, Mail, MoreHorizontal } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { PageHeader, StatCard, StatGrid, EmptyState } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

const EMPTY = { name: '', category: '', phone: '', email: '', cnpj: '', deliveryDays: '', paymentTerms: '', notes: '' };
const waNum = (phone?: string) => { const d = (phone || '').replace(/\D/g, ''); return d ? (d.startsWith('55') || d.length > 11 ? d : '55' + d) : ''; };

export function Suppliers() {
  const { items: suppliers } = useCollection<any>('suppliers');
  const { items: materials } = useCollection<any>('materials');
  const [q, setQ] = useState('');
  const [form, setForm] = useState<any>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  const linked = (sup: any) => materials.filter(m => m.supplierId ? m.supplierId === sup.id : (m.supplier || '').trim().toLowerCase() === String(sup.name || '').trim().toLowerCase());
  const totalBought = (sup: any) => linked(sup).reduce((s, m) => s + (Number(m.totalSpent) || 0), 0);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return suppliers
      .filter(s => !t || `${s.name} ${s.category}`.toLowerCase().includes(t))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [suppliers, q]);

  const save = async () => {
    if (!form.name.trim()) return toast.error('Informe o nome do fornecedor.');
    if (suppliers.some(x => x.id !== form.id && String(x.name || '').trim().toLowerCase() === form.name.trim().toLowerCase())) return toast.error('Já existe um fornecedor com esse nome.');
    const { id, ...data } = form;
    data.name = data.name.trim();
    try {
      if (id) {
        await updateDoc(doc(db, 'suppliers', id), data);
        // Mantém o nome escrito nos materiais ligados em dia se o fornecedor foi renomeado.
        const before = suppliers.find(x => x.id === id);
        if (before && before.name !== data.name) {
          await Promise.all(linked(before).map(m => updateDoc(doc(db, 'materials', m.id), { supplier: data.name, supplierId: id })));
        }
      }
      else await addDoc(collection(db, 'suppliers'), { ...data, createdAt: new Date().toISOString() });
      toast.success('Fornecedor salvo!');
      setForm(null);
    } catch (e: any) { toast.error('Erro ao salvar: ' + e.message); }
  };

  const remove = async (s: any) => {
    const n = linked(s).length;
    if (!(await confirmDialog(`Excluir o fornecedor "${s.name}"?${n ? `\n\nAtenção: ${n} material(is) usam este fornecedor e ficarão sem fornecedor.` : ''}`))) return;
    try {
      await deleteDoc(doc(db, 'suppliers', s.id));
      await Promise.all(linked(s).map(m => updateDoc(doc(db, 'materials', m.id), { supplier: '', supplierId: '' })));
      toast.success('Fornecedor excluído.');
    }
    catch (e: any) { toast.error('Erro ao excluir: ' + e.message); }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Truck} title="Fornecedores" subtitle="Cadastre seus fornecedores para acompanhar preços e histórico de compras."
        actions={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo fornecedor</button>} />

      <StatGrid>
        <StatCard icon={Truck} tone="amber" label="Fornecedores" value={suppliers.length} hint={`${materials.filter(m => (m.supplier || m.supplierId)).length} insumo(s) ligado(s)`} />
        <StatCard icon={Wallet} tone="green" label="Total comprado" value={formatPrice(suppliers.reduce((s, x) => s + totalBought(x), 0))} />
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
                <div className="flex items-start gap-1 shrink-0">
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">{linked(s).length} insumo(s)</span>
                  <div className="relative">
                    <button onClick={(e) => { e.stopPropagation(); setMenuId(menuId === s.id ? null : s.id); }} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500" aria-label="Mais ações"><MoreHorizontal size={18} /></button>
                    {menuId === s.id && (
                      <div className="absolute right-0 top-full mt-1 w-40 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 overflow-hidden" onClick={e => e.stopPropagation()}>
                        <button className="w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2" onClick={() => { setMenuId(null); setForm({ ...EMPTY, ...s }); }}><Edit2 size={14} /> Editar</button>
                        <button className="w-full text-left px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-slate-50 flex items-center gap-2" onClick={() => { setMenuId(null); remove(s); }}><Trash2 size={14} /> Excluir</button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {(s.phone || s.email) && <p className="text-xs text-slate-500 mt-2">{[s.phone, s.email].filter(Boolean).join(' · ')}</p>}
              {(s.deliveryDays || s.paymentTerms) && <p className="text-[11px] text-slate-400 mt-1">{[s.deliveryDays ? `Entrega: ${s.deliveryDays} dia(s)` : '', s.paymentTerms ? `Pagamento: ${s.paymentTerms}` : ''].filter(Boolean).join(' · ')}</p>}
              {s.notes && <p className="text-xs text-slate-400 mt-1">{s.notes}</p>}
              <p className="text-[11px] text-slate-500 mt-2">Total comprado: <b>{formatPrice(totalBought(s))}</b></p>
              <div className="flex gap-2 mt-3">
                {waNum(s.phone) ? <a href={`https://wa.me/${waNum(s.phone)}`} target="_blank" rel="noopener noreferrer" className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-[#25D366]/10 text-[#128C4A] text-xs font-bold"><MessageCircle size={14} /> WhatsApp</a> : null}
                {s.phone ? <a href={`tel:${s.phone}`} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Phone size={14} /> Ligar</a> : null}
                {s.email ? <a href={`mailto:${s.email}`} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Mail size={14} /> E-mail</a> : null}
                {!s.phone && !s.email && <button onClick={() => setForm({ ...EMPTY, ...s })} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Edit2 size={14} /> Adicionar contato</button>}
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
          <Field label="CNPJ / CPF"><input className={inputCls} value={form.cnpj || ''} onChange={e => setForm({ ...form, cnpj: e.target.value })} /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Prazo de entrega (dias)"><input type="number" min={0} className={inputCls} value={form.deliveryDays || ''} onChange={e => setForm({ ...form, deliveryDays: e.target.value })} /></Field>
            <Field label="Condição de pagamento" hint="Ex.: à vista, 30 dias"><input className={inputCls} value={form.paymentTerms || ''} onChange={e => setForm({ ...form, paymentTerms: e.target.value })} /></Field>
          </div>
          <Field label="Observações"><textarea className={inputCls} rows={2} value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} /></Field>
        </Modal>
      )}
    </div>
  );
}
