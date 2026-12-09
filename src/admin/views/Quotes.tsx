import React, { useEffect, useState } from 'react';
import { FileText, Search, Plus, CheckCircle2, Clock, DollarSign, MessageCircle, MoreHorizontal, Edit2, Copy, XCircle, RotateCcw, Trash2, AlertCircle, ExternalLink } from 'lucide-react';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { doc, updateDoc, deleteDoc } from '../../lib/db';
import { db } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { confirmDialog } from '../../lib/confirmDialog';
import { useSettings } from '../../context/SettingsContext';
import { subscribeShared } from '../hooks/sharedSnapshot';
import { PageHeader, StatCard, StatGrid, EmptyState, Pill } from '../components/ui';
import { Modal, inputCls, btnPrimary, btnGhost } from '../components/Modal';

export interface QuoteItem {
  id?: string;
  name: string;
  price: number;
  quantity: number;
  details?: any;
}

export interface Quote {
  id: string;
  customer: string;
  email?: string;
  phone?: string;
  cpfCnpj?: string;
  items: QuoteItem[];
  total: number;
  discount?: number;
  subtotal?: number;
  status: 'Orçamento' | 'Aprovado' | 'Recusado' | 'Expirado';
  notes?: string;
  validUntil?: string;
  createdAt?: any;
  sellerName?: string;
  /** Documento completo gravado no banco (usado para editar e duplicar no PDV). */
  raw?: any;
}

const DAY = 86400000;
const todayISO = () => new Date().toLocaleDateString('en-CA');
const createdMs = (q: Quote) => {
  const c: any = q.createdAt;
  if (!c) return 0;
  if (typeof c.seconds === 'number') return c.seconds * 1000;
  if (typeof c.toMillis === 'function') return c.toMillis();
  const t = Date.parse(c);
  return isNaN(t) ? 0 : t;
};
const fmtDate = (iso?: string) => (iso ? iso.split('-').reverse().join('/') : '');
const waNum = (phone?: string) => {
  const d = (phone || '').replace(/\D/g, '');
  return d ? (d.startsWith('55') || d.length > 11 ? d : '55' + d) : '';
};
const daysLeft = (q: Quote) => (q.validUntil ? Math.round((new Date(q.validUntil).getTime() - new Date(todayISO()).getTime()) / DAY) : null);
const isExpired = (q: Quote) => q.status === 'Orçamento' && daysLeft(q) !== null && (daysLeft(q) as number) < 0;

type Filter = 'abertos' | 'vencidos' | 'aprovados' | 'recusados' | 'todos';

export function Quotes() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<Filter>('abertos');
  const [selected, setSelected] = useState<Quote | null>(null);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!menuId) return;
    const close = () => setMenuId(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuId]);

  useEffect(() => {
    // Orçamentos ficam na coleção de pedidos (status "Orçamento"). Os já aprovados continuam aqui, marcados como "Aprovado".
    const unsubscribe = subscribeShared('orders', (snapshot) => {
      const list: Quote[] = [];
      snapshot.docs.forEach((docSnap: any) => {
        const data = docSnap.data();
        const isQuote = data.status === 'Orçamento' || data.status === 'Recusado' || data.status === 'Expirado' || data.isQuote;
        const converted = !!data.convertedFromQuote;
        if (!isQuote && !converted) return;
        list.push({
          id: docSnap.id,
          customer: data.customer || 'Cliente não identificado',
          email: data.email,
          phone: data.phone,
          cpfCnpj: data.cpfCnpj,
          items: data.items || [],
          total: data.total || 0,
          discount: data.discount || 0,
          subtotal: data.subtotal || data.total || 0,
          status: converted ? 'Aprovado' : (data.status || 'Orçamento'),
          notes: data.notes || '',
          validUntil: data.validUntil || '',
          createdAt: data.createdAt,
          sellerName: data.sellerName || '',
          raw: { id: docSnap.id, ...data },
        });
      });
      list.sort((a, b) => createdMs(b) - createdMs(a));
      setQuotes(list);
      setLoading(false);
    }, (err: any) => {
      console.error('Erro ao carregar orçamentos:', err);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const open = quotes.filter(q => q.status === 'Orçamento' && !isExpired(q));
  const expired = quotes.filter(isExpired);
  const approved = quotes.filter(q => q.status === 'Aprovado');
  const refused = quotes.filter(q => q.status === 'Recusado' || q.status === 'Expirado');
  const expiringSoon = open.filter(q => { const d = daysLeft(q); return d !== null && d <= 2; });
  const openValue = open.reduce((s, q) => s + (q.total || 0), 0);
  const decided = approved.length + refused.length + expired.length;
  const conversion = decided > 0 ? Math.round((approved.length / decided) * 100) : null;

  const term = search.trim().toLowerCase();
  const list = quotes
    .filter(q => !term || q.id.toLowerCase().includes(term) || q.customer.toLowerCase().includes(term) || (q.phone || '').includes(term))
    .filter(q =>
      filter === 'todos' ||
      (filter === 'abertos' && q.status === 'Orçamento' && !isExpired(q)) ||
      (filter === 'vencidos' && isExpired(q)) ||
      (filter === 'aprovados' && q.status === 'Aprovado') ||
      (filter === 'recusados' && (q.status === 'Recusado' || q.status === 'Expirado')));

  // Aprovar: vira pedido "a receber". A receita só entra na Contabilidade quando o pedido for pago.
  const approve = async (q: Quote) => {
    if (!(await confirmDialog(`Aprovar o orçamento #${q.id.slice(0, 8)} e enviar para Pedidos?\n\nEle entra como "a receber". A receita só é lançada quando o pagamento for registrado.`))) return;
    setBusy(true);
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'orders', q.id), {
        status: 'Pendente',
        isQuote: false,
        convertedFromQuote: true,
        approvedAt: now,
        updatedAt: now,
        notes: (q.notes ? q.notes + ' | ' : '') + 'Convertido de Orçamento em ' + new Date().toLocaleDateString('pt-BR'),
      });
      toast.success('Orçamento aprovado! Ele está em Pedidos, aguardando pagamento.');
      setSelected(null);
      navigate('/admin/orders');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao aprovar o orçamento.');
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (q: Quote, status: 'Orçamento' | 'Recusado') => {
    try {
      await updateDoc(doc(db, 'orders', q.id), { status, updatedAt: new Date().toISOString() });
      toast.success(status === 'Recusado' ? 'Orçamento marcado como recusado.' : 'Orçamento reaberto.');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao alterar o status.');
    }
  };

  const remove = async (q: Quote) => {
    if (!(await confirmDialog(`Excluir o orçamento #${q.id.slice(0, 8)} de ${q.customer}? Isso não pode ser desfeito.\n\nDica: se o cliente só recusou, use "Marcar como recusado" para guardar o histórico.`))) return;
    try {
      await deleteDoc(doc(db, 'orders', q.id));
      toast.success('Orçamento excluído.');
      if (selected?.id === q.id) setSelected(null);
    } catch (err) {
      console.error(err);
      toast.error('Erro ao excluir o orçamento.');
    }
  };

  const edit = (q: Quote) => navigate('/admin/pos', { state: { editOrder: q.raw } });
  const duplicate = (q: Quote) => navigate('/admin/pos', { state: { duplicateOrder: q.raw } });

  const sendWhatsApp = (q: Quote) => {
    const itemsText = q.items.map(item => {
      const d = item.details?.widthCm && item.details?.heightCm ? ` (${item.details.widthCm}x${item.details.heightCm}cm)` : '';
      return `• ${item.quantity}x ${item.name}${d} - ${formatPrice(item.price * item.quantity)}`;
    }).join('\n');
    const validade = q.validUntil ? `⏳ *Válido até:* ${fmtDate(q.validUntil)}\n\n` : '\n';
    const text =
      `*ORÇAMENTO #${q.id.slice(0, 8)} - ${settings.storeName || 'Inkys'}*\n\n` +
      `👤 *Cliente:* ${q.customer}\n` +
      `📋 *Itens:*\n${itemsText}\n\n` +
      `💰 *VALOR TOTAL:* ${formatPrice(q.total)}\n` +
      validade +
      `Para aprovar a produção, é só responder esta mensagem com "APROVADO"!`;
    const num = waNum(q.phone);
    if (num) window.open(`https://wa.me/${num}?text=${encodeURIComponent(text)}`, '_blank');
    else { navigator.clipboard?.writeText(text); toast.success('Sem telefone cadastrado: texto copiado. Cole no WhatsApp do cliente.'); }
  };

  const statusPill = (q: Quote) => {
    if (q.status === 'Aprovado') return <Pill tone="green">Aprovado</Pill>;
    if (q.status === 'Recusado') return <Pill tone="red">Recusado</Pill>;
    if (q.status === 'Expirado') return <Pill tone="slate">Expirado</Pill>;
    if (isExpired(q)) return <Pill tone="red">Vencido</Pill>;
    const d = daysLeft(q);
    if (d === null) return <Pill tone="amber">Em aberto</Pill>;
    if (d === 0) return <Pill tone="amber">Vence hoje</Pill>;
    return <Pill tone={d <= 2 ? 'amber' : 'blue'}>{`Vence em ${d} dia(s)`}</Pill>;
  };

  const Chip = ({ id, label, count }: { id: Filter; label: string; count?: number }) => (
    <button onClick={() => setFilter(id)} className={`px-4 py-2 rounded-full text-sm font-bold border whitespace-nowrap ${filter === id ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{label}{count ? ` (${count})` : ''}</button>
  );
  const menuBtn = 'w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 flex items-center gap-2';
  const newQuote = () => navigate('/admin/pos', { state: { isQuoteMode: true } });

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={FileText} title="Orçamentos" subtitle="Crie, envie ao cliente e transforme em pedido quando for aprovado."
        actions={<button className={btnPrimary} onClick={newQuote}><Plus size={18} /> Novo orçamento</button>} />

      <StatGrid>
        <StatCard icon={Clock} tone="amber" label="Em aberto" value={open.length} hint={expiringSoon.length ? `${expiringSoon.length} vencem em até 2 dias` : 'nenhum vence logo'} />
        <StatCard icon={DollarSign} tone="blue" label="Valor em aberto" value={formatPrice(openValue)} hint="ainda sem resposta" />
        <StatCard icon={CheckCircle2} tone="green" label="Viraram pedido" value={approved.length} hint={conversion !== null ? `${conversion}% dos decididos` : 'aparece ao aprovar o primeiro'} />
      </StatGrid>

      <div className="relative">
        <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
        <input className={inputCls + ' pl-9'} placeholder="Buscar por código, cliente ou telefone..." value={search} onChange={e => setSearch(e.target.value)} />
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <Chip id="abertos" label="Em aberto" count={open.length} />
        <Chip id="vencidos" label="Vencidos" count={expired.length} />
        <Chip id="aprovados" label="Aprovados" count={approved.length} />
        <Chip id="recusados" label="Recusados" count={refused.length} />
        <Chip id="todos" label="Todos" />
      </div>

      {loading ? (
        <p className="text-center text-sm text-slate-400 py-10">Carregando orçamentos...</p>
      ) : list.length === 0 ? (
        <EmptyState icon={FileText} title={quotes.length ? 'Nenhum orçamento nesta lista' : 'Nenhum orçamento ainda'}
          text={quotes.length ? 'Troque o filtro ou a busca para ver os outros.' : 'No PDV, monte o carrinho e toque em "Salvar como Orçamento". Ele aparece aqui com a validade.'}
          action={<button className={btnPrimary} onClick={newQuote}><Plus size={18} /> Criar orçamento</button>} />
      ) : (
        <div className="grid gap-2.5 lg:grid-cols-2">
          {list.map(q => {
            const canAct = q.status === 'Orçamento' || q.status === 'Expirado' || q.status === 'Recusado';
            return (
              <div key={q.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
                <div className="flex items-start gap-3">
                  <button onClick={() => setSelected(q)} className="flex-1 min-w-0 text-left">
                    <p className="font-black text-slate-900 truncate">{q.customer}</p>
                    <p className="text-[11px] text-slate-500 truncate">
                      #{q.id.slice(0, 8)}{createdMs(q) ? ` · ${new Date(createdMs(q)).toLocaleDateString('pt-BR')}` : ''} · {q.items.length} item(ns)
                    </p>
                    <p className="text-[11px] text-slate-400 truncate">{q.items.map(i => i.name).join(', ')}</p>
                  </button>
                  <div className="text-right shrink-0">
                    <p className="text-base font-black text-slate-900">{formatPrice(q.total)}</p>
                    <div className="mt-1">{statusPill(q)}</div>
                  </div>
                  <div className="relative shrink-0">
                    <button onClick={(e) => { e.stopPropagation(); setMenuId(menuId === q.id ? null : q.id); }} className="p-1.5 rounded-xl hover:bg-slate-100 text-slate-500" aria-label="Mais ações"><MoreHorizontal size={18} /></button>
                    {menuId === q.id && (
                      <div className="absolute right-0 top-full mt-1 w-52 bg-white border border-slate-200 rounded-2xl shadow-xl z-30 py-1 overflow-hidden" onClick={e => e.stopPropagation()}>
                        <button className={menuBtn} onClick={() => { setMenuId(null); setSelected(q); }}><FileText size={14} /> Ver detalhes</button>
                        {canAct && <button className={menuBtn} onClick={() => { setMenuId(null); edit(q); }}><Edit2 size={14} /> Editar no PDV</button>}
                        <button className={menuBtn} onClick={() => { setMenuId(null); duplicate(q); }}><Copy size={14} /> Duplicar</button>
                        {q.status === 'Orçamento' && <button className={menuBtn} onClick={() => { setMenuId(null); setStatus(q, 'Recusado'); }}><XCircle size={14} /> Marcar como recusado</button>}
                        {(q.status === 'Recusado' || q.status === 'Expirado') && <button className={menuBtn} onClick={() => { setMenuId(null); setStatus(q, 'Orçamento'); }}><RotateCcw size={14} /> Reabrir</button>}
                        {q.status !== 'Aprovado' && <button className={menuBtn + ' !text-red-600'} onClick={() => { setMenuId(null); remove(q); }}><Trash2 size={14} /> Excluir</button>}
                      </div>
                    )}
                  </div>
                </div>
                <div className="flex gap-2 mt-3">
                  {q.status === 'Aprovado' ? (
                    <button onClick={() => navigate('/admin/orders')} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-slate-100 text-slate-700 text-xs font-bold"><ExternalLink size={14} /> Ver em Pedidos</button>
                  ) : (
                    <>
                      <button onClick={() => approve(q)} disabled={busy} className="flex-1 flex items-center justify-center gap-1.5 py-2.5 rounded-2xl bg-emerald-600 text-white text-xs font-bold disabled:opacity-50"><CheckCircle2 size={14} /> Aprovar e virar pedido</button>
                      <button onClick={() => sendWhatsApp(q)} className="flex items-center justify-center gap-1.5 px-4 rounded-2xl bg-[#25D366]/10 text-[#128C4A] text-xs font-bold"><MessageCircle size={14} /> Enviar</button>
                      {<button onClick={() => remove(q)} title="Excluir orçamento" aria-label="Excluir orçamento" className="flex items-center justify-center px-3.5 rounded-2xl bg-red-50 text-red-600 hover:bg-red-100"><Trash2 size={16} /></button>}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {selected && (
        <Modal title={`Orçamento #${selected.id.slice(0, 8)}`} onClose={() => setSelected(null)}
          footer={selected.status === 'Aprovado'
            ? <button className={btnGhost} onClick={() => setSelected(null)}>Fechar</button>
            : <><button className={btnGhost + ' flex items-center gap-2'} onClick={() => sendWhatsApp(selected)}><MessageCircle size={15} /> Enviar no WhatsApp</button><button className={btnPrimary} disabled={busy} onClick={() => approve(selected)}><CheckCircle2 size={16} /> Aprovar e virar pedido</button></>}>
          <div className="bg-slate-50 p-3 rounded-2xl border border-slate-200/80 space-y-1.5 text-xs">
            <div className="flex justify-between"><span className="text-slate-500 font-bold">Cliente</span><strong>{selected.customer}</strong></div>
            <div className="flex justify-between"><span className="text-slate-500 font-bold">Telefone</span><strong>{selected.phone || 'Não informado'}</strong></div>
            <div className="flex justify-between"><span className="text-slate-500 font-bold">Válido até</span><strong>{selected.validUntil ? fmtDate(selected.validUntil) : 'Sem validade definida'}</strong></div>
            <div className="flex justify-between items-center"><span className="text-slate-500 font-bold">Situação</span>{statusPill(selected)}</div>
          </div>
          <div className="space-y-2">
            {selected.items.map((item, idx) => (
              <div key={idx} className="p-3 bg-slate-50 rounded-xl border border-slate-200 flex justify-between items-center text-xs">
                <div>
                  <strong className="text-slate-900 block font-bold">{item.quantity}x {item.name}</strong>
                  {item.details?.widthCm && <span className="text-[10px] text-slate-500 block">Dimensões: {item.details.widthCm}x{item.details.heightCm}cm ({item.details.areaM2}m²)</span>}
                </div>
                <strong className="font-black">{formatPrice(item.price * item.quantity)}</strong>
              </div>
            ))}
          </div>
          {selected.notes && <p className="text-xs text-slate-500 bg-amber-50/60 border border-amber-100 rounded-xl p-3 flex gap-2"><AlertCircle size={14} className="shrink-0 mt-0.5" />{selected.notes}</p>}
          <div className="pt-3 border-t border-slate-200 flex justify-between items-center">
            <span className="text-xs font-bold uppercase text-slate-500">Valor total</span>
            <strong className="text-2xl font-black text-emerald-600">{formatPrice(selected.total)}</strong>
          </div>
        </Modal>
      )}
    </div>
  );
}
