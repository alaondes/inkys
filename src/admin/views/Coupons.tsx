import React, { useEffect, useMemo, useState } from 'react';
import { collection, addDoc, updateDoc, deleteDoc, doc } from '../../lib/db';
import { Plus, Trash2, Edit2, Ticket, CheckCircle2, ShoppingBag, TrendingUp, Search, MoreHorizontal, Copy, Files, Tag } from 'lucide-react';
import toast from 'react-hot-toast';
import { db } from '../../lib/banco';
import { confirmDialog } from '../../lib/confirmDialog';
import { formatPrice } from '../../data/products';
import { logAudit } from '../utils/audit';
import { useSettings } from '../../context/SettingsContext';
import { useProducts } from '../../context/ProductContext';
import { defaultPricingRules, calculateEffectiveFixedCostPct } from '../../lib/pricingUtils';
import { computeSale } from '../utils/saleProfit';
import { PageHeader, StatCard, StatGrid, EmptyState, Pill } from '../components/ui';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

const today = () => new Date().toLocaleDateString('en-CA');
const fmtDate = (d: string) => d.split('-').reverse().join('/');
const EMPTY = { code: '', type: 'percentage', value: 0, active: true, minPurchase: 0, maxUses: 0, expiresAt: '', startsAt: '', maxDiscount: 0, onePerCustomer: false };

type State = 'ativo' | 'pausado' | 'agendado' | 'expirado' | 'esgotado';
const stateOf = (c: any): State =>
  !c.active ? 'pausado'
  : c.startsAt && today() < c.startsAt ? 'agendado'
  : c.expiresAt && today() > c.expiresAt ? 'expirado'
  : c.maxUses && (c.usedCount || 0) >= c.maxUses ? 'esgotado'
  : 'ativo';
const STATE_LABEL: Record<State, { label: string; tone: 'green' | 'slate' | 'amber' | 'red' | 'blue' }> = {
  ativo: { label: 'Ativo', tone: 'green' }, pausado: { label: 'Pausado', tone: 'slate' }, agendado: { label: 'Agendado', tone: 'blue' },
  expirado: { label: 'Expirado', tone: 'red' }, esgotado: { label: 'Esgotado', tone: 'amber' },
};
const describe = (c: any) => (c.type === 'percentage' ? `${c.value}% de desconto${c.maxDiscount ? ` (até ${formatPrice(c.maxDiscount)})` : ''}` : `${formatPrice(c.value)} de desconto`);

export function Coupons() {
  const { settings } = useSettings();
  const { products } = useProducts() as any;
  const { items: coupons } = useCollection<any>('coupons');
  const { items: orders } = useCollection<any>('orders');
  const [form, setForm] = useState<any>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'todos' | State>('todos');
  const [menuId, setMenuId] = useState<string | null>(null);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  // Resultado real de cada cupom, calculado a partir dos pedidos que o usaram.
  const stats = useMemo(() => {
    const rules = { ...defaultPricingRules, ...(settings?.pricingRules || {}) };
    const fixedPct = calculateEffectiveFixedCostPct(rules as any);
    const byId: Record<string, any> = {};
    (products || []).forEach((p: any) => { byId[String(p.id)] = p; });
    const map: Record<string, { orders: number; paid: number; discount: number; revenue: number; net: number }> = {};
    orders.forEach((o: any) => {
      const code = String(o.coupon || o.shippingInfo?.coupon || '').toUpperCase();
      if (!code) return;
      const s = computeSale(o, byId, rules, fixedPct);
      if (!s) return;
      const m = (map[code] ||= { orders: 0, paid: 0, discount: 0, revenue: 0, net: 0 });
      m.orders++;
      if (s.paid) {
        m.paid++;
        m.discount += Number(o.couponDiscount ?? o.shippingInfo?.couponDiscount) || 0;
        m.revenue += s.total;
        m.net += s.net;
      }
    });
    return map;
  }, [orders, products, settings?.pricingRules]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { todos: coupons.length };
    coupons.forEach(x => { const s = stateOf(x); c[s] = (c[s] || 0) + 1; });
    return c;
  }, [coupons]);
  const usedList = Object.values(stats);
  const totalPaid = usedList.reduce((s, m) => s + m.paid, 0);
  const totalDiscount = usedList.reduce((s, m) => s + m.discount, 0);
  const totalNet = usedList.reduce((s, m) => s + m.net, 0);

  const term = q.trim().toLowerCase();
  const list = coupons
    .filter(c => !term || String(c.code).toLowerCase().includes(term))
    .filter(c => filter === 'todos' || stateOf(c) === filter)
    .sort((a, b) => String(a.code).localeCompare(String(b.code)));

  const save = async () => {
    const data = {
      code: String(form.code).toUpperCase().trim().replace(/\s+/g, ''),
      type: form.type,
      value: Number(form.value) || 0,
      active: !!form.active,
      minPurchase: Number(form.minPurchase) || 0,
      maxUses: Math.max(0, Math.floor(Number(form.maxUses) || 0)),
      expiresAt: form.expiresAt || '',
      startsAt: form.startsAt || '',
      maxDiscount: form.type === 'percentage' ? Math.max(0, Number(form.maxDiscount) || 0) : 0,
      onePerCustomer: !!form.onePerCustomer,
    };
    if (!data.code) return toast.error('O código do cupom é obrigatório.');
    if (!(data.value > 0)) return toast.error('Informe um valor de desconto maior que zero.');
    if (data.type === 'percentage' && data.value > 100) return toast.error('A porcentagem não pode passar de 100%.');
    if (data.type === 'fixed' && data.minPurchase > 0 && data.value > data.minPurchase) return toast.error('O desconto em reais não pode ser maior que o valor mínimo da compra.');
    if (data.startsAt && data.expiresAt && data.startsAt > data.expiresAt) return toast.error('A data de início não pode ser depois do fim.');
    if (coupons.some(c => c.id !== form.id && String(c.code).toUpperCase() === data.code)) return toast.error('Já existe outro cupom com esse código.');
    const label = data.type === 'percentage' ? data.value + '%' : 'R$ ' + data.value;
    try {
      if (form.id) {
        await updateDoc(doc(db, 'coupons', form.id), data);
        logAudit('Editou cupom', data.code, label);
        toast.success('Cupom atualizado!');
      } else {
        await addDoc(collection(db, 'coupons'), { ...data, usedCount: 0 });
        logAudit('Criou cupom', data.code, label);
        toast.success('Cupom criado!');
      }
      setForm(null);
    } catch (e: any) { toast.error('Erro ao salvar cupom: ' + (e.message || 'desconhecido')); }
  };

  const toggle = async (c: any) => {
    try { await updateDoc(doc(db, 'coupons', c.id), { active: !c.active }); toast.success(c.active ? 'Cupom pausado.' : 'Cupom ativado.'); logAudit(c.active ? 'Pausou cupom' : 'Ativou cupom', c.code); }
    catch (e: any) { toast.error('Erro: ' + e.message); }
  };

  const remove = async (c: any) => {
    const st = stats[String(c.code).toUpperCase()];
    const used = (c.usedCount || 0) > 0 || (st && st.orders > 0);
    const aviso = used ? `\n\nAtenção: este cupom já foi usado${st ? ` em ${st.orders} pedido(s)` : ''}. Os pedidos continuam, mas o resultado do cupom deixa de aparecer aqui. Se só quer parar de usar, prefira "Pausar".` : '';
    if (!(await confirmDialog(`Excluir o cupom ${c.code}?${aviso}`))) return;
    try { await deleteDoc(doc(db, 'coupons', c.id)); logAudit('Excluiu cupom', String(c.code)); toast.success('Cupom excluído.'); }
    catch (e: any) { toast.error('Erro ao excluir: ' + e.message); }
  };

  const copy = (c: any) => navigator.clipboard?.writeText(c.code).then(() => toast.success(`Código ${c.code} copiado.`)).catch(() => toast.error('Não foi possível copiar.'));
  const duplicate = (c: any) => setForm({ ...EMPTY, ...c, id: undefined, code: String(c.code) + '2', usedCount: undefined, active: false });

  const Chip = ({ id, label }: { id: 'todos' | State; label: string }) => (
    <button onClick={() => setFilter(id)} className={`px-4 py-2 rounded-full text-sm font-bold border whitespace-nowrap ${filter === id ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{label}{counts[id] ? ` (${counts[id]})` : ''}</button>
  );
  const menuBtn = 'w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2';

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Ticket} title="Cupons de Desconto" subtitle="Crie códigos de desconto e veja quanto cada um rendeu de verdade."
        actions={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Novo cupom</button>} />

      <StatGrid>
        <StatCard icon={CheckCircle2} tone="green" label="Cupons valendo" value={counts.ativo || 0} hint={`${coupons.length} cadastrado(s)`} />
        <StatCard icon={ShoppingBag} tone="blue" label="Vendas com cupom" value={totalPaid} hint="pagas" />
        <StatCard icon={Tag} tone="amber" label="Desconto dado" value={formatPrice(totalDiscount)} hint="em vendas pagas" />
        <StatCard icon={TrendingUp} tone={totalNet >= 0 ? 'green' : 'red'} label="Lucro líquido com cupom" value={formatPrice(totalNet)} hint="já descontado o cupom" />
      </StatGrid>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={inputCls + ' pl-9'} placeholder="Buscar cupom pelo código..." value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <Chip id="todos" label="Todos" /><Chip id="ativo" label="Ativos" /><Chip id="pausado" label="Pausados" /><Chip id="agendado" label="Agendados" /><Chip id="expirado" label="Expirados" /><Chip id="esgotado" label="Esgotados" />
      </div>

      {list.length === 0 ? (
        <EmptyState icon={Ticket} title={coupons.length ? 'Nenhum cupom nesta lista' : 'Nenhum cupom cadastrado'}
          text={coupons.length ? 'Troque o filtro ou a busca.' : 'Crie o primeiro cupom para oferecer desconto na loja e no PDV. Depois você vê aqui quanto ele vendeu e quanto sobrou de lucro.'}
          action={<button className={btnPrimary} onClick={() => setForm({ ...EMPTY })}><Plus size={18} /> Criar cupom</button>} />
      ) : (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {list.map(c => {
            const st = STATE_LABEL[stateOf(c)];
            const r = stats[String(c.code).toUpperCase()];
            return (
              <div key={c.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
                <div className="flex items-start gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="text-base font-black text-slate-900 tracking-wide truncate">{c.code}</p>
                    <p className="text-xs text-slate-500">{describe(c)}{c.minPurchase ? ` · mínimo ${formatPrice(c.minPurchase)}` : ''}</p>
                    <p className="text-[11px] text-slate-400">
                      {c.usedCount || 0}{c.maxUses ? `/${c.maxUses}` : ''} uso(s)
                      {c.startsAt ? ` · de ${fmtDate(c.startsAt)}` : ''}{c.expiresAt ? ` · até ${fmtDate(c.expiresAt)}` : ''}
                      {c.onePerCustomer ? ' · 1 por cliente' : ''}
                    </p>
                  </div>
                  <Pill tone={st.tone}>{st.label}</Pill>
                  <div className="relative shrink-0">
                    <button onClick={(e) => { e.stopPropagation(); setMenuId(menuId === c.id ? null : c.id); }} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500" aria-label="Mais ações"><MoreHorizontal size={18} /></button>
                    {menuId === c.id && (
                      <div className="absolute right-0 top-full mt-1 w-48 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 overflow-hidden" onClick={e => e.stopPropagation()}>
                        <button className={menuBtn} onClick={() => { setMenuId(null); setForm({ ...EMPTY, ...c }); }}><Edit2 size={14} /> Editar</button>
                        <button className={menuBtn} onClick={() => { setMenuId(null); copy(c); }}><Copy size={14} /> Copiar código</button>
                        <button className={menuBtn} onClick={() => { setMenuId(null); duplicate(c); }}><Files size={14} /> Duplicar</button>
                        <button className={menuBtn + ' !text-red-600'} onClick={() => { setMenuId(null); remove(c); }}><Trash2 size={14} /> Excluir</button>
                      </div>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 mt-3 text-center">
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Vendas pagas</p><p className="text-sm font-black">{r?.paid || 0}</p></div>
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Desconto dado</p><p className="text-sm font-black">{formatPrice(r?.discount || 0)}</p></div>
                  <div className="bg-slate-50 rounded-xl py-2"><p className="text-[10px] text-slate-500 font-semibold">Lucro líquido</p><p className={`text-sm font-black ${(r?.net || 0) < 0 ? 'text-red-600' : 'text-emerald-600'}`}>{formatPrice(r?.net || 0)}</p></div>
                </div>

                <div className="flex items-center gap-2 mt-3">
                  <button onClick={() => toggle(c)} role="switch" aria-checked={!!c.active} className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${c.active ? 'bg-emerald-500' : 'bg-slate-300'}`}>
                    <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full transition-transform ${c.active ? 'translate-x-5' : ''}`} />
                  </button>
                  <span className="text-xs font-semibold text-slate-600 flex-1">{c.active ? 'Cupom ligado' : 'Cupom pausado'}</span>
                  <button onClick={() => setForm({ ...EMPTY, ...c })} className="px-4 py-2 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold flex items-center gap-1.5"><Edit2 size={14} /> Editar</button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {form && (
        <Modal title={form.id ? 'Editar cupom' : 'Novo cupom'} onClose={() => setForm(null)}
          footer={<><button className={btnGhost} onClick={() => setForm(null)}>Cancelar</button><button className={btnPrimary} onClick={save}>{form.id ? 'Salvar' : 'Criar cupom'}</button></>}>
          <Field label="Código do cupom" hint="O cliente digita este código. Sem espaços (ex.: NATAL10)."><input className={inputCls + ' uppercase font-bold tracking-wide'} value={form.code} onChange={e => setForm({ ...form, code: e.target.value.toUpperCase() })} autoFocus /></Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Tipo de desconto">
              <select className={inputCls} value={form.type} onChange={e => setForm({ ...form, type: e.target.value })}>
                <option value="percentage">Porcentagem (%)</option><option value="fixed">Valor fixo (R$)</option>
              </select>
            </Field>
            <Field label={form.type === 'percentage' ? 'Porcentagem' : 'Valor em reais'}><input type="number" min={0} step="0.01" className={inputCls} value={form.value || ''} onChange={e => setForm({ ...form, value: e.target.value })} /></Field>
          </div>
          {form.type === 'percentage' && (
            <Field label="Desconto máximo (R$)" hint="Opcional. Ex.: 20% de desconto, no máximo R$ 30. Deixe vazio para não limitar."><input type="number" min={0} step="0.01" className={inputCls} value={form.maxDiscount || ''} onChange={e => setForm({ ...form, maxDiscount: e.target.value })} /></Field>
          )}
          <div className="grid grid-cols-2 gap-3">
            <Field label="Compra mínima (R$)" hint="Vazio = sem mínimo."><input type="number" min={0} step="0.01" className={inputCls} value={form.minPurchase || ''} onChange={e => setForm({ ...form, minPurchase: e.target.value })} /></Field>
            <Field label="Limite de usos" hint="Vazio = ilimitado."><input type="number" min={0} step="1" className={inputCls} value={form.maxUses || ''} onChange={e => setForm({ ...form, maxUses: e.target.value })} /></Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Vale a partir de" hint="Opcional."><input type="date" className={inputCls} value={form.startsAt || ''} onChange={e => setForm({ ...form, startsAt: e.target.value })} /></Field>
            <Field label="Vale até" hint="Opcional."><input type="date" className={inputCls} value={form.expiresAt || ''} onChange={e => setForm({ ...form, expiresAt: e.target.value })} /></Field>
          </div>
          <label className="flex items-start gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" className="accent-[var(--color-primary)] w-4 h-4 mt-0.5" checked={!!form.onePerCustomer} onChange={e => setForm({ ...form, onePerCustomer: e.target.checked })} />
            <span>Um uso por cliente <span className="block text-[11px] text-slate-400 font-normal">O mesmo e-mail ou telefone não consegue usar de novo.</span></span>
          </label>
          <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
            <input type="checkbox" className="accent-[var(--color-primary)] w-4 h-4" checked={!!form.active} onChange={e => setForm({ ...form, active: e.target.checked })} />
            Cupom ligado
          </label>
        </Modal>
      )}
    </div>
  );
}
