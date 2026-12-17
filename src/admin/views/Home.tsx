import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { collection, onSnapshot } from '../../lib/db';
import { subscribeShared } from '../hooks/sharedSnapshot';
import {
  Clock, Printer, PackageCheck, ChevronRight, ShoppingCart, ArrowDownRight,
  Package, Users, BookOpen, BarChart3, Wallet, ClipboardList, CheckCircle2, Circle
} from 'lucide-react';
import { db } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { useSettings } from '../../context/SettingsContext';
import { useProducts } from '../../context/ProductContext';
import { getPaymentStatus, getProductionStage, isPaidStatus, PaymentStatus, ProductionStage } from '../utils/orderStatus';

// "Início" screen of the panel, made to look like a store app on the phone:
// today's money, what needs attention, the latest orders and big shortcut buttons.

interface HomeOrder {
  id: string;
  customer: string;
  total: number;
  status: PaymentStatus;
  stage: ProductionStage;
  date: Date | null;
  paidDate: Date | null;
  deliveryDate: string;
}

interface HomeProps {
  permissions: Record<string, boolean> | null;
  onOpenExpense: () => void;
}

function toDate(value: any): Date | null {
  if (!value) return null;
  const d = value?.toDate ? value.toDate() : new Date(value);
  return isNaN(d.getTime()) ? null : d;
}

function sameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

const PAYMENT_PILL: Record<PaymentStatus, string> = {
  'Pendente': 'bg-amber-100 text-amber-800',
  'Pago': 'bg-emerald-100 text-emerald-800',
  'Enviado': 'bg-sky-100 text-sky-800',
  'Cancelado': 'bg-rose-100 text-rose-700',
  'Orçamento': 'bg-violet-100 text-violet-800',
};

const PAYMENT_LABEL: Record<PaymentStatus, string> = {
  'Pendente': 'Aguardando pagamento',
  'Pago': 'Pago',
  'Enviado': 'Pago e enviado',
  'Cancelado': 'Cancelado',
  'Orçamento': 'Orçamento',
};

export function Home({ permissions, onOpenExpense }: HomeProps) {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const [orders, setOrders] = useState<HomeOrder[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [contas, setContas] = useState<any[]>([]);
  const { products, isLoading: produtosCarregando } = useProducts();
  const [clientesTotal, setClientesTotal] = useState<number | null>(null);
  const [passosOff, setPassosOff] = useState(() => { try { return localStorage.getItem('inkys_primeiros_passos_off') === '1'; } catch { return false; } });
  useEffect(() => {
    if (!permissions?.customers) return;
    const unsub = subscribeShared('customers', (snap) => setClientesTotal(snap.docs.length), () => {});
    return () => unsub();
  }, [permissions?.customers]);

  const brandBg = settings?.headerColor || '#FACC15';
  const brandText = settings?.headerTextColor || '#111827';
  const storeName = settings?.storeName || 'Inkys';

  useEffect(() => {
    const unsubscribe = subscribeShared('orders', (snap) => {
      const list: HomeOrder[] = snap.docs.map(d => {
        const data = d.data();
        const date = toDate(data.date) || toDate(data.createdAt);
        return {
          id: d.id,
          customer: data.customer || 'Cliente',
          total: Number(data.total) || 0,
          status: getPaymentStatus(data.status),
          stage: getProductionStage(data),
          date,
          paidDate: toDate(data.paidAt) || date,
          deliveryDate: typeof data.deliveryDate === 'string' ? data.deliveryDate : '',
        };
      });
      list.sort((a, b) => (b.date?.getTime() || 0) - (a.date?.getTime() || 0));
      setOrders(list);
      setLoaded(true);
    }, (e) => {
      console.warn('Firestore snapshot warning:', e.message);
      setLoaded(true);
    });
    return () => unsubscribe();
  }, []);

  // Contas a pagar/receber (Caixa) para o aviso de vencimentos; só quem tem acesso ao financeiro vê.
  useEffect(() => {
    if (!permissions?.financial) return;
    const unsub = subscribeShared('finance_pending', (snap) => setContas(snap.docs.map(d => ({ id: d.id, ...d.data() }))), () => {});
    return () => unsub();
  }, [permissions?.financial]);
  // "Primeiros passos": só aparece enquanto falta algo e pode ser dispensado.
  const passos = [
    { titulo: 'Cadastrar o primeiro produto', ok: products.length > 0, path: '/admin/products', show: !!permissions?.products },
    { titulo: 'Cadastrar um cliente', ok: clientesTotal === null || clientesTotal > 0, path: '/admin/customers', show: !!permissions?.customers },
    { titulo: 'Fazer o primeiro pedido', ok: orders.length > 0, path: '/admin/pos', show: !!permissions?.pos },
  ].filter(p => p.show);
  const mostrarPassos = loaded && !produtosCarregando && !passosOff && passos.length > 0 && passos.some(p => !p.ok);
  const dispensarPassos = () => { try { localStorage.setItem('inkys_primeiros_passos_off', '1'); } catch { /* sem armazenamento */ } setPassosOff(true); };

  const hojeISO = new Date().toLocaleDateString('en-CA');
  const limite7 = new Date(Date.now() + 7 * 86400000).toLocaleDateString('en-CA');
  const abertas = contas.filter(c => !c.paid && c.dueDate);
  const vencidasPagar = abertas.filter(c => c.type === 'despesa' && c.dueDate < hojeISO);
  const vencidasReceber = abertas.filter(c => c.type === 'receita' && c.dueDate < hojeISO);
  const vencem7 = abertas.filter(c => c.type === 'despesa' && c.dueDate >= hojeISO && c.dueDate <= limite7);
  const somaC = (l: any[]) => l.reduce((n, c) => n + (Number(c.amount) || 0), 0);

  const stats = useMemo(() => {
    const now = new Date();
    let today = 0;
    let month = 0;
    let toReceiveCount = 0;
    let toReceiveValue = 0;
    let waitingArt = 0;
    let inProduction = 0;
    let ready = 0;

    for (const o of orders) {
      if (isPaidStatus(o.status) && o.paidDate) {
        if (sameDay(o.paidDate, now)) today += o.total;
        if (o.paidDate.getMonth() === now.getMonth() && o.paidDate.getFullYear() === now.getFullYear()) month += o.total;
      }
      if (o.status === 'Pendente') {
        toReceiveCount++;
        toReceiveValue += o.total;
      }
      if (o.status !== 'Cancelado' && o.status !== 'Orçamento') {
        if (o.stage === 'Aguardando Arte') waitingArt++;
        else if (o.stage === 'Em Produção' || o.stage === 'Acabamento') inProduction++;
        else if (o.stage === 'Pronto') ready++;
      }
    }
    return { today, month, toReceiveCount, toReceiveValue, waitingArt, inProduction, ready };
  }, [orders]);

  const recent = orders.filter(o => o.status !== 'Orçamento').slice(0, 6);
  const upcoming = orders.filter(o => o.status !== 'Orçamento' && o.status !== 'Cancelado' && o.stage !== 'Entregue').slice()
    .sort((a, b) => (a.deliveryDate && b.deliveryDate) ? a.deliveryDate.localeCompare(b.deliveryDate) : a.deliveryDate ? -1 : b.deliveryDate ? 1 : (a.date?.getTime() || 0) - (b.date?.getTime() || 0))
    .slice(0, 4);
  const quotesList = orders.filter(o => o.status === 'Orçamento').slice(0, 4);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Bom dia' : hour < 18 ? 'Boa tarde' : 'Boa noite';
  const monthName = new Date().toLocaleDateString('pt-BR', { month: 'long' });

  const shortcuts = [
    { label: 'Novo pedido', icon: ShoppingCart, onClick: () => navigate('/admin/pos'), show: permissions?.pos },
    { label: 'Lançar despesa', icon: ArrowDownRight, onClick: onOpenExpense, show: permissions?.financial || permissions?.accounting },
    { label: 'Produtos', icon: Package, onClick: () => navigate('/admin/products'), show: permissions?.products },
    { label: 'Clientes', icon: Users, onClick: () => navigate('/admin/customers'), show: permissions?.customers },
    { label: 'Contabilidade', icon: BookOpen, onClick: () => navigate('/admin/accounting'), show: permissions?.accounting },
    { label: 'Relatórios', icon: BarChart3, onClick: () => navigate('/admin/reports'), show: permissions?.overview },
  ].filter(s => s.show);

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-in fade-in duration-300">

      {/* Money card */}
      <section className="rounded-[2rem] p-5 sm:p-6 shadow-lg shadow-amber-500/20" style={{ backgroundColor: brandBg, color: brandText }}>
        <p className="text-sm font-semibold opacity-80">{greeting}, {storeName}</p>
        <p className="text-xs font-semibold opacity-70 mt-3">Recebido hoje</p>
        <p className="text-4xl font-black tracking-tight leading-tight">{loaded ? formatPrice(stats.today) : '...'}</p>
        <div className="mt-4 flex items-center gap-2 text-xs font-semibold">
          <Wallet size={14} className="opacity-70" />
          <span className="opacity-80">Em {monthName}: <strong>{formatPrice(stats.month)}</strong></span>
        </div>
      </section>

      {mostrarPassos && (
        <section className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-black text-slate-900">Primeiros passos</h3>
              <p className="text-xs text-slate-500">{passos.filter(p => p.ok).length} de {passos.length} feitos. Faça na ordem para começar a vender.</p>
            </div>
            <button type="button" onClick={dispensarPassos} className="text-xs font-bold text-slate-400 hover:text-slate-700 shrink-0">Dispensar</button>
          </div>
          <ul className="mt-3 space-y-2">
            {passos.map(p => (
              <li key={p.path}>
                <button type="button" onClick={() => navigate(p.path)} disabled={p.ok} className={`w-full flex items-center gap-3 text-left text-sm font-semibold rounded-2xl px-3 py-2.5 border transition-colors ${p.ok ? 'text-slate-400 border-transparent' : 'text-slate-800 border-slate-200 hover:bg-slate-50'}`}>
                  {p.ok ? <CheckCircle2 size={18} className="text-emerald-500 shrink-0" /> : <Circle size={18} className="text-slate-300 shrink-0" />}
                  <span className={p.ok ? 'line-through' : ''}>{p.titulo}</span>
                  {!p.ok && <ChevronRight size={16} className="ml-auto text-slate-400" />}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {permissions?.financial && (vencidasPagar.length + vencidasReceber.length + vencem7.length) > 0 && (
        <button onClick={() => navigate('/admin/cash')} className="w-full text-left bg-rose-50 border border-rose-200 rounded-3xl px-5 py-4 flex items-center gap-3 active:scale-[0.99] transition-transform">
          <span className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0"><Wallet size={18} /></span>
          <span className="flex-1 text-sm font-bold text-rose-800 leading-snug">
            {vencidasPagar.length > 0 && <span className="block">{vencidasPagar.length} conta(s) a pagar vencida(s): {formatPrice(somaC(vencidasPagar))}</span>}
            {vencem7.length > 0 && <span className="block">{vencem7.length} conta(s) a pagar vencem em até 7 dias: {formatPrice(somaC(vencem7))}</span>}
            {vencidasReceber.length > 0 && <span className="block">{vencidasReceber.length} conta(s) a receber vencida(s): {formatPrice(somaC(vencidasReceber))}</span>}
          </span>
          <ChevronRight size={18} className="text-rose-400 shrink-0" />
        </button>
      )}

      {/* What needs attention */}
      <section className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <button onClick={() => navigate('/admin/orders')} className="bg-white rounded-3xl p-4 text-left border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.98] transition-transform">
          <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-amber-50 text-amber-600"><Clock size={18} /></span>
          <p className="text-2xl font-black text-slate-900 mt-2">{stats.toReceiveCount}</p>
          <p className="text-xs font-semibold text-slate-500">A receber</p>
          {stats.toReceiveValue > 0 && <p className="text-[11px] font-bold text-amber-700 mt-0.5">{formatPrice(stats.toReceiveValue)}</p>}
        </button>
        <button onClick={() => navigate('/admin/production')} className="bg-white rounded-3xl p-4 text-left border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.98] transition-transform">
          <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-slate-100 text-slate-500"><Clock size={18} /></span>
          <p className="text-2xl font-black text-slate-900 mt-2">{stats.waitingArt}</p>
          <p className="text-xs font-semibold text-slate-500">Aguardando arte</p>
        </button>
        <button onClick={() => navigate('/admin/production')} className="bg-white rounded-3xl p-4 text-left border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.98] transition-transform">
          <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-blue-50 text-blue-600"><Printer size={18} /></span>
          <p className="text-2xl font-black text-slate-900 mt-2">{stats.inProduction}</p>
          <p className="text-xs font-semibold text-slate-500">Em produção</p>
        </button>
        <button onClick={() => navigate('/admin/production')} className="bg-white rounded-3xl p-4 text-left border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.98] transition-transform">
          <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-violet-50 text-violet-600"><PackageCheck size={18} /></span>
          <p className="text-2xl font-black text-slate-900 mt-2">{stats.ready}</p>
          <p className="text-xs font-semibold text-slate-500">Prontos</p>
        </button>
      </section>

      {/* Shortcuts */}
      {shortcuts.length > 0 && (
        <section className="grid grid-cols-3 sm:grid-cols-6 gap-3">
          {shortcuts.map(s => {
            const Icon = s.icon;
            return (
              <button key={s.label} onClick={s.onClick} className="flex flex-col items-center gap-2 py-3 rounded-3xl bg-white border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.97] transition-transform">
                <span className="w-11 h-11 rounded-2xl flex items-center justify-center" style={{ backgroundColor: brandBg, color: brandText }}>
                  <Icon size={20} />
                </span>
                <span className="text-[11px] font-bold text-slate-700 text-center leading-tight px-1">{s.label}</span>
              </button>
            );
          })}
        </section>
      )}

      {/* Próximas entregas e últimos orçamentos */}
      <section className="grid sm:grid-cols-2 gap-3">
        {([
          { title: 'Próximas entregas', icon: PackageCheck, list: upcoming, empty: 'Nenhuma entrega pendente', to: '/admin/production', sub: (o: HomeOrder) => o.deliveryDate ? `Entrega ${o.deliveryDate.split('-').reverse().slice(0, 2).join('/')} · ${o.stage}` : o.stage },
          { title: 'Últimos orçamentos', icon: ClipboardList, list: quotesList, empty: 'Nenhum orçamento pendente', to: '/admin/quotes', sub: (o: HomeOrder) => o.date ? o.date.toLocaleDateString('pt-BR') : '' },
        ]).map(card => {
          const CardIcon = card.icon;
          return (
            <div key={card.title} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] overflow-hidden">
              <div className="flex items-center gap-2 px-5 pt-4 pb-2"><CardIcon size={16} className="text-amber-500" /><h2 className="text-xs font-black uppercase tracking-wider text-slate-900">{card.title}</h2></div>
              {loaded && card.list.length === 0 ? (
                <p className="px-5 pb-6 pt-3 text-sm text-slate-400 text-center">{card.empty}</p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {card.list.map(o => (
                    <li key={o.id}><button onClick={() => navigate(card.to)} className="w-full flex items-center gap-3 px-5 py-3 text-left active:bg-slate-50">
                      <span className="flex-1 min-w-0"><span className="block text-sm font-bold text-slate-900 truncate">{o.customer}</span><span className="block text-[11px] text-slate-500 truncate">{card.sub(o)}</span></span>
                      <span className="text-sm font-black text-slate-900">{formatPrice(o.total)}</span>
                    </button></li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </section>

      {/* Latest orders */}
      <section className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] overflow-hidden">
        <div className="flex items-center justify-between px-5 pt-4 pb-2">
          <h2 className="text-base font-black text-slate-900">Últimos pedidos</h2>
          <button onClick={() => navigate('/admin/orders')} className="text-xs font-bold text-amber-700 flex items-center gap-0.5">
            Ver todos <ChevronRight size={14} />
          </button>
        </div>
        {loaded && recent.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-slate-500">Os pedidos da loja aparecem aqui assim que chegarem.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {recent.map(o => (
              <li key={o.id}>
                <button onClick={() => navigate('/admin/orders')} className="w-full flex items-center gap-3 px-5 py-3 text-left active:bg-slate-50">
                  <span className="w-10 h-10 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-sm font-black shrink-0">
                    {o.customer.trim().charAt(0).toUpperCase() || '?'}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block text-sm font-bold text-slate-900 truncate">{o.customer}</span>
                    <span className="block text-[11px] text-slate-500 font-medium truncate">
                      {o.id.length > 12 ? o.id.slice(0, 8) + '…' : o.id}
                      {o.date ? ` · ${o.date.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })}` : ''}
                    </span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="block text-sm font-black text-slate-900">{formatPrice(o.total)}</span>
                    <span className={`inline-block mt-0.5 text-[10px] font-bold px-2 py-0.5 rounded-full ${PAYMENT_PILL[o.status]}`}>
                      {PAYMENT_LABEL[o.status]}
                    </span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
