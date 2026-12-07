import React, { useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, setDoc, updateDoc } from 'firebase/firestore';
import { Package, Boxes, Plus, Search, Edit2, Trash2, TrendingUp, ShoppingCart, Clock, ArrowDownToLine, ArrowUpFromLine, MessageCircle } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/firebase';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { PageHeader, StatCard, StatGrid, EmptyState, Pill } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';
import { resizeImage } from './products/utils';

const BUY_UNITS = ['Pacote', 'Resma', 'Caixa', 'Unidade', 'Rolo', 'Frasco', 'Garrafinha', 'Metro', 'Folha'];
const USE_UNITS = ['Unidade', 'Folha', 'Metro', 'cm²', 'ml', 'Grama'];
const EMPTY = { name: '', photo: '', sellType: 'quantidade', buyUnit: '', useUnit: '', unitsPerBuy: 1, buyPrice: 0, supplier: '', stock: 0, minStock: '', totalSpent: 0 };
const STALE_DAYS = 30;

const unitCost = (m: any) => (Number(m.unitsPerBuy) > 0 ? (Number(m.buyPrice) || 0) / Number(m.unitsPerBuy) : 0);
const needsBuy = (m: any) => m.minStock !== '' && m.minStock != null && Number(m.stock) <= Number(m.minStock);
const isStale = (m: any) => {
  const ref = m.lastMovementAt || m.createdAt;
  return ref ? (Date.now() - new Date(ref).getTime()) / 86400000 > STALE_DAYS : false;
};

export function Materials({ mode }: { mode: 'materiais' | 'estoque' }) {
  const { items: materials } = useCollection<any>('materials');
  const { items: suppliers } = useCollection<any>('suppliers');
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'todos' | 'comprar' | 'zerados' | 'parados'>('todos');
  const [form, setForm] = useState<any>(null);
  const [move, setMove] = useState<any>(null); // { material, type: 'in'|'out', qty, price }

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return materials
      .filter(m => !t || (m.name || '').toLowerCase().includes(t))
      .filter(m => mode === 'materiais' || filter === 'todos'
        || (filter === 'comprar' && needsBuy(m))
        || (filter === 'zerados' && Number(m.stock) <= 0)
        || (filter === 'parados' && isStale(m)))
      .sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  }, [materials, q, filter, mode]);

  const invested = materials.reduce((s, m) => s + (Number(m.stock) || 0) * unitCost(m), 0);
  const buyCount = materials.filter(needsBuy).length;
  const zeroCount = materials.filter(m => Number(m.stock) <= 0).length;
  const staleCount = materials.filter(isStale).length;

  const save = async () => {
    if (!form.name.trim()) return toast.error('Informe o nome do material.');
    if (!form.buyUnit || !form.useUnit) return toast.error('Diga como você compra e como você usa.');
    const { id, ...data } = form;
    const payload = {
      ...data,
      unitsPerBuy: Number(data.unitsPerBuy) || 1,
      buyPrice: Number(data.buyPrice) || 0,
      stock: Number(data.stock) || 0,
      minStock: data.minStock === '' ? '' : Number(data.minStock),
    };
    try {
      if (id) await updateDoc(doc(db, 'materials', id), payload);
      else await addDoc(collection(db, 'materials'), { ...payload, createdAt: new Date().toISOString(), lastMovementAt: new Date().toISOString() });
      toast.success('Material salvo!');
      setForm(null);
    } catch (e: any) { toast.error('Erro ao salvar: ' + e.message); }
  };

  const remove = async (m: any) => {
    if (!(await confirmDialog(`Excluir o material "${m.name}"?`))) return;
    try { await deleteDoc(doc(db, 'materials', m.id)); toast.success('Material excluído.'); }
    catch (e: any) { toast.error('Erro ao excluir: ' + e.message); }
  };

  const saveMove = async () => {
    const qty = Number(move.qty);
    if (!(qty > 0)) return toast.error('Informe uma quantidade maior que zero.');
    const m = move.material;
    const stock = Number(m.stock) || 0;
    if (move.type === 'out' && qty > stock) return toast.error('Quantidade maior que o estoque atual.');
    const patch: any = { stock: move.type === 'in' ? stock + qty : stock - qty, lastMovementAt: new Date().toISOString() };
    if (move.type === 'in') {
      const price = Number(move.price) || 0;
      patch.totalSpent = (Number(m.totalSpent) || 0) + price;
      if (price > 0 && Number(m.unitsPerBuy) > 0) patch.buyPrice = Number(((price / qty) * Number(m.unitsPerBuy)).toFixed(2));
    }
    try {
      await updateDoc(doc(db, 'materials', m.id), patch);
      toast.success('Estoque atualizado!');
      // Compra paga: lança a despesa na Contabilidade (Livro Caixa), como "Insumos".
      const paid = Number(move.price) || 0;
      if (move.type === 'in' && paid > 0 && move.launch !== false) {
        try {
          const id = `ent_mat_${Date.now()}`;
          await setDoc(doc(db, 'accounting_entries', id), {
            id,
            date: new Date().toISOString().slice(0, 10),
            description: `Compra de material: ${m.name} (${qty} ${String(m.useUnit).toLowerCase()})`,
            type: 'despesa',
            category: '4.1 Custo dos Insumos e Materiais Vendidos (CPV)',
            amount: paid,
            debitAccount: '1.2 Estoque de Insumos e Materiais',
            creditAccount: '1.1.02 Bancos Conta Movimento (PIX)',
            paymentMethod: 'Pix',
            documentRef: `COMPRA-${m.id}`,
            notes: m.supplier ? `Fornecedor: ${m.supplier}` : 'Registrado pela entrada de estoque',
            isAutoSynced: false
          });
          toast.success('Despesa lançada na Contabilidade.');
        } catch {
          toast('Estoque atualizado, mas sem permissão para lançar a despesa na Contabilidade.', { icon: 'ℹ️' });
        }
      }
      setMove(null);
    }
    catch (e: any) { toast.error('Erro: ' + e.message); }
  };

  // Lista de compras: o que está no mínimo ou abaixo, com sugestão de repor até 2x o mínimo.
  const shoppingList = () => {
    const low = materials.filter(needsBuy).sort((a, b) => (a.supplier || '').localeCompare(b.supplier || ''));
    if (!low.length) return toast('Nenhum material precisa de compra agora.', { icon: '✅' });
    const lines = low.map(m => {
      const min = Number(m.minStock) || 0;
      const suggest = Math.max(1, min * 2 - (Number(m.stock) || 0));
      return `• ${m.name}: tenho ${Number(m.stock) || 0}, comprar ~${suggest} ${String(m.useUnit).toLowerCase()}${m.supplier ? ` (${m.supplier})` : ''}`;
    });
    const text = `Lista de compras\n${lines.join('\n')}`;
    navigator.clipboard?.writeText(text).catch(() => {});
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
    toast.success('Lista copiada e aberta no WhatsApp.');
  };

  const Tab = ({ id, label }: { id: typeof filter; label: string }) => (
    <button onClick={() => setFilter(id)} className={`px-4 py-2 rounded-full text-sm font-bold border ${filter === id ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{label}</button>
  );

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={mode === 'materiais' ? Package : Boxes}
        title={mode === 'materiais' ? 'Materiais' : 'Estoque'}
        subtitle={mode === 'materiais' ? 'Cadastre seus insumos com o preço de compra.' : 'Acompanhe o que você tem, o que acabou e o que precisa comprar.'}
        actions={mode === 'materiais'
          ? <button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo Material</button>
          : <button className={btnGhost} onClick={shoppingList}><MessageCircle size={18} /> Lista de compras</button>} />

      {mode === 'estoque' && (
        <StatGrid>
          <StatCard icon={TrendingUp} tone="green" label="Investido em estoque" value={formatPrice(invested)} hint={`em ${materials.length} materiais`} />
          <StatCard icon={ShoppingCart} tone="amber" label="Precisa comprar" value={buyCount} hint={zeroCount ? `${zeroCount} zerado(s)` : 'nenhum zerado'} />
          <StatCard icon={Clock} tone="slate" label="Sem movimento" value={staleCount || '—'} hint={staleCount ? `há mais de ${STALE_DAYS} dias` : 'aparece conforme você movimentar'} />
        </StatGrid>
      )}

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={inputCls + ' pl-9'} placeholder="Buscar material..." value={q} onChange={e => setQ(e.target.value)} />
      </div>

      {mode === 'estoque' && (
        <div className="flex flex-wrap gap-2"><Tab id="todos" label="Todos" /><Tab id="comprar" label="Precisa comprar" /><Tab id="zerados" label="Zerados" /><Tab id="parados" label="Parados" /></div>
      )}

      {list.length === 0 ? (
        <EmptyState icon={Package} title={materials.length ? 'Nenhum material encontrado' : 'Nenhum material cadastrado ainda'}
          text={mode === 'estoque' && !materials.length ? 'Cadastre em Materiais para acompanhar o estoque.' : 'Comece cadastrando seu primeiro material.'}
          action={mode === 'materiais' ? <button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Cadastrar Material</button> : undefined} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {list.map(m => (
            <div key={m.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
              <div className="flex items-start justify-between gap-2">
                {m.photo && <img src={m.photo} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200" />}
                <div className="min-w-0 flex-1">
                  <p className="font-black text-slate-900 truncate">{m.name}</p>
                  <p className="text-xs text-slate-500">Compra: {m.buyUnit} · Uso: {m.useUnit} · {m.unitsPerBuy} por {String(m.buyUnit).toLowerCase()}</p>
                </div>
                {Number(m.stock) <= 0 ? <Pill tone="red">Zerado</Pill> : needsBuy(m) ? <Pill tone="amber">Comprar</Pill> : <Pill tone="green">OK</Pill>}
              </div>
              <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Estoque</p><p className="text-sm font-black">{Number(m.stock) || 0}</p></div>
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Custo/{String(m.useUnit).toLowerCase()}</p><p className="text-sm font-black">{formatPrice(unitCost(m))}</p></div>
                <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Compra</p><p className="text-sm font-black">{formatPrice(Number(m.buyPrice) || 0)}</p></div>
              </div>
              {m.supplier && <p className="text-[11px] text-slate-400 mt-2">Fornecedor: {m.supplier}</p>}
              <div className="flex gap-2 mt-3">
                {mode === 'estoque' ? (
                  <>
                    <button onClick={() => setMove({ material: m, type: 'in', qty: '', price: '' })} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-emerald-50 text-emerald-700 text-xs font-bold"><ArrowDownToLine size={14} /> Entrada</button>
                    <button onClick={() => setMove({ material: m, type: 'out', qty: '', price: '' })} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-amber-50 text-amber-700 text-xs font-bold"><ArrowUpFromLine size={14} /> Saída</button>
                  </>
                ) : (
                  <>
                    <button onClick={() => setForm({ ...EMPTY, ...m })} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><Edit2 size={14} /> Editar</button>
                    <button onClick={() => remove(m)} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-red-50 text-red-600 text-xs font-bold"><Trash2 size={14} /> Excluir</button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Editar material' : 'Novo Material'} onClose={() => setForm(null)}
          footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={save}>{form.id ? 'Salvar' : 'Criar'}</button></>}>
          <Field label="Foto do material (opcional)">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-dashed border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                {form.photo ? <img src={form.photo} alt="" className="w-full h-full object-cover" /> : <Package size={22} className="text-slate-400" />}
              </div>
              <label className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700 cursor-pointer">
                Enviar foto
                <input type="file" accept="image/*" className="hidden" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { setForm((f: any) => ({ ...f, photo: '' })); const url = await resizeImage(file, 320, 320); setForm((f: any) => ({ ...f, photo: url })); } catch { toast.error('Não foi possível ler a imagem.'); } e.target.value = ''; }} />
              </label>
              {form.photo && <button type="button" onClick={() => setForm({ ...form, photo: '' })} className="text-xs font-bold text-red-500">Remover</button>}
            </div>
          </Field>
          <Field label="Nome do Material"><input className={inputCls} placeholder="Ex: Papel A4 75g" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
          <Field label="Este material é vendido como?">
            <div className="grid grid-cols-2 gap-2">
              {[['quantidade', 'Por quantidade', 'Pacote com 50 folhas, caixa com 12'], ['medida', 'Por medida', 'Tecido, EVA, feltro, MDF, vinil']].map(([v, t, d]) => (
                <button key={v} type="button" onClick={() => setForm({ ...form, sellType: v })}
                  className={`text-left rounded-2xl border-2 p-3 ${form.sellType === v ? 'border-[var(--color-primary)] bg-slate-50' : 'border-slate-200'}`}>
                  <span className="block text-sm font-bold">{t}</span><span className="block text-[11px] text-slate-500">{d}</span>
                </button>
              ))}
            </div>
          </Field>
          <Field label="Como você compra?">
            <select className={inputCls} value={form.buyUnit} onChange={e => setForm({ ...form, buyUnit: e.target.value })}><option value="">Selecione...</option>{BUY_UNITS.map(u => <option key={u}>{u}</option>)}</select>
          </Field>
          <Field label="Como você usa?">
            <select className={inputCls} value={form.useUnit} onChange={e => setForm({ ...form, useUnit: e.target.value })}><option value="">Selecione...</option>{USE_UNITS.map(u => <option key={u}>{u}</option>)}</select>
          </Field>
          <Field label="Quantas unidades vêm?" hint="Exemplo: Papel A4 — você compra 1 resma que tem 500 folhas. Compra: Resma · Uso: Folha · Unidades: 500">
            <input type="number" min={1} className={inputCls} value={form.unitsPerBuy} onChange={e => setForm({ ...form, unitsPerBuy: e.target.value })} />
          </Field>
          <Field label="Preço de Compra (R$)"><input type="number" min={0} step="0.01" className={inputCls} placeholder="0,00" value={form.buyPrice || ''} onChange={e => setForm({ ...form, buyPrice: e.target.value })} /></Field>
          <Field label="Fornecedor (opcional)">
            <input list="suppliers-list" className={inputCls} placeholder="Digite o fornecedor..." value={form.supplier} onChange={e => setForm({ ...form, supplier: e.target.value })} />
            <datalist id="suppliers-list">{suppliers.map(s => <option key={s.id} value={s.name} />)}</datalist>
          </Field>
          <Field label="Quantidade em Estoque"><input type="number" min={0} className={inputCls} value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></Field>
          <Field label="Estoque mínimo" hint='Abaixo disso o material aparece em "precisa comprar", no Estoque.'>
            <input type="number" min={0} className={inputCls} placeholder="Deixe vazio para não avisar" value={form.minStock} onChange={e => setForm({ ...form, minStock: e.target.value })} />
          </Field>
        </Modal>
      )}

      {move && (
        <Modal title={`${move.type === 'in' ? 'Entrada' : 'Saída'} — ${move.material.name}`} onClose={() => setMove(null)}
          footer={<><button className={btnGhost} onClick={() => setMove(null)}>Cancelar</button><button className={btnPrimary} onClick={saveMove}>Confirmar</button></>}>
          <p className="text-xs text-slate-500">Estoque atual: {Number(move.material.stock) || 0} {String(move.material.useUnit).toLowerCase()}</p>
          <Field label={`Quantidade (${String(move.material.useUnit).toLowerCase()})`}><input type="number" min={0} className={inputCls} value={move.qty} onChange={e => setMove({ ...move, qty: e.target.value })} autoFocus /></Field>
          {move.type === 'in' && <Field label="Valor pago nesta compra (R$)" hint="Atualiza o preço de compra e o total comprado do fornecedor."><input type="number" min={0} step="0.01" className={inputCls} value={move.price} onChange={e => setMove({ ...move, price: e.target.value })} /></Field>}
          {move.type === 'in' && (
            <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
              <input type="checkbox" className="accent-[var(--color-primary)] w-4 h-4" checked={move.launch !== false} onChange={e => setMove({ ...move, launch: e.target.checked })} />
              Lançar como despesa na Contabilidade
            </label>
          )}
        </Modal>
      )}
    </div>
  );
}
