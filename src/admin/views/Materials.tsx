import React, { useEffect, useMemo, useState } from 'react';
import { addDoc, collection, deleteDoc, doc, setDoc, updateDoc } from '../../lib/db';
import { Package, Plus, Search, Edit2, Trash2, TrendingUp, ShoppingCart, Clock, ArrowDownToLine, ArrowUpFromLine, MessageCircle, MoreHorizontal, History, ClipboardCheck, Copy } from 'lucide-react';
import toast from 'react-hot-toast';
import { db, auth } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { PageHeader, StatCard, StatGrid, EmptyState, Pill } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';
import { useProducts } from '../../context/ProductContext';
import { resizeImage } from './products/utils';

const BUY_UNITS = ['Pacote', 'Resma', 'Caixa', 'Unidade', 'Rolo', 'Frasco', 'Garrafinha', 'Metro', 'Folha'];
const USE_UNITS = ['Unidade', 'Folha', 'Metro', 'cm²', 'ml', 'Grama'];
const OUT_REASONS = ['Uso na produção', 'Perda / erro', 'Amostra / teste', 'Outro'];
const EMPTY = { name: '', photo: '', sellType: 'quantidade', buyUnit: '', useUnit: '', unitsPerBuy: 1, buyPrice: 0, supplier: '', supplierId: '', stock: 0, minStock: '', totalSpent: 0 };
const STALE_DAYS = 30;
const MOVE_LABEL: Record<string, string> = { in: 'Entrada', out: 'Saída', ajuste: 'Ajuste', pedido: 'Pedido' };

const unitCost = (m: any) => (Number(m.unitsPerBuy) > 0 ? (Number(m.buyPrice) || 0) / Number(m.unitsPerBuy) : 0);
const needsBuy = (m: any) => m.minStock !== '' && m.minStock != null && Number(m.stock) <= Number(m.minStock);
const isStale = (m: any) => {
  const ref = m.lastMovementAt || m.createdAt;
  return ref ? (Date.now() - new Date(ref).getTime()) / 86400000 > STALE_DAYS : false;
};
const norm = (s: string) => String(s || '').trim().toLowerCase();
const waLink = (phone?: string, text?: string) => {
  const d = (phone || '').replace(/\D/g, '');
  const base = d ? 'https://wa.me/' + (d.startsWith('55') || d.length > 11 ? d : '55' + d) : 'https://wa.me/';
  return base + (text ? '?text=' + encodeURIComponent(text) : '');
};

export function Materials(_props: { mode?: string }) {
  const { items: materials } = useCollection<any>('materials');
  const { items: suppliers } = useCollection<any>('suppliers');
  const { products } = useProducts() as any;
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'todos' | 'comprar' | 'zerados' | 'parados'>('todos');
  const [sort, setSort] = useState<'nome' | 'estoque'>('nome');
  const [form, setForm] = useState<any>(null);
  const [move, setMove] = useState<any>(null); // { material, type: 'in'|'out'|'ajuste', qty, price, unit, reason, counted, launch }
  const [menuId, setMenuId] = useState<string | null>(null);
  const [hist, setHist] = useState<any>(null);
  const [showList, setShowList] = useState(false);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return materials
      .filter(m => !t || (m.name || '').toLowerCase().includes(t))
      .filter(m => filter === 'todos'
        || (filter === 'comprar' && needsBuy(m))
        || (filter === 'zerados' && Number(m.stock) <= 0)
        || (filter === 'parados' && isStale(m)))
      .sort((a, b) => sort === 'estoque' ? (Number(a.stock) || 0) - (Number(b.stock) || 0) : (a.name || '').localeCompare(b.name || ''));
  }, [materials, q, filter, sort]);

  const invested = materials.reduce((s, m) => s + (Number(m.stock) || 0) * unitCost(m), 0);
  const buyCount = materials.filter(needsBuy).length;
  const zeroCount = materials.filter(m => Number(m.stock) <= 0).length;
  const staleCount = materials.filter(isStale).length;
  const usedBy = (m: any) => (products || []).filter((p: any) => (p.materialUsage || []).some((u: any) => u.materialId === m.id));

  const save = async () => {
    if (!form.name.trim()) return toast.error('Informe o nome do material.');
    if (!form.buyUnit || !form.useUnit) return toast.error('Diga como você compra e como você usa.');
    if (materials.some(x => x.id !== form.id && norm(x.name) === norm(form.name))) return toast.error('Já existe um material com esse nome.');
    const { id, movements, ...data } = form;
    const payload: any = {
      ...data,
      name: data.name.trim(),
      unitsPerBuy: Number(data.unitsPerBuy) || 1,
      buyPrice: Number(data.buyPrice) || 0,
      minStock: data.minStock === '' ? '' : Number(data.minStock),
    };
    // O estoque de um material já cadastrado só muda por Entrada, Saída ou Contagem (assim fica no histórico).
    if (id) delete payload.stock; else payload.stock = Number(data.stock) || 0;
    try {
      if (id) await updateDoc(doc(db, 'materials', id), payload);
      else {
        const now = new Date().toISOString();
        const first = payload.stock > 0 ? [{ at: now, type: 'in', qty: payload.stock, reason: 'Estoque inicial', by: auth.currentUser?.email || '', balance: payload.stock }] : [];
        await addDoc(collection(db, 'materials'), { ...payload, movements: first, createdAt: now, lastMovementAt: now });
      }
      toast.success('Material salvo!');
      setForm(null);
    } catch (e: any) { toast.error('Erro ao salvar: ' + e.message); }
  };

  const remove = async (m: any) => {
    const used = usedBy(m);
    const aviso = used.length ? `\n\nAtenção: ele é usado em ${used.length} produto(s) (${used.slice(0, 3).map((p: any) => p.name).join(', ')}${used.length > 3 ? '…' : ''}). Esses produtos deixarão de dar baixa neste material.` : '';
    if (!(await confirmDialog(`Excluir o material "${m.name}"?${aviso}`))) return;
    try { await deleteDoc(doc(db, 'materials', m.id)); toast.success('Material excluído.'); }
    catch (e: any) { toast.error('Erro ao excluir: ' + e.message); }
  };

  const saveMove = async () => {
    const m = move.material;
    const stock = Number(m.stock) || 0;
    const per = Number(m.unitsPerBuy) > 0 ? Number(m.unitsPerBuy) : 1;
    let change = 0; // variação do estoque, em unidade de uso
    if (move.type === 'ajuste') {
      const counted = Number(move.counted);
      if (move.counted === '' || isNaN(counted) || counted < 0) return toast.error('Informe a quantidade contada.');
      change = counted - stock;
      if (change === 0) { toast('O estoque já está com essa quantidade.', { icon: 'ℹ️' }); setMove(null); return; }
    } else {
      const qty = Number(move.qty);
      if (!(qty > 0)) return toast.error('Informe uma quantidade maior que zero.');
      const inUse = move.type === 'in' && move.unit === 'compra' ? qty * per : qty;
      if (move.type === 'out' && inUse > stock) return toast.error('Quantidade maior que o estoque atual.');
      change = move.type === 'in' ? inUse : -inUse;
    }
    const newStock = stock + change;
    const price = move.type === 'in' ? Number(move.price) || 0 : 0;
    const entry: any = {
      at: new Date().toISOString(), type: move.type, qty: Math.abs(change), delta: change, balance: newStock,
      reason: move.type === 'out' ? (move.reason || OUT_REASONS[0]) : move.type === 'ajuste' ? 'Contagem do estoque' : (m.supplier ? `Compra (${m.supplier})` : 'Compra'),
      by: auth.currentUser?.email || '',
    };
    if (price > 0) entry.price = price;
    const patch: any = { stock: newStock, lastMovementAt: entry.at, movements: [...(m.movements || []), entry].slice(-60) };
    if (price > 0) {
      patch.totalSpent = (Number(m.totalSpent) || 0) + price;
      patch.buyPrice = Number(((price / change) * per).toFixed(2));
    }
    try {
      await updateDoc(doc(db, 'materials', m.id), patch);
      toast.success('Estoque atualizado!');
      if (price > 0 && move.launch !== false) {
        try {
          const id = `ent_mat_${Date.now()}`;
          await setDoc(doc(db, 'accounting_entries', id), {
            id,
            date: new Date().toISOString().slice(0, 10),
            description: `Compra de material: ${m.name} (${change} ${String(m.useUnit).toLowerCase()})`,
            type: 'despesa',
            category: '4.1 Custo dos Insumos e Materiais Vendidos (CPV)',
            amount: price,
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
    } catch (e: any) { toast.error('Erro: ' + e.message); }
  };

  // Lista de compras agrupada por fornecedor, com sugestão de repor até 2x o mínimo (em unidades de compra).
  const shopping = useMemo(() => {
    const low = materials.filter(needsBuy);
    const groups: Record<string, { key: string; name: string; phone: string; lines: string[] }> = {};
    low.forEach(m => {
      const sup = suppliers.find(s => s.id === m.supplierId) || suppliers.find(s => norm(s.name) === norm(m.supplier));
      const key = sup?.id || norm(m.supplier) || '__sem';
      if (!groups[key]) groups[key] = { key, name: sup?.name || m.supplier || 'Sem fornecedor', phone: sup?.phone || '', lines: [] };
      const per = Number(m.unitsPerBuy) > 0 ? Number(m.unitsPerBuy) : 1;
      const min = Number(m.minStock) || 0;
      const needUse = Math.max(1, min * 2 - (Number(m.stock) || 0));
      const buyQty = Math.max(1, Math.ceil(needUse / per));
      groups[key].lines.push(`• ${m.name}: ${buyQty} ${String(m.buyUnit || 'un').toLowerCase()}(s) (tenho ${Number(m.stock) || 0} ${String(m.useUnit).toLowerCase()})`);
    });
    return Object.values(groups).sort((a, b) => a.name.localeCompare(b.name));
  }, [materials, suppliers]);

  const Chip = ({ id, label, count }: { id: typeof filter; label: string; count?: number }) => (
    <button onClick={() => setFilter(id)} className={`px-4 py-2 rounded-full text-sm font-bold border whitespace-nowrap ${filter === id ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{label}{count !== undefined && count > 0 ? ` (${count})` : ''}</button>
  );

  const menuBtn = 'w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2';

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Package} title="Materiais & Estoque" subtitle="Cadastre seus insumos, acompanhe o que tem e o que precisa comprar."
        actions={<div className="flex items-center gap-2">
          <button className={btnGhost + ' bg-white flex items-center gap-2'} onClick={() => setShowList(true)}><ShoppingCart size={16} /> Lista de compras{buyCount ? ` (${buyCount})` : ''}</button>
          <button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo material</button>
        </div>} />

      <StatGrid>
        <StatCard icon={TrendingUp} tone="green" label="Investido em estoque" value={formatPrice(invested)} hint={`em ${materials.length} materiais`} />
        <StatCard icon={ShoppingCart} tone="amber" label="Precisa comprar" value={buyCount} hint={zeroCount ? `${zeroCount} zerado(s)` : 'nenhum zerado'} />
        <StatCard icon={Clock} tone="slate" label="Sem movimento" value={staleCount || '—'} hint={staleCount ? `há mais de ${STALE_DAYS} dias` : 'aparece conforme você movimentar'} />
      </StatGrid>

      <div className="grid sm:grid-cols-[1fr_auto] gap-2">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + ' pl-9'} placeholder="Buscar material..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <select className={inputCls + ' sm:w-auto'} value={sort} onChange={e => setSort(e.target.value as any)}>
          <option value="nome">Ordem: nome (A–Z)</option>
          <option value="estoque">Ordem: menor estoque</option>
        </select>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <Chip id="todos" label="Todos" /><Chip id="comprar" label="Precisa comprar" count={buyCount} /><Chip id="zerados" label="Zerados" count={zeroCount} /><Chip id="parados" label="Parados" count={staleCount} />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Package} title={materials.length ? 'Nenhum material encontrado' : 'Nenhum material cadastrado ainda'}
          text={materials.length ? 'Tente outra busca ou filtro.' : 'Comece cadastrando seus insumos (papel, tinta, caneca em branco...). Depois, em cada produto, informe quanto de cada material ele usa: assim o estoque baixa sozinho a cada venda e o custo do pedido fica real.'}
          action={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Cadastrar material</button>} />
      ) : (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {list.map(m => {
            const stock = Number(m.stock) || 0;
            const min = m.minStock === '' || m.minStock == null ? null : Number(m.minStock);
            const pct = min && min > 0 ? Math.min(100, (stock / (min * 2)) * 100) : null;
            return (
              <div key={m.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
                <div className="flex items-start gap-3">
                  <div className="w-12 h-12 rounded-xl border border-slate-200 bg-slate-50 overflow-hidden flex items-center justify-center shrink-0">
                    {m.photo ? <img src={m.photo} alt="" className="w-full h-full object-cover" /> : <Package size={18} className="text-slate-300" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-black text-slate-900 truncate">{m.name}</p>
                    <p className="text-xs text-slate-500">Compra: {m.buyUnit} · Uso: {m.useUnit} · {m.unitsPerBuy} por {String(m.buyUnit).toLowerCase()}</p>
                    {m.supplier && <p className="text-[11px] text-slate-400 mt-0.5">Fornecedor: {m.supplier}</p>}
                  </div>
                  <div className="flex items-start gap-1 shrink-0">
                    {stock <= 0 ? <Pill tone="red">Zerado</Pill> : needsBuy(m) ? <Pill tone="amber">Comprar</Pill> : <Pill tone="green">OK</Pill>}
                    <div className="relative">
                      <button onClick={(e) => { e.stopPropagation(); setMenuId(menuId === m.id ? null : m.id); }} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500" aria-label="Mais ações"><MoreHorizontal size={18} /></button>
                      {menuId === m.id && (
                        <div className="absolute right-0 top-full mt-1 w-44 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 overflow-hidden" onClick={e => e.stopPropagation()}>
                          <button className={menuBtn} onClick={() => { setMenuId(null); setForm({ ...EMPTY, ...m }); }}><Edit2 size={14} /> Editar</button>
                          <button className={menuBtn} onClick={() => { setMenuId(null); setHist(m); }}><History size={14} /> Histórico</button>
                          <button className={menuBtn + ' !text-red-600'} onClick={() => { setMenuId(null); remove(m); }}><Trash2 size={14} /> Excluir</button>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Estoque</p><p className="text-sm font-black">{stock}</p></div>
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Custo/{String(m.useUnit).toLowerCase()}</p><p className="text-sm font-black">{formatPrice(unitCost(m))}</p></div>
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Compra</p><p className="text-sm font-black">{formatPrice(Number(m.buyPrice) || 0)}</p></div>
                </div>
                {pct !== null && (
                  <div className="mt-2.5">
                    <div className="h-1.5 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full ${stock <= 0 ? 'bg-red-500' : needsBuy(m) ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: pct + '%' }} /></div>
                    <p className="text-[10px] text-slate-400 mt-1">Mínimo: {min}</p>
                  </div>
                )}
                <div className="grid grid-cols-3 gap-2 mt-3">
                  <button onClick={() => setMove({ material: m, type: 'in', qty: '', price: '', unit: 'compra' })} className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-emerald-50 text-emerald-700 text-xs font-bold"><ArrowDownToLine size={14} /> Entrada</button>
                  <button onClick={() => setMove({ material: m, type: 'out', qty: '', reason: OUT_REASONS[0] })} className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-amber-50 text-amber-700 text-xs font-bold"><ArrowUpFromLine size={14} /> Saída</button>
                  <button onClick={() => setMove({ material: m, type: 'ajuste', counted: '' })} className="flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><ClipboardCheck size={14} /> Contagem</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Editar material' : 'Novo material'} onClose={() => setForm(null)}
          footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={save}>{form.id ? 'Salvar' : 'Criar'}</button></>}>
          <Field label="Foto do material (opcional)">
            <div className="flex items-center gap-3">
              <div className="w-16 h-16 rounded-2xl bg-slate-100 border border-dashed border-slate-300 overflow-hidden flex items-center justify-center shrink-0">
                {form.photo ? <img src={form.photo} alt="" className="w-full h-full object-cover" /> : <Package size={22} className="text-slate-400" />}
              </div>
              <label className="px-3 py-2 rounded-xl bg-white border border-slate-200 text-sm font-bold text-slate-700 cursor-pointer">
                Enviar foto
                <input type="file" accept="image/*" className="hidden" onChange={async e => { const file = e.target.files?.[0]; if (!file) return; try { const url = await resizeImage(file, 320, 320); setForm((f: any) => ({ ...f, photo: url })); } catch { toast.error('Não foi possível usar essa imagem.'); } }} />
              </label>
              {form.photo && <button type="button" onClick={() => setForm({ ...form, photo: '' })} className="text-xs font-bold text-red-500">Remover</button>}
            </div>
          </Field>
          <Field label="Nome do material"><input className={inputCls} placeholder="Ex: Papel A4 75g" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} autoFocus /></Field>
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
          <div className="grid grid-cols-2 gap-3">
            <Field label="Como você compra?">
              <select className={inputCls} value={form.buyUnit} onChange={e => setForm({ ...form, buyUnit: e.target.value })}><option value="">Selecione...</option>{BUY_UNITS.map(u => <option key={u}>{u}</option>)}</select>
            </Field>
            <Field label="Como você usa?">
              <select className={inputCls} value={form.useUnit} onChange={e => setForm({ ...form, useUnit: e.target.value })}><option value="">Selecione...</option>{USE_UNITS.map(u => <option key={u}>{u}</option>)}</select>
            </Field>
          </div>
          <Field label="Quantas unidades vêm?" hint="Exemplo: Papel A4 — você compra 1 resma que tem 500 folhas. Compra: Resma · Uso: Folha · Unidades: 500">
            <input type="number" min={1} className={inputCls} value={form.unitsPerBuy} onChange={e => setForm({ ...form, unitsPerBuy: e.target.value })} />
          </Field>
          <Field label="Preço de compra (R$)"><input type="number" min={0} step="0.01" className={inputCls} placeholder="0,00" value={form.buyPrice || ''} onChange={e => setForm({ ...form, buyPrice: e.target.value })} /></Field>
          <Field label="Fornecedor (opcional)" hint={suppliers.length ? undefined : 'Cadastre fornecedores na tela Fornecedores para escolher aqui.'}>
            <select className={inputCls} value={form.supplierId || (form.supplier ? '__antigo' : '')} onChange={e => {
              const v = e.target.value;
              if (v === '__antigo') return;
              const s = suppliers.find(x => x.id === v);
              setForm({ ...form, supplierId: v, supplier: s?.name || '' });
            }}>
              <option value="">Sem fornecedor</option>
              {!form.supplierId && form.supplier && <option value="__antigo">{form.supplier} (texto antigo)</option>}
              {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </Field>
          {form.id
            ? <p className="text-xs text-slate-500 bg-slate-50 rounded-xl p-3">Estoque atual: <b>{Number(form.stock) || 0} {String(form.useUnit).toLowerCase()}</b>. Para mudar, use <b>Entrada</b>, <b>Saída</b> ou <b>Contagem</b> no cartão (assim fica no histórico).</p>
            : <Field label="Estoque inicial"><input type="number" min={0} className={inputCls} value={form.stock} onChange={e => setForm({ ...form, stock: e.target.value })} /></Field>}
          <Field label="Estoque mínimo" hint='Abaixo disso o material aparece em "Precisa comprar".'>
            <input type="number" min={0} className={inputCls} placeholder="Deixe vazio para não avisar" value={form.minStock} onChange={e => setForm({ ...form, minStock: e.target.value })} />
          </Field>
        </Modal>
      )}

      {move && (() => {
        const m = move.material;
        const use = String(m.useUnit).toLowerCase();
        const per = Number(m.unitsPerBuy) > 0 ? Number(m.unitsPerBuy) : 1;
        const qtyUse = move.type === 'in' && move.unit === 'compra' ? (Number(move.qty) || 0) * per : Number(move.qty) || 0;
        return (
          <Modal title={`${move.type === 'in' ? 'Entrada' : move.type === 'out' ? 'Saída' : 'Contagem do estoque'} — ${m.name}`} onClose={() => setMove(null)}
            footer={<><button className={btnGhost} onClick={() => setMove(null)}>Cancelar</button><button className={btnPrimary} onClick={saveMove}>Confirmar</button></>}>
            <p className="text-xs text-slate-500">Estoque atual: {Number(m.stock) || 0} {use}</p>
            {move.type === 'ajuste' ? (
              <Field label={`Quantidade contada (${use})`} hint="Conte o que tem na prateleira. O sistema ajusta a diferença e registra no histórico.">
                <input type="number" min={0} className={inputCls} value={move.counted} onChange={e => setMove({ ...move, counted: e.target.value })} autoFocus />
              </Field>
            ) : (
              <>
                {move.type === 'in' && (
                  <div className="grid grid-cols-2 gap-2">
                    {[['compra', String(m.buyUnit || 'Compra') + '(s)'], ['uso', use]].map(([v, t]) => (
                      <button key={v} type="button" onClick={() => setMove({ ...move, unit: v })} className={`rounded-xl border-2 py-2 text-sm font-bold ${move.unit === v ? 'border-[var(--color-primary)] bg-slate-50' : 'border-slate-200 text-slate-500'}`}>Em {t}</button>
                    ))}
                  </div>
                )}
                <Field label={`Quantidade (${move.type === 'in' && move.unit === 'compra' ? String(m.buyUnit || 'compra').toLowerCase() + '(s)' : use})`}
                  hint={move.type === 'in' && move.unit === 'compra' ? `= ${qtyUse} ${use} no estoque` : undefined}>
                  <input type="number" min={0} className={inputCls} value={move.qty} onChange={e => setMove({ ...move, qty: e.target.value })} autoFocus />
                </Field>
                {move.type === 'out' && (
                  <Field label="Motivo"><select className={inputCls} value={move.reason} onChange={e => setMove({ ...move, reason: e.target.value })}>{OUT_REASONS.map(r => <option key={r}>{r}</option>)}</select></Field>
                )}
                {move.type === 'in' && (
                  <>
                    <Field label="Valor pago nesta compra (R$)" hint="Atualiza o preço de compra e o total comprado do fornecedor."><input type="number" min={0} step="0.01" className={inputCls} value={move.price} onChange={e => setMove({ ...move, price: e.target.value })} /></Field>
                    <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
                      <input type="checkbox" className="accent-[var(--color-primary)] w-4 h-4" checked={move.launch !== false} onChange={e => setMove({ ...move, launch: e.target.checked })} />
                      Lançar como despesa na Contabilidade
                    </label>
                  </>
                )}
              </>
            )}
          </Modal>
        );
      })()}

      {hist && (() => {
        const fresh = materials.find(x => x.id === hist.id) || hist;
        const rows = [...(fresh.movements || [])].reverse();
        return (
          <Modal title={`Histórico — ${fresh.name}`} onClose={() => setHist(null)} footer={<button className={btnGhost} onClick={() => setHist(null)}>Fechar</button>}>
            {rows.length === 0 && <p className="text-center text-sm text-slate-500 py-6">Nenhuma movimentação registrada ainda.</p>}
            <div className="divide-y divide-slate-100">
              {rows.map((r: any, i: number) => (
                <div key={i} className="py-2.5 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-bold text-slate-900">{MOVE_LABEL[r.type] || r.type}{r.reason ? ` · ${r.reason}` : ''}</p>
                    <p className="text-[11px] text-slate-400">{new Date(r.at).toLocaleString('pt-BR')}{r.by ? ` · ${r.by}` : ''}{r.price ? ` · pago ${formatPrice(Number(r.price))}` : ''}</p>
                  </div>
                  <div className="text-right">
                    <p className={`text-sm font-black ${r.type === 'out' || r.type === 'pedido' || r.delta < 0 ? 'text-amber-600' : 'text-emerald-600'}`}>{r.type === 'out' || r.type === 'pedido' || r.delta < 0 ? '–' : '+'}{r.qty}</p>
                    <p className="text-[10px] text-slate-400">saldo {r.balance}</p>
                  </div>
                </div>
              ))}
            </div>
          </Modal>
        );
      })()}

      {showList && (
        <Modal title="Lista de compras" onClose={() => setShowList(false)} footer={
          <><button className={btnGhost} onClick={() => setShowList(false)}>Fechar</button>
          {shopping.length > 0 && <button className={btnPrimary} onClick={() => { const t = shopping.map(g => `${g.name}\n${g.lines.join('\n')}`).join('\n\n'); navigator.clipboard?.writeText(t).then(() => toast.success('Lista copiada.')).catch(() => toast.error('Não foi possível copiar.')); }}><Copy size={16} /> Copiar tudo</button>}</>}>
          {shopping.length === 0 && <p className="text-center text-sm text-slate-500 py-6">Nenhum material precisa de compra agora. ✅</p>}
          {shopping.map(g => {
            const texto = `Olá! Gostaria de pedir:\n${g.lines.join('\n')}`;
            return (
              <div key={g.key} className="border border-slate-200 rounded-2xl p-3 space-y-2">
                <p className="font-black text-slate-900 text-sm">{g.name}</p>
                <ul className="text-xs text-slate-600 space-y-0.5">{g.lines.map((l, i) => <li key={i}>{l}</li>)}</ul>
                {g.key !== '__sem' && (
                  <a href={waLink(g.phone, texto)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#25D366] text-white text-xs font-bold"><MessageCircle size={14} /> Pedir no WhatsApp{g.phone ? '' : ' (sem telefone cadastrado)'}</a>
                )}
              </div>
            );
          })}
        </Modal>
      )}
    </div>
  );
}
