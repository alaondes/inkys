import { confirmDialog } from '../../lib/confirmDialog';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, addDoc, updateDoc, deleteDoc, doc } from 'firebase/firestore';
import { subscribeShared } from '../hooks/sharedSnapshot';
import { db } from '../../lib/firebase';
import { Plus, Trash2, Edit2, Ticket, CheckCircle2, PauseCircle } from 'lucide-react';
import { PageHeader, StatCard, StatGrid, EmptyState } from '../components/ui';
import { formatPrice } from '../../data/products';
import toast from 'react-hot-toast';
import { logAudit } from '../utils/audit';

const isExpired = (c: any) => !!c.expiresAt && new Date(c.expiresAt + 'T23:59:59') < new Date();
const isExhausted = (c: any) => !!c.maxUses && (c.usedCount || 0) >= c.maxUses;
const couponState = (c: any) => !c.active ? { label: 'Inativo', cls: 'bg-gray-100 text-gray-500' }
  : isExpired(c) ? { label: 'Expirado', cls: 'bg-amber-100 text-amber-700' }
  : isExhausted(c) ? { label: 'Esgotado', cls: 'bg-amber-100 text-amber-700' }
  : { label: 'Ativo', cls: 'bg-green-100 text-green-700' };
const usageText = (c: any) => `${c.usedCount || 0}${c.maxUses ? '/' + c.maxUses : ''} uso(s)${c.expiresAt ? ' · até ' + c.expiresAt.split('-').reverse().join('/') : ''}`;

export function Coupons() {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [formData, setFormData] = useState({ code: '', type: 'percentage', value: 0, active: true, minPurchase: 0, maxUses: 0, expiresAt: '' });
  const [editingId, setEditingId] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = subscribeShared('coupons', (snapshot) => {
      setCoupons(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
    }, (e) => { console.warn("Firestore snapshot warning:", e.message); });
    return () => unsubscribe();
  }, []);

  const handleSave = async () => {
    const loadToast = toast.loading('Salvando cupom...');
    try {
      const dataToSave = {
        code: formData.code.toUpperCase().trim(),
        type: formData.type,
        value: formData.value,
        active: formData.active,
        minPurchase: formData.minPurchase,
        maxUses: Math.max(0, Math.floor(formData.maxUses || 0)),
        expiresAt: formData.expiresAt || ''
      };

      if (!dataToSave.code) {
        toast.error('O código do cupom é obrigatório.', { id: loadToast });
        return;
      }
      if (!(dataToSave.value > 0)) {
        toast.error('Informe um valor de desconto maior que zero.', { id: loadToast });
        return;
      }
      if (dataToSave.type === 'percentage' && dataToSave.value > 100) {
        toast.error('A porcentagem não pode passar de 100%.', { id: loadToast });
        return;
      }
      if (!editingId && coupons.some(c => String(c.code).toUpperCase() === dataToSave.code)) {
        toast.error('Já existe um cupom com esse código.', { id: loadToast });
        return;
      }

      if (editingId) {
        await updateDoc(doc(db, 'coupons', editingId), dataToSave);
        logAudit('Editou cupom', dataToSave.code, `${dataToSave.type === 'percentage' ? dataToSave.value + '%' : 'R$ ' + dataToSave.value}`);
        toast.success('Cupom atualizado com sucesso!', { id: loadToast });
      } else {
        await addDoc(collection(db, 'coupons'), dataToSave);
        logAudit('Criou cupom', dataToSave.code, `${dataToSave.type === 'percentage' ? dataToSave.value + '%' : 'R$ ' + dataToSave.value}`);
        toast.success('Cupom criado com sucesso!', { id: loadToast });
      }
      setIsModalOpen(false);
      setEditingId(null);
      setFormData({ code: '', type: 'percentage', value: 0, active: true, minPurchase: 0, maxUses: 0, expiresAt: '' });
    } catch (e: any) {
      console.error(e);
      toast.error('Erro ao salvar cupom: ' + (e.message || 'Erro desconhecido'), { id: loadToast });
    }
  };

  const handleEdit = (c: any) => {
    setFormData({ code: c.code, type: c.type, value: c.value, active: c.active, minPurchase: c.minPurchase || 0, maxUses: c.maxUses || 0, expiresAt: c.expiresAt || '' });
    setEditingId(c.id);
    setIsModalOpen(true);
  };

  const handleDelete = async (id: string) => {
    if (await confirmDialog('Tem certeza de que deseja excluir este cupom?')) {
      const loadToast = toast.loading('Excluindo cupom...');
      try {
        await deleteDoc(doc(db, 'coupons', id));
        logAudit('Excluiu cupom', String(coupons.find(c => c.id === id)?.code || id));
        toast.success('Cupom excluído com sucesso!', { id: loadToast });
      } catch (e: any) {
        console.error(e);
        toast.error('Erro ao excluir cupom: ' + (e.message || 'Erro desconhecido'), { id: loadToast });
      }
    }
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader
        icon={Ticket}
        title="Cupons de Desconto"
        subtitle="Crie códigos de desconto para seus clientes usarem na compra."
        actions={
        <button onClick={() => { setEditingId(null); setFormData({ code: '', type: 'percentage', value: 0, active: true, minPurchase: 0, maxUses: 0, expiresAt: '' }); setIsModalOpen(true); }} className="w-full lg:w-auto justify-center bg-[var(--color-primary)] text-white px-4 py-3 lg:py-2 rounded-2xl lg:rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 flex items-center gap-2">
          <Plus size={18} /> Novo Cupom
        </button>
        }
      />

      <StatGrid>
        <StatCard icon={Ticket} tone="violet" label="Cupons" value={coupons.length} />
        <StatCard icon={CheckCircle2} tone="green" label="Ativos" value={coupons.filter(c => c.active).length} />
        <StatCard icon={PauseCircle} tone="slate" label="Inativos" value={coupons.filter(c => !c.active).length} />
      </StatGrid>

      {/* Phone: one card per coupon */}
      <div className="lg:hidden space-y-2.5">
        {coupons.map(c => (
          <div key={c.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
            <div className="flex items-center gap-3">
              <button onClick={() => handleEdit(c)} className="flex-1 min-w-0 text-left">
                <span className="block text-base font-black text-slate-900 tracking-wide truncate">{c.code}</span>
                <span className="block text-[11px] text-slate-500 font-medium">
                  {c.type === 'percentage' ? `${c.value}% de desconto` : `${formatPrice(c.value)} de desconto`}
                  {' · '}
                  {c.minPurchase ? `mínimo ${formatPrice(c.minPurchase)}` : 'sem mínimo'}
                </span>
                <span className="block text-[11px] text-slate-400 font-medium">{usageText(c)}</span>
              </button>
              <span className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-bold ${couponState(c).cls}`}>
                {couponState(c).label}
              </span>
            </div>
            <div className="flex gap-2 mt-3">
              <button onClick={() => handleEdit(c)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold">
                <Edit2 size={14} /> Editar
              </button>
              <button onClick={() => handleDelete(c.id)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-red-50 text-red-600 text-xs font-bold">
                <Trash2 size={14} /> Excluir
              </button>
            </div>
          </div>
        ))}
        {coupons.length === 0 && (
          <EmptyState icon={Ticket} title="Nenhum cupom cadastrado" text="Crie o primeiro cupom para oferecer descontos na loja." />
        )}
      </div>

      {/* Computer: table */}
      <div className="hidden lg:block bg-white rounded-3xl overflow-hidden border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[600px]">
            <thead>
              <tr className="border-b border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="p-4 font-bold">Código</th>
                <th className="p-4 font-bold">Desconto</th>
                <th className="p-4 font-bold">Min. Compra</th>
                <th className="p-4 font-bold">Usos / Validade</th>
                <th className="p-4 font-bold">Status</th>
                <th className="p-4 font-bold text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {coupons.map(c => (
                <tr key={c.id}>
                  <td className="p-4 font-bold text-gray-900">{c.code}</td>
                  <td className="p-4 text-gray-500">{c.type === 'percentage' ? `${c.value}%` : formatPrice(c.value)}</td>
                  <td className="p-4 text-gray-500">{c.minPurchase ? formatPrice(c.minPurchase) : 'Sem mínimo'}</td>
                  <td className="p-4 text-gray-500 text-sm">{usageText(c)}</td>
                  <td className="p-4">
                    <span className={`px-2 py-1 rounded text-xs font-bold ${couponState(c).cls}`}>
                      {couponState(c).label}
                    </span>
                  </td>
                  <td className="p-4 text-right space-x-2">
                    <button onClick={() => handleEdit(c)} className="text-gray-400 hover:text-gray-900"><Edit2 size={18} /></button>
                    <button onClick={() => handleDelete(c.id)} className="text-red-400 hover:text-red-600"><Trash2 size={18} /></button>
                  </td>
                </tr>
              ))}
              {coupons.length === 0 && (
                <tr><td colSpan={6} className="p-8 text-center text-gray-500">Nenhum cupom cadastrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {isModalOpen && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 relative max-h-[92dvh] overflow-y-auto">
            <h3 className="text-xl font-bold mb-4">{editingId ? 'Editar Cupom' : 'Novo Cupom'}</h3>
            <div className="space-y-4">
              <div>
                <label className="text-[10px] uppercase font-bold text-gray-500">Código</label>
                <input type="text" value={formData.code} onChange={e => setFormData({...formData, code: e.target.value.toUpperCase()})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none uppercase" placeholder="Ex: PRIMEIRACOMPRA10" />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Tipo</label>
                  <select value={formData.type} onChange={e => setFormData({...formData, type: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none">
                    <option value="percentage">Porcentagem (%)</option>
                    <option value="fixed">Valor Fixo (R$)</option>
                  </select>
                </div>
                <div className="flex-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Valor</label>
                  <input type="number" min="0" value={formData.value || ''} onChange={e => setFormData({...formData, value: parseFloat(e.target.value) || 0})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                </div>
              </div>
              <div>
                <label className="text-[10px] uppercase font-bold text-gray-500">Valor Mínimo de Compra (R$ 0 = Sem mínimo)</label>
                <input type="number" min="0" value={formData.minPurchase || ''} onChange={e => setFormData({...formData, minPurchase: parseFloat(e.target.value) || 0})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
              </div>
              <div className="flex gap-4">
                <div className="flex-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Limite de usos (0 = ilimitado)</label>
                  <input type="number" min="0" step="1" value={formData.maxUses || ''} onChange={e => setFormData({...formData, maxUses: parseInt(e.target.value) || 0})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                </div>
                <div className="flex-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Válido até (opcional)</label>
                  <input type="date" value={formData.expiresAt} onChange={e => setFormData({...formData, expiresAt: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                </div>
              </div>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={formData.active} onChange={e => setFormData({...formData, active: e.target.checked})} className="accent-[var(--color-primary)] w-4 h-4" />
                <span className="text-sm font-medium">Cupom Ativo</span>
              </label>
            </div>
            <div className="flex justify-end gap-3 mt-6">
              <button onClick={() => setIsModalOpen(false)} className="px-4 py-2 text-gray-500 font-bold text-sm uppercase tracking-wider hover:bg-gray-100 rounded-lg">Cancelar</button>
              <button onClick={handleSave} className="bg-[var(--color-primary)] text-white px-4 py-2 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110">Salvar</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
