import { useEffect, useRef, useState } from 'react';
import { Bell, ClipboardList, PackageCheck, Boxes, Wallet, Clock } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useCollection } from '../hooks/useCollection';

/** Dois bipes curtos (sem arquivo de áudio). */
function beep() {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    [0, 0.22].forEach(t => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = 880;
      g.gain.setValueAtTime(0.0001, ctx.currentTime + t);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + t + 0.18);
      o.connect(g); g.connect(ctx.destination);
      o.start(ctx.currentTime + t); o.stop(ctx.currentTime + t + 0.2);
    });
    setTimeout(() => ctx.close(), 800);
  } catch { /* o navegador pode bloquear áudio antes do primeiro clique */ }
}

const todayStr = () => new Date().toISOString().slice(0, 10);

/** Sino do topo: junta o que precisa de atenção (pedidos, entregas, estoque e contas) em um só lugar. */
export function AlertsBell() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const { items: orders, loading: ordersLoading } = useCollection<any>('orders');
  const seenOrders = useRef<Set<string> | null>(null);
  const [notifPerm, setNotifPerm] = useState<string>(typeof Notification !== 'undefined' ? Notification.permission : 'denied');

  // Aviso de pedido novo (som + aviso na tela + notificação do navegador, com o painel aberto).
  useEffect(() => {
    if (ordersLoading) return;
    if (seenOrders.current === null) { seenOrders.current = new Set(orders.map(o => o.id)); return; }
    const fresh = orders.filter(o => !seenOrders.current!.has(o.id) && o.status === 'Pendente');
    orders.forEach(o => seenOrders.current!.add(o.id));
    if (fresh.length === 0) return;
    const label = fresh.length === 1
      ? `Novo pedido de ${fresh[0].customer || 'cliente'} (${fresh[0].id})`
      : `${fresh.length} novos pedidos`;
    toast.success(label, { duration: 8000, icon: '🛒' });
    beep();
    try {
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') new Notification('Inkys', { body: label });
    } catch { /* alguns celulares só aceitam notificação via service worker */ }
  }, [orders, ordersLoading]);
  const { items: materials } = useCollection<any>('materials');
  const { items: pending } = useCollection<any>('finance_pending');

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const today = todayStr();
  const active = orders.filter(o => !o.closedAt && o.status !== 'Cancelado' && o.status !== 'Orçamento');
  const waitingPay = active.filter(o => o.status === 'Pendente').length;
  const notDone = (o: any) => o.status !== 'Enviado' && o.productionStage !== 'Entregue';
  const late = active.filter(o => o.deliveryDate && o.deliveryDate < today && notDone(o)).length;
  const dueToday = active.filter(o => o.deliveryDate === today && notDone(o)).length;
  const lowStock = materials.filter(m => m.minStock !== '' && m.minStock != null && Number(m.stock) <= Number(m.minStock)).length;
  const overduePay = pending.filter(p => p.type === 'despesa' && !p.paid && p.dueDate && p.dueDate < today).length;

  const items = [
    { n: late, icon: Clock, tone: 'text-red-600 bg-red-50', text: `${late} entrega(s) atrasada(s)`, to: '/admin/orders' },
    { n: dueToday, icon: PackageCheck, tone: 'text-amber-600 bg-amber-50', text: `${dueToday} entrega(s) para hoje`, to: '/admin/orders' },
    { n: waitingPay, icon: ClipboardList, tone: 'text-blue-600 bg-blue-50', text: `${waitingPay} pedido(s) aguardando pagamento`, to: '/admin/orders' },
    { n: lowStock, icon: Boxes, tone: 'text-amber-600 bg-amber-50', text: `${lowStock} material(is) precisando de compra`, to: '/admin/materials' },
    { n: overduePay, icon: Wallet, tone: 'text-red-600 bg-red-50', text: `${overduePay} conta(s) a pagar vencida(s)`, to: '/admin/cash' },
  ].filter(i => i.n > 0);
  const total = items.reduce((s, i) => s + i.n, 0);

  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(o => !o)} className="relative p-2 rounded-xl hover:bg-black/10" aria-label="Alertas" title="Alertas">
        <Bell size={20} />
        {total > 0 && <span className="absolute top-0.5 right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-black flex items-center justify-center">{total > 99 ? '99+' : total}</span>}
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-2 w-72 bg-white text-slate-900 rounded-2xl border border-slate-200 shadow-xl z-50 overflow-hidden">
          <p className="px-4 pt-3 pb-2 text-xs font-black uppercase tracking-wider text-slate-500">Precisa de atenção</p>
          {notifPerm === 'default' && (
            <button
              onClick={async () => { try { setNotifPerm(await Notification.requestPermission()); } catch { /* ignora */ } }}
              className="mx-3 mb-2 w-[calc(100%-1.5rem)] text-left text-xs font-bold text-blue-700 bg-blue-50 rounded-xl px-3 py-2"
            >
              🔔 Ativar avisos de pedido novo no navegador
            </button>
          )}
          {items.length === 0 ? (
            <p className="px-4 pb-5 pt-2 text-sm text-slate-400 text-center">Tudo em dia por aqui.</p>
          ) : (
            <ul className="pb-2">
              {items.map(i => { const I = i.icon; return (
                <li key={i.text}><button onClick={() => { setOpen(false); navigate(i.to); }} className="w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-slate-50">
                  <span className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${i.tone}`}><I size={16} /></span>
                  <span className="text-sm font-semibold">{i.text}</span>
                </button></li>
              ); })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
