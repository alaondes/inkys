import { convertGoogleDriveUrl, smallImageUrl } from '../../lib/urlUtils';
import React, { useState, useEffect } from 'react';
import { Eye, Truck, CheckCircle, Clock, XCircle, Search, ExternalLink, FileText, Printer, User, Calendar, MapPin, Trash2, ClipboardList, MessageCircle, Download, Edit2, CreditCard, LayoutGrid, List, Archive, ArchiveRestore, MoreHorizontal } from 'lucide-react';
import { formatPrice } from '../../data/products';
import { db, auth } from '../../lib/banco';
import { collection, onSnapshot, query, orderBy, doc, updateDoc, setDoc, deleteDoc, deleteField } from '../../lib/db';
import { subscribeShared } from '../hooks/sharedSnapshot';
import toast from 'react-hot-toast';
import { toastEtapa } from '../utils/avisarEtapa';
import { useSettings } from '../../context/SettingsContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { syncOrderToAccounting } from '../utils/accountingSync';
import { moveOrderStock } from '../utils/materialStock';
import { logAudit } from '../utils/audit';
import { useProducts } from '../../context/ProductContext';
import { KanbanBoard } from '../components/KanbanBoard';
import {
  PaymentStatus, ProductionStage, PRODUCTION_STAGES, PRODUCTION_STAGE_LABELS,
  getPaymentStatus, getProductionStage, isPaidStatus, buildReceipt, removeOrderFromAccounting
} from '../utils/orderStatus';

type OrderStatus = PaymentStatus;

interface OrderItem {
  name: string;
  quantity: number;
  price: number;
  fileUrl?: string;
  image?: string;
  selectedColor?: string;
  selectedSize?: string;
  customText?: string;
  customMusic?: string;
  customImage?: string;
}

interface Order {
  id: string;
  customer: string;
  email?: string;
  phone?: string;
  date: string;
  total: number;
  status: OrderStatus;
  productionStage: ProductionStage;
  paidAt?: string;
  // Set when the order is "encerrado": it leaves the active list and the Kanban, but keeps counting as revenue.
  closedAt?: string;
  /** Já deu baixa no estoque dos materiais. */
  stockDeducted?: boolean;
  /** Data combinada de entrega (AAAA-MM-DD). */
  deliveryDate?: string;
  trackingCode?: string;
  items: OrderItem[];
  shippingInfo?: any;
  /** Observações que o cliente vê (recibo e WhatsApp). */
  notes?: string;
  /** Anotações só da equipe: nunca vão para o cliente. */
  internalNotes?: string;
  subtotal?: number;
  discount?: number;
  shippingMode?: string;
  shippingCost?: number;
  paymentPolicy?: string;
  paymentMethod?: string;
  paymentConditions?: string;
  installments?: number;
  downPayment?: number;
  doc?: string;
  receipt?: {
    date: string;
    items: Array<{ description: string; quantity: number; unitPrice: number }>;
    discount: number;
    total: number;
    notes: string;
    customerName: string;
    customerDoc: string;
  };
}

const statusConfig = {
  'Pendente': { icon: Clock, color: 'text-yellow-600', bg: 'bg-yellow-100' },
  'Pago': { icon: CheckCircle, color: 'text-blue-600', bg: 'bg-blue-100' },
  'Enviado': { icon: Truck, color: 'text-green-600', bg: 'bg-green-100' },
  'Cancelado': { icon: XCircle, color: 'text-red-600', bg: 'bg-red-100' },
  'Orçamento': { icon: ClipboardList, color: 'text-purple-600', bg: 'bg-purple-100' },
};

interface OrdersProps {
  initialMode?: 'kanban' | 'table';
}

export function Orders({ initialMode }: OrdersProps) {
  const { products: productsList } = useProducts() as any;
  const navigate = useNavigate();
  const location = useLocation();
  const [orders, setOrders] = useState<Order[]>([]);
  
  const getInitialViewMode = () => {
    if (initialMode) return initialMode;
    return location.pathname === '/admin/production' ? 'kanban' : 'table';
  };

  const [viewMode, setViewMode] = useState<'kanban' | 'table'>(getInitialViewMode);

  useEffect(() => {
    if (initialMode) {
      setViewMode(initialMode);
    } else if (location.pathname === '/admin/production') {
      setViewMode('kanban');
    } else if (location.pathname === '/admin/orders') {
      setViewMode('table');
    }
  }, [location.pathname, initialMode]);

  // The payment chips only exist in the list; the production board always shows every active order.
  useEffect(() => {
    if (viewMode === 'kanban') setStatusFilter('Todos');
  }, [viewMode]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'Todos' | 'Encerrados' | 'Atrasados'>('Todos');
  const [dateFilter, setDateFilter] = useState<'Todos' | 'Hoje' | 'EstaSemana' | 'EsteMes'>('Todos');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  // Atalho vindo do Caixa ("Receber"): abre direto o pedido.
  useEffect(() => {
    const id = (location.state as any)?.openOrderId;
    if (!id || orders.length === 0) return;
    const o = orders.find(x => x.id === id);
    if (o) { setSelectedOrder(o); window.history.replaceState({}, document.title); }
  }, [orders, location.state]);
  const [showReceiptPreview, setShowReceiptPreview] = useState(false);
  const { settings } = useSettings();

  const [localStatus, setLocalStatus] = useState<OrderStatus>('Pendente');
  const [localStage, setLocalStage] = useState<ProductionStage>('Aguardando Arte');
  const [localTracking, setLocalTracking] = useState('');
  const [localNotes, setLocalNotes] = useState('');
  const [localInternal, setLocalInternal] = useState('');
  const [localDelivery, setLocalDelivery] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isSyncingAccounting, setIsSyncingAccounting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [freteInput, setFreteInput] = useState('');
  const [freteBusy, setFreteBusy] = useState(false);
  const [pixInfo, setPixInfo] = useState<{ pixCode: string; pixQrCodeUrl: string; invoiceUrl: string; valor: number; parte: string } | null>(null);
  const [pixBusy, setPixBusy] = useState(false);
  const [comEntrada, setComEntrada] = useState(false);
  const [entradaInput, setEntradaInput] = useState('');
  const [cpfInput, setCpfInput] = useState('');

  // Gera (ou mostra de novo) o PIX do Asaas deste pedido; o pagamento cai sozinho pelo webhook.
  // parte: 'total' (tudo de uma vez), 'entrada' ou 'restante' (depois de a entrada estar paga).
  const gerarPix = async (parte: 'total' | 'entrada' | 'restante') => {
    if (!selectedOrder) return;
    const valorEntrada = Number(String(entradaInput).replace(',', '.'));
    if (parte === 'entrada' && (!Number.isFinite(valorEntrada) || valorEntrada <= 0)) { toast.error('Digite o valor da entrada.'); return; }
    setPixBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const r = await fetch('/api/orders/cobrar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ orderId: selectedOrder.id, parte, valor: valorEntrada, cpf: cpfInput }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || 'Não foi possível gerar o PIX.');
      setPixInfo({ pixCode: j.pixCode || '', pixQrCodeUrl: j.pixQrCodeUrl || '', invoiceUrl: j.invoiceUrl || '', valor: Number(j.valor) || 0, parte: j.parte || parte });
      if (parte === 'entrada') setSelectedOrder(prev => prev ? ({ ...prev, downPayment: Number(j.valor) || 0 }) as any : prev);
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível gerar o PIX.');
    } finally {
      setPixBusy(false);
    }
  };

  // Cobrar ou não o frete de um pedido que ainda não foi pago (o servidor refaz o total e a cobrança do Asaas).
  const aplicarFrete = async (modo: 'gratis' | 'pago') => {
    if (!selectedOrder) return;
    const valor = modo === 'gratis' ? 0 : Number(String(freteInput).replace(',', '.'));
    if (modo === 'pago' && (!Number.isFinite(valor) || valor <= 0)) { toast.error('Digite o valor do frete.'); return; }
    if (modo === 'gratis' && !window.confirm('Não cobrar o frete deste pedido?')) return;
    setFreteBusy(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      const r = await fetch('/api/orders/frete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
        body: JSON.stringify({ orderId: selectedOrder.id, modo, valor }),
      });
      const j: any = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j?.error || 'Não foi possível mudar o frete.');
      setSelectedOrder(prev => prev ? ({
        ...prev, total: j.total, shippingMode: j.modo, shippingCost: j.frete,
        shippingInfo: { ...(prev.shippingInfo || {}), mode: j.modo, cost: j.frete, shippingCost: j.frete },
      }) as any : prev);
      setFreteInput(j.frete ? String(j.frete).replace('.', ',') : '');
      setPixInfo(null); // o valor mudou: o PIX mostrado antes não vale mais
      toast.success(modo === 'gratis' ? 'Frete não será cobrado.' : 'Frete atualizado.');
    } catch (e: any) {
      toast.error(e?.message || 'Não foi possível mudar o frete.');
    } finally {
      setFreteBusy(false);
    }
  };

  useEffect(() => {
    if (selectedOrder) {
      const siF: any = selectedOrder.shippingInfo || {};
      const fAtual = Number(selectedOrder.shippingCost ?? siF.shippingCost ?? siF.cost ?? 0) || 0;
      setFreteInput(fAtual ? String(fAtual).replace('.', ',') : '');
      setPixInfo(null);
      setCpfInput('');
      const dp = Number(selectedOrder.downPayment) || 0;
      const tot = Number(selectedOrder.total) || 0;
      setComEntrada(dp > 0 && dp < tot);
      setEntradaInput(String(dp > 0 && dp < tot ? dp : Math.round(tot * 50) / 100).replace('.', ','));
      setLocalStatus(selectedOrder.status);
      setLocalStage(selectedOrder.productionStage);
      setLocalTracking(selectedOrder.trackingCode || '');
      setLocalNotes(selectedOrder.notes || '');
      setLocalInternal(selectedOrder.internalNotes || '');
      setLocalDelivery(selectedOrder.deliveryDate || '');
      setConfirmDelete(false);
    } else {
      setLocalStatus('Pendente');
      setLocalStage('Aguardando Arte');
      setLocalTracking('');
      setLocalNotes('');
      setLocalInternal('');
      setConfirmDelete(false);
    }
  }, [selectedOrder?.id]);

  useEffect(() => {
    // No orderBy here: Firestore drops every document that lacks the ordered field, and orders
    // created by the store checkout carry `createdAt` instead of `date`. Sorting happens below.
    const toJsDate = (v: any): Date | null => {
      if (!v) return null;
      const d = v?.toDate ? v.toDate() : new Date(v);
      return isNaN(d.getTime()) ? null : d;
    };
    const unsubscribe = subscribeShared('orders', (snapshot) => {
      const ordersData = snapshot.docs.map(doc => {
        const data = doc.data();
        const rawDate = toJsDate(data.date) || toJsDate(data.createdAt);
        let formattedDate = 'Data Indisponível';
        if (rawDate) {
          formattedDate = rawDate.toLocaleDateString('pt-BR', {
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
          });
        }
        return {
          id: doc.id,
          customer: data.customer || 'Cliente não identificado',
          email: data.email || data.shippingInfo?.email || data.celular || data.shippingInfo?.celular || '',
          phone: data.phone || data.celular || data.shippingInfo?.phone || data.shippingInfo?.celular || '',
          date: formattedDate,
          total: data.total || 0,
          status: getPaymentStatus(data.status),
          productionStage: getProductionStage(data),
          paidAt: data.paidAt,
          closedAt: data.closedAt || undefined,
          deliveryDate: data.deliveryDate || '',
          stockDeducted: !!data.stockDeducted,
          trackingCode: data.trackingCode,
          trackToken: data.trackToken,
          items: data.items || [],
          shippingInfo: data.shippingInfo || null,
          notes: data.notes || '',
          internalNotes: data.internalNotes || '',
          receipt: data.receipt || null,
          subtotal: data.subtotal,
          discount: data.discount,
          shippingMode: data.shippingMode,
          shippingCost: data.shippingCost,
          paymentPolicy: data.paymentPolicy,
          paymentMethod: data.paymentMethod,
          paymentConditions: data.paymentConditions,
          installments: data.installments,
          downPayment: data.downPayment,
          doc: data.doc || '',
          _rawDate: rawDate || new Date(0) // Internal use for filtering
        } as Order & { _rawDate: Date };
      });
      ordersData.sort((a, b) => b._rawDate.getTime() - a._rawDate.getTime());
      setOrders(ordersData);
      
      // Refresh the open order with its latest data. The functional update reads the CURRENT selection,
      // so a modal that was just closed (Encerrar, Salvar e Sair, X) is not reopened by a late snapshot.
      setSelectedOrder(prev => (prev ? ordersData.find(o => o.id === prev.id) ?? prev : null));
    }, (e) => { console.warn("Firestore snapshot warning:", e.message); });

    return () => unsubscribe();
  }, []);

  const [sortBy, setSortBy] = useState<'recentes' | 'antigos' | 'maior' | 'menor' | 'cliente' | 'entrega_prox' | 'entrega_dist'>('recentes');
  // Atrasado: tem data de entrega combinada já vencida e o pedido ainda não foi entregue, cancelado nem encerrado.
  const todayISO = new Date().toLocaleDateString('en-CA');
  const overdueDays = (o: Order): number => {
    if (o.closedAt || !o.deliveryDate || o.deliveryDate >= todayISO) return 0;
    if (o.status === 'Cancelado' || o.status === 'Orçamento' || o.productionStage === 'Entregue') return 0;
    return Math.max(1, Math.round((new Date(todayISO).getTime() - new Date(o.deliveryDate).getTime()) / 86400000));
  };
  const isOverdue = (o: Order) => overdueDays(o) > 0;

  const filteredOrders = orders.filter(o => {
    // Closed ("encerrados") orders only show in their own filter; everywhere else (list and Kanban) they are hidden.
    if (statusFilter === 'Encerrados' ? !o.closedAt : !!o.closedAt) return false;

    // Separate Orçamentos (Quotes) from active Production Orders by default
    if (statusFilter === 'Todos' && o.status === 'Orçamento') {
      return false;
    }

    const matchesSearch = o.id.toLowerCase().includes(search.toLowerCase()) || 
      o.customer.toLowerCase().includes(search.toLowerCase());
    
    const matchesStatus = statusFilter === 'Atrasados' ? isOverdue(o) : (statusFilter === 'Todos' || statusFilter === 'Encerrados' || o.status === statusFilter);

    let matchesDate = true;
    if (dateFilter !== 'Todos') {
      const orderDate = (o as any)._rawDate;
      const now = new Date();
      if (dateFilter === 'Hoje') {
        matchesDate = orderDate.toDateString() === now.toDateString();
      } else if (dateFilter === 'EstaSemana') {
        const firstDayOfWeek = new Date(now.setDate(now.getDate() - now.getDay()));
        matchesDate = orderDate >= firstDayOfWeek;
      } else if (dateFilter === 'EsteMes') {
        matchesDate = orderDate.getMonth() === now.getMonth() && orderDate.getFullYear() === now.getFullYear();
      }
    }

    return matchesSearch && matchesStatus && matchesDate;
  }).sort((a, b) => {
    if (sortBy === 'antigos') return (a as any)._rawDate.getTime() - (b as any)._rawDate.getTime();
    if (sortBy === 'maior') return (Number(b.total) || 0) - (Number(a.total) || 0);
    if (sortBy === 'menor') return (Number(a.total) || 0) - (Number(b.total) || 0);
    if (sortBy === 'entrega_prox' || sortBy === 'entrega_dist') {
      const da = a.deliveryDate || '', db_ = b.deliveryDate || '';
      if (!da && !db_) return 0;
      if (!da) return 1;
      if (!db_) return -1;
      return sortBy === 'entrega_prox' ? da.localeCompare(db_) : db_.localeCompare(da);
    }
    if (sortBy === 'cliente') return String(a.customer || '').localeCompare(String(b.customer || ''), 'pt-BR');
    return (b as any)._rawDate.getTime() - (a as any)._rawDate.getTime();
  });
  const pendingTotal = filteredOrders.filter(o => o.status === 'Pendente').reduce((n, o) => n + (Number(o.total) || 0), 0);

  // Romaneio: folha para imprimir com os pedidos da lista atual (separação / expedição).
  const handlePrintPicking = () => {
    if (filteredOrders.length === 0) { toast.error('Nenhum pedido para imprimir.'); return; }
    const esc = (v: any) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
    const rows = filteredOrders.map((o: any) => {
      const items = (o.items || []).map((i: any) => `<li>${esc(i.quantity)}x ${esc(i.name)}${i.customText ? ` <em>(${esc(i.customText)})</em>` : ''}</li>`).join('');
      const s = o.shippingInfo || {};
      const addr = [s.street || s.address, s.number, s.neighborhood, s.city && `${s.city}/${s.state || ''}`, s.zipCode].filter(Boolean).join(', ');
      return `<tr><td><b>${esc(o.id)}</b><br>${esc(o.status)}</td><td><b>${esc(o.customer)}</b><br>${esc(o.phone || s.phone || '')}<br>${esc(addr)}</td><td><ul>${items}</ul></td><td>${o.deliveryDate ? esc(String(o.deliveryDate).split('-').reverse().join('/')) : '-'}</td><td>☐</td></tr>`;
    }).join('');
    const w = window.open('', '_blank');
    if (!w) { toast.error('Libere pop-ups para imprimir.'); return; }
    w.document.write(`<html><head><title>Romaneio</title><style>body{font-family:sans-serif;font-size:12px;padding:16px}table{width:100%;border-collapse:collapse}th,td{border:1px solid #999;padding:6px;vertical-align:top;text-align:left}ul{margin:0;padding-left:16px}h1{font-size:16px}</style></head><body><h1>Romaneio · ${new Date().toLocaleDateString('pt-BR')} · ${filteredOrders.length} pedido(s)</h1><table><thead><tr><th>Pedido</th><th>Cliente / Entrega</th><th>Itens</th><th>Data</th><th>OK</th></tr></thead><tbody>${rows}</tbody></table><script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  };

  // Marca como "Enviado" todos os pedidos com status "Pago" da lista atual (respeita os filtros na tela).
  const [isBatchShipping, setIsBatchShipping] = useState(false);
  const handleBatchShip = async () => {
    const targets = filteredOrders.filter(o => o.status === 'Pago');
    if (targets.length === 0) { toast.error('Nenhum pedido "Pago" nesta lista.'); return; }
    if (!window.confirm('Marcar ' + targets.length + ' pedido(s) pago(s) como Enviado? Os clientes não recebem aviso por e-mail neste modo.')) return;
    setIsBatchShipping(true);
    let ok = 0;
    try {
      for (const o of targets) {
        try {
          await updateDoc(doc(db, 'orders', o.id), { status: 'Enviado', updatedAt: new Date().toISOString() });
          logAudit('Alterou pedido', o.id, 'status Pago → Enviado (em lote)');
          const trackToken = (o as any).trackToken;
          if (trackToken) {
            setDoc(doc(db, 'order_tracking', String(trackToken)), { status: 'Enviado', updatedAt: new Date().toISOString() }, { merge: true }).catch(() => {});
          }
          ok++;
        } catch (e) { console.warn('Falha ao enviar em lote', o.id, e); }
      }
      toast.success(ok + ' pedido(s) marcado(s) como Enviado.');
    } finally {
      setIsBatchShipping(false);
    }
  };

  const handleExportCSV = () => {
    if (filteredOrders.length === 0) { toast.error('Nenhum pedido para exportar.'); return; }
    
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "ID,Cliente,Data,Status,Total,Rastreio\n";

    filteredOrders.forEach(o => {
      const row = [
        o.id,
        `"${o.customer}"`,
        `"${o.date}"`,
        o.status,
        o.total,
        o.trackingCode || ''
      ].join(",");
      csvContent += row + "\n";
    });

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", "pedidos.csv");
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // A finished order can be closed so it leaves the active list and the Kanban.
  // Only `closedAt` changes: payment and production stage stay as they are, so Resumo and Contabilidade keep counting it.
  const canClose = (o: Order) =>
    !o.closedAt && (o.status === 'Cancelado' || (isPaidStatus(o.status) && o.productionStage === 'Entregue'));

  const handleSetClosed = async (closed: boolean) => {
    if (!selectedOrder) return;
    setIsSaving(true);
    try {
      await updateDoc(doc(db, 'orders', selectedOrder.id), {
        closedAt: closed ? new Date().toISOString() : deleteField(),
        updatedAt: new Date().toISOString()
      });
      toast.success(closed ? 'Pedido encerrado. Ele está no filtro "Encerrados".' : 'Pedido reaberto.');
      if (closed) setSelectedOrder(null);
    } catch (error) {
      console.error('Error closing order:', error);
      toast.error(closed ? 'Erro ao encerrar o pedido.' : 'Erro ao reabrir o pedido.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedOrder) return;
    try {
      await deleteDoc(doc(db, 'orders', selectedOrder.id));
      logAudit('Excluiu pedido', selectedOrder.id, `${selectedOrder.customer || ''} · ${formatPrice(selectedOrder.total || 0)}`);
      toast.success('Pedido excluído com sucesso!');
      setSelectedOrder(null);
      setConfirmDelete(false);
    } catch (error) {
      console.error('Error deleting order:', error);
      toast.error('Erro ao excluir o pedido');
    }
  };

  const handleSave = async (closeAfter: boolean = true) => {
    if (!selectedOrder) return;
    setIsSaving(true);
    try {
      const orderRef = doc(db, 'orders', selectedOrder.id);
      
      const wasPaid = isPaidStatus(selectedOrder.status);
      const nowPaid = isPaidStatus(localStatus);

      const updateData: any = {
        status: localStatus,
        productionStage: localStage,
        trackingCode: localTracking,
        notes: localNotes,
        internalNotes: localInternal,
        deliveryDate: localDelivery || '',
        updatedAt: new Date().toISOString()
      };

      // Se o status for alterado para "Pago" ou "Enviado", cria/atualiza o recibo automaticamente no pedido
      let paidAt = selectedOrder.paidAt;
      if (nowPaid) {
        updateData.receipt = buildReceipt(selectedOrder, localStatus);
        if (!paidAt) {
          paidAt = new Date().toISOString();
          updateData.paidAt = paidAt;
        }
      }

      await updateDoc(orderRef, updateData);
      if (localStage !== (selectedOrder as any).productionStage) {
        toastEtapa({ ...selectedOrder, status: localStatus, trackingCode: localTracking }, localStage, `Etapa: ${PRODUCTION_STAGE_LABELS[localStage as keyof typeof PRODUCTION_STAGE_LABELS] || localStage}`);
      }
      if (localStatus !== selectedOrder.status || localStage !== (selectedOrder as any).productionStage) {
        logAudit('Alterou pedido', selectedOrder.id, `status ${selectedOrder.status || '-'} → ${localStatus}; etapa → ${localStage}`);
      }

      // Mantém a página pública "Acompanhe seu pedido" em dia (só pedidos da loja têm link).
      const trackToken = (selectedOrder as any).trackToken;
      if (trackToken) {
        setDoc(doc(db, 'order_tracking', String(trackToken)), {
          status: localStatus,
          stage: localStage,
          trackingCode: localTracking || '',
          updatedAt: new Date().toISOString()
        }, { merge: true }).catch(e => console.warn('Tracking page not updated:', e?.message));
      }

      // Estoque de materiais: baixa quando o pedido é pago; devolve se deixou de estar pago
      if (nowPaid && !selectedOrder.stockDeducted) {
        moveOrderStock(selectedOrder, productsList, -1).then(n => { if (n > 0) toast.success('Estoque de materiais atualizado.'); }).catch(err => console.warn('Stock warning:', err));
      } else if (!nowPaid && selectedOrder.stockDeducted) {
        moveOrderStock(selectedOrder, productsList, 1).then(n => { if (n > 0) toast.success('Materiais devolvidos ao estoque.'); }).catch(err => console.warn('Stock warning:', err));
      }

      // Contabilidade: lança Receita + CPV quando o pedido está pago; retira se deixou de estar pago
      if (nowPaid) {
        syncOrderToAccounting({ ...selectedOrder, paidAt }).then(res => {
          if (res.success && !wasPaid) {
            toast.success("Contabilidade atualizada: Receita e CPV (Insumos) lançados!");
          }
        }).catch(err => console.warn("Accounting sync warning:", err));
      } else if (wasPaid) {
        removeOrderFromAccounting(selectedOrder.id)
          .then(() => toast.success("Receita deste pedido retirada da Contabilidade."))
          .catch(err => console.warn("Accounting removal warning:", err));
      }
      
      // Trigger status update email if status changed or if it is pending (reminder)
      // Também avisa quando o pedido já estava Enviado e o código de rastreio foi digitado agora.
      const codigoNovo = localStatus === 'Enviado' && localStatus === selectedOrder.status
        && !!localTracking.trim() && localTracking.trim() !== String((selectedOrder as any).trackingCode || '').trim();
      if (localStatus !== selectedOrder.status || localStatus === 'Pendente' || codigoNovo) {
        let statusKey = '';
        if (localStatus === 'Pago') statusKey = 'paid';
        else if (localStatus === 'Enviado') statusKey = 'shipped';
        else if (localStatus === 'Cancelado') statusKey = 'cancelled';
        else if (localStatus === 'Pendente') statusKey = 'pending';
        
        const customerEmail = selectedOrder.email || selectedOrder.shippingInfo?.email || '';
        
        if (statusKey && customerEmail) {
          // The server checks the login token and sends to the e-mail saved on the order.
          (async () => {
            const token = await auth.currentUser?.getIdToken();
            if (!token) return;
            await fetch('/api/email/status-update', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
              body: JSON.stringify({ orderId: selectedOrder.id, status: statusKey, trackingCode: localTracking })
            });
          })().catch(err => console.error("Error triggering status update email:", err));
        }
      }

      toast.success('Pedido salvo com sucesso!');
      if (nowPaid && !wasPaid) {
        toast.success('Recibo gerado e anexado ao pedido!');
      }
      if (closeAfter) {
        setSelectedOrder(null);
      } else {
        // Continua na tela: atualiza o pedido aberto para o próximo salvamento partir do estado novo.
        setSelectedOrder(prev => prev ? ({ ...prev, ...updateData, paidAt }) as any : prev);
      }
    } catch (error) {
      console.error('Error saving order:', error);
      toast.error('Erro ao salvar o pedido');
    } finally {
      setIsSaving(false);
    }
  };

  // Lança na Contabilidade todos os pedidos já pagos (útil para pedidos antigos que nunca entraram lá).
  // Os lançamentos têm código fixo por pedido, então rodar de novo não duplica valores.
  const handleSyncPaidOrders = async () => {
    const paidOrders = orders.filter(o => isPaidStatus(o.status));
    if (paidOrders.length === 0) {
      toast('Nenhum pedido pago para lançar.');
      return;
    }
    setIsSyncingAccounting(true);
    let ok = 0;
    for (const o of paidOrders) {
      const raw = (o as any)._rawDate as Date | undefined;
      const paidAt = o.paidAt || (raw && raw.getTime() > 0 ? raw.toISOString() : undefined);
      const res = await syncOrderToAccounting({ ...o, paidAt });
      if (res.success) ok++;
    }
    setIsSyncingAccounting(false);
    if (ok === paidOrders.length) {
      toast.success(`${ok} pedido(s) pago(s) conferido(s) na Contabilidade.`);
    } else {
      toast.error(`Só ${ok} de ${paidOrders.length} pedidos foram lançados. Verifique se o seu usuário tem acesso à Contabilidade.`);
    }
  };

  const handleDownloadPDF = async () => {
    if (!selectedOrder) return;
    const element = document.getElementById('printable-receipt-area');
    if (!element) {
      toast.error("Erro: Área de impressão não encontrada.");
      return;
    }
    
    // Temporarily set a fixed width to ensure the PDF layout is correctly proportioned
    const originalWidth = element.style.width;
    const originalMaxWidth = element.style.maxWidth;
    const originalHeight = element.style.height;
    
    element.style.width = '800px';
    element.style.minWidth = '800px';
    element.style.maxWidth = '800px';
    element.style.height = 'max-content';
    
    // If parent has overflow, it might clip. Temporarily change parent overflow
    const parent = element.parentElement;
    const originalParentOverflow = parent ? parent.style.overflow : '';
    if (parent) {
      parent.style.overflow = 'visible';
    }
    
    const loadingToast = toast.loading("Gerando PDF...");
    try {
      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = (html2pdfModule.default || html2pdfModule) as any;

      const opt = {
        margin:       10,
        filename:     `${selectedOrder.status === 'Orçamento' ? 'orcamento' : 'recibo'}-${selectedOrder.id}.pdf`,
        image:        { type: 'jpeg' as const, quality: 0.98 },
        html2canvas:  { scale: 2, useCORS: true, logging: true, windowWidth: 800, width: 800, scrollY: 0, scrollX: 0 },
        pagebreak:    { mode: ['avoid-all', 'css', 'legacy'] },
        jsPDF:        { unit: 'mm', format: 'a4', orientation: 'portrait' as const }
      };
      
      await html2pdf().from(element).set(opt).save();
      
      toast.success("PDF gerado com sucesso!", { id: loadingToast });
    } catch (e: any) {
      console.error("Failed to generate PDF", e);
      if (e.message && e.message.includes('Failed to fetch dynamically imported module')) {
        toast.error("Nova versão detectada. Atualizando a página...", { id: loadingToast });
        setTimeout(() => window.location.reload(), 1500);
      } else {
        toast.error(`Erro ao gerar PDF: ${e.message || 'Erro desconhecido'}`, { id: loadingToast });
      }
    } finally {
      element.style.width = originalWidth;
      element.style.maxWidth = originalMaxWidth;
      element.style.height = originalHeight;
      if (parent) {
        parent.style.overflow = originalParentOverflow;
      }
    }
  };

  const PAYMENT_LABEL: Record<OrderStatus, string> = {
    'Pendente': 'Aguardando pagamento',
    'Pago': 'Pago',
    'Enviado': 'Pago e enviado',
    'Cancelado': 'Cancelado',
    'Orçamento': 'Orçamento',
  };
  const STATUS_CHIPS: { value: OrderStatus | 'Todos' | 'Encerrados' | 'Atrasados'; label: string }[] = [
    { value: 'Todos', label: 'Todos' },
    { value: 'Atrasados', label: 'Atrasados' },
    { value: 'Pendente', label: 'A receber' },
    { value: 'Pago', label: 'Pagos' },
    { value: 'Enviado', label: 'Enviados' },
    { value: 'Orçamento', label: 'Orçamentos' },
    { value: 'Cancelado', label: 'Cancelados' },
    { value: 'Encerrados', label: 'Encerrados' },
  ];
  const countByStatus = (s: OrderStatus | 'Todos' | 'Encerrados' | 'Atrasados') => {
    if (s === 'Atrasados') return orders.filter(isOverdue).length;
    if (s === 'Encerrados') return orders.filter(o => !!o.closedAt).length;
    const open = orders.filter(o => !o.closedAt);
    return s === 'Todos' ? open.length : open.filter(o => o.status === s).length;
  };

  const openOrders = orders.filter(o => !o.closedAt);
  const sumTotal = (list: Order[]) => list.reduce((n, o) => n + (Number(o.total) || 0), 0);
  const todayStr = new Date().toDateString();
  const kpiReceber = openOrders.filter(o => o.status === 'Pendente');
  const kpiProducao = openOrders.filter(o => o.status === 'Pago' && ['Aguardando Arte', 'Em Produção', 'Acabamento'].includes(o.productionStage as string));
  const kpiProntos = openOrders.filter(o => o.status === 'Pago' && o.productionStage === 'Pronto');
  const kpiHoje = orders.filter(o => (o.status === 'Pago' || o.status === 'Enviado') && o.paidAt && new Date(o.paidAt).toDateString() === todayStr);
  const kpis = [
    { label: 'A receber', value: formatPrice(sumTotal(kpiReceber)), sub: kpiReceber.length + ' pedido(s)', tone: 'bg-amber-50 text-amber-800', filter: 'Pendente' as const },
    { label: 'Em produção', value: String(kpiProducao.length), sub: 'pagos, na fila', tone: 'bg-sky-50 text-sky-800', filter: 'Pago' as const },
    { label: 'Prontos p/ enviar', value: String(kpiProntos.length), sub: 'aguardando envio', tone: 'bg-violet-50 text-violet-800', filter: 'Pago' as const },
    { label: 'Recebido hoje', value: formatPrice(sumTotal(kpiHoje)), sub: kpiHoje.length + ' pedido(s)', tone: 'bg-emerald-50 text-emerald-800', filter: 'Pago' as const },
  ];
  const stageIdx = (o: Order) => Math.max(0, PRODUCTION_STAGES.indexOf(o.productionStage as any));
  const menuItem = 'w-full text-left px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-amber-50 disabled:opacity-50';

  return (
    <div className="space-y-4 lg:space-y-6">
      <div className={`${viewMode === 'kanban' ? 'hidden' : 'hidden lg:grid'} grid-cols-4 gap-3`}>
        {kpis.map(k => (
          <button key={k.label} onClick={() => { setViewMode('table'); setStatusFilter(k.filter); }} className="text-left bg-white border border-slate-200/80 rounded-2xl p-4 hover:shadow-md hover:-translate-y-0.5 transition-all">
            <span className={`inline-block text-[11px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${k.tone}`}>{k.label}</span>
            <span className="block text-2xl font-black text-slate-900 mt-2">{k.value}</span>
            <span className="block text-xs text-slate-500 font-medium">{k.sub}</span>
          </button>
        ))}
      </div>
      <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-3 lg:gap-4">
        <div className="hidden lg:block">
          <h2 className="text-2xl font-black uppercase tracking-tight text-slate-900">
            {viewMode === 'kanban' ? 'Fila de Produção' : 'Pedidos Ativos & Vendas'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5 font-medium">
            {viewMode === 'kanban' 
              ? 'Mova os pedidos pagos pelas etapas. O cliente vê o andamento na página de acompanhamento.'
              : 'Gerencie todos os pedidos de venda, consulte status e emita recibos de faturamento.'}
          </p>
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto justify-between lg:justify-end">
          {/* View Mode Switcher (the phone has its own Pedidos and Produção tabs) */}
          <div className="hidden lg:flex p-1 bg-slate-200/80 rounded-2xl border border-slate-300/80">
            <button
              onClick={() => setViewMode('kanban')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                viewMode === 'kanban' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid size={15} /> Quadro de produção
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all ${
                viewMode === 'table' ? 'bg-white text-blue-600 shadow-sm' : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List size={15} /> Lista
            </button>
          </div>

          <div className="relative ml-auto">
            <button onClick={() => setMoreOpen(v => !v)} className="text-xs font-black uppercase tracking-wider bg-white hover:bg-slate-50 text-slate-800 border border-slate-200 px-4 py-2.5 rounded-2xl transition-colors flex items-center gap-1.5">
              <MoreHorizontal size={16} /> Mais ações
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 top-full mt-2 w-64 bg-white border border-slate-200 rounded-2xl shadow-xl z-40 py-1.5 overflow-hidden">
                  <button className={menuItem} onClick={() => { setMoreOpen(false); navigate('/admin/quotes'); }}>Ver orçamentos</button>
                  <button className={menuItem} onClick={() => { setMoreOpen(false); handleExportCSV(); }}>Exportar lista (CSV)</button>
                  <button className={menuItem} onClick={() => { setMoreOpen(false); handlePrintPicking(); }}>Romaneio (imprimir)</button>
                  <p className="px-4 pt-3 pb-1 text-[10px] font-black uppercase tracking-wider text-slate-400 border-t border-slate-100 mt-1">Ações em lote (alteram vários pedidos)</p>
                  <button className={menuItem} disabled={isSyncingAccounting} onClick={() => { setMoreOpen(false); handleSyncPaidOrders(); }}>Pagos → Contabilidade</button>
                  <button className={menuItem} disabled={isBatchShipping} onClick={() => { setMoreOpen(false); handleBatchShip(); }}>Pagos → Enviados</button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="flex gap-2">
          <div className="flex items-center gap-2.5 flex-1 bg-white border border-slate-200/80 rounded-2xl px-3.5 py-3">
            <Search className="text-slate-400 shrink-0" size={18} />
            <input
              type="text"
              placeholder="Buscar pedido ou cliente"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="bg-transparent border-none outline-none text-slate-900 text-sm font-semibold w-full placeholder-slate-400"
            />
          </div>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as any)}
            className="bg-white border border-slate-200/80 rounded-2xl px-3 text-xs font-bold text-slate-700 outline-none focus:border-blue-600 w-32 lg:w-40"
            aria-label="Filtrar por data"
          >
            <option value="Todos">Qualquer data</option>
            <option value="Hoje">Hoje</option>
            <option value="EstaSemana">Esta semana</option>
            <option value="EsteMes">Este mês</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as any)}
            className="bg-white border border-slate-200/80 rounded-2xl px-3 text-xs font-bold text-slate-700 outline-none focus:border-blue-600 w-32 lg:w-40"
            aria-label="Ordenar pedidos"
          >
            <option value="recentes">Mais recentes</option>
            <option value="antigos">Mais antigos</option>
            <option value="entrega_prox">Entrega mais próxima</option>
            <option value="entrega_dist">Entrega mais distante</option>
            <option value="maior">Maior valor</option>
            <option value="menor">Menor valor</option>
            <option value="cliente">Cliente (A-Z)</option>
          </select>
        </div>
        {viewMode === 'table' && (
          <p className="text-xs font-semibold text-slate-500 px-1">
            {filteredOrders.length} pedido(s) · a receber nesta lista: <b className="text-amber-700">{formatPrice(pendingTotal)}</b>
          </p>
        )}

        {viewMode === 'table' && (
          <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] -mx-4 px-4 lg:mx-0 lg:px-0">
            {STATUS_CHIPS.filter(chip => chip.value !== 'Atrasados' || countByStatus('Atrasados') > 0 || statusFilter === 'Atrasados').map(chip => {
              const active = statusFilter === chip.value;
              const late = chip.value === 'Atrasados';
              return (
                <button
                  key={chip.value}
                  onClick={() => setStatusFilter(chip.value)}
                  className={`shrink-0 flex items-center gap-1.5 pl-3.5 pr-2 py-2 rounded-full text-xs font-bold border transition-colors ${
                    active ? (late ? 'bg-rose-500 text-white border-rose-500 shadow-sm' : 'bg-amber-400 text-slate-900 border-amber-400 shadow-sm') : (late ? 'bg-rose-50 text-rose-700 border-rose-200' : 'bg-white text-slate-700 border-amber-100')
                  }`}
                >
                  {chip.label}
                  <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black flex items-center justify-center ${active ? 'bg-white/40 text-slate-900' : 'bg-amber-50 text-amber-800'}`}>
                    {countByStatus(chip.value)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {viewMode === 'kanban' ? (
        <KanbanBoard orders={filteredOrders} onOpenOrder={(o) => setSelectedOrder(o)} />
      ) : (
      <>
      {/* Phone: one card per order */}
      <div className="lg:hidden space-y-2.5">
        {filteredOrders.map(order => (
          <button
            key={order.id}
            onClick={() => setSelectedOrder(order)}
            className="w-full bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4 text-left active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-base font-black shrink-0">
                {(order.customer || '?').trim().charAt(0).toUpperCase() || '?'}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-900 truncate">{order.customer || 'Cliente'}</span>
                <span className="block text-[11px] text-slate-500 font-medium truncate">
                  {order.id.length > 12 ? order.id.slice(0, 8) + '…' : order.id} · {order.date}
                </span>
              </span>
              <span className="text-base font-black text-slate-900 shrink-0">{formatPrice(order.total)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-3 pl-14">
              <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${statusConfig[order.status].bg} ${statusConfig[order.status].color}`}>
                {PAYMENT_LABEL[order.status]}
              </span>
              {isOverdue(order) && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">Atrasado {overdueDays(order)} dia(s)</span>
              )}
              {order.status !== 'Cancelado' && order.status !== 'Orçamento' && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold bg-slate-100 text-slate-600">
                  <Printer size={11} /> {PRODUCTION_STAGE_LABELS[order.productionStage] || order.productionStage}
                </span>
              )}
              {order.items?.length > 0 && (
                <span className="text-[11px] text-slate-400 font-medium">
                  {order.items.reduce((n, i) => n + (Number(i.quantity) || 0), 0)} item(ns)
                </span>
              )}
            </div>
          </button>
        ))}
        {filteredOrders.length === 0 && (
          <p className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-8 text-center text-slate-400 text-sm">Nenhum pedido encontrado.</p>
        )}
      </div>

      {/* Computer: cards */}
      <div className="hidden lg:block space-y-2">
        {filteredOrders.map(order => {
          const StatusIcon = statusConfig[order.status].icon;
          const active = selectedOrder?.id === order.id;
          const showProg = order.status !== 'Cancelado' && order.status !== 'Orçamento';
          return (
            <button key={order.id} onClick={() => setSelectedOrder(order)} className={`w-full grid grid-cols-[48px_1.4fr_1fr_1.2fr_120px] items-center gap-4 bg-white rounded-2xl border p-3.5 text-left hover:shadow-md transition-all ${active ? 'border-amber-400 ring-2 ring-amber-200' : 'border-slate-200/80'}`}>
              <span className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-lg font-black">{(order.customer || '?').trim().charAt(0).toUpperCase() || '?'}</span>
              <span className="min-w-0">
                <span className="block text-sm font-bold text-slate-900 truncate">{order.customer || 'Cliente'}</span>
                <span className="block text-xs text-slate-500 font-mono truncate">{order.id.length > 14 ? order.id.slice(0, 10) + '…' : order.id} · {order.date}</span>
              </span>
              <span className="flex flex-wrap items-center gap-1.5">
                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold ${statusConfig[order.status].bg} ${statusConfig[order.status].color}`}>
                  <StatusIcon size={12} /> {order.status}
                </span>
                {isOverdue(order) && (
                  <span className="text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full text-[10px] font-bold">Atrasado {overdueDays(order)} dia(s)</span>
                )}
                {(order.receipt || order.status === 'Pago' || order.status === 'Enviado') && (
                  <span className="text-green-700 bg-green-50 px-1.5 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-0.5"><FileText size={10} /> Recibo</span>
                )}
              </span>
              <span>
                {showProg ? (
                  <>
                    <span className="flex gap-1">
                      {PRODUCTION_STAGES.map((st, i) => (
                        <span key={st} className={`h-1.5 flex-1 rounded-full ${i <= stageIdx(order) ? 'bg-amber-400' : 'bg-slate-200'}`} />
                      ))}
                    </span>
                    <span className="block text-[11px] text-slate-500 font-semibold mt-1">{PRODUCTION_STAGE_LABELS[order.productionStage] || order.productionStage}</span>
                  </>
                ) : <span className="text-xs text-slate-400">—</span>}
              </span>
              <span className="text-right text-base font-black text-slate-900">{formatPrice(order.total)}</span>
            </button>
          );
        })}
        {filteredOrders.length === 0 && (
          <p className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-slate-400 text-sm">Nenhum pedido encontrado.</p>
        )}
      </div>
      </>
      )}

      {/* Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4 lg:items-stretch lg:justify-end lg:p-0" onClick={(e) => { if (e.target === e.currentTarget) setSelectedOrder(null); }}>
          <div className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 relative border border-gray-200 shadow-xl flex flex-col max-h-[92dvh] sm:max-h-[90vh] lg:max-w-xl lg:max-h-none lg:h-full lg:rounded-none lg:rounded-l-3xl">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100 shrink-0">
              <h3 className="text-lg font-bold uppercase tracking-wider flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-gray-800">
                PEDIDO 
                <span className="bg-gray-100 text-gray-600 px-3 py-1 rounded-md text-sm tracking-widest font-mono border border-gray-200">
                  {selectedOrder.id}
                </span>
              </h3>
              <button onClick={() => setSelectedOrder(null)} className="text-gray-400 hover:text-gray-900"><XCircle size={24} /></button>
            </div>
            
            {selectedOrder.status !== 'Cancelado' && selectedOrder.status !== 'Orçamento' && (
              <div className="mb-5 shrink-0">
                <div className="flex gap-1.5">
                  {PRODUCTION_STAGES.map((st, i) => (
                    <span key={st} className={`h-2 flex-1 rounded-full transition-colors ${i <= Math.max(0, PRODUCTION_STAGES.indexOf(localStage as any)) ? 'bg-amber-400' : 'bg-slate-200'}`} />
                  ))}
                </div>
                <p className="text-xs font-bold text-slate-600 mt-1.5">{PRODUCTION_STAGE_LABELS[localStage] || localStage}</p>
              </div>
            )}
            <div className="flex-1 overflow-y-auto space-y-6 pr-2 text-gray-900">
              <div className="grid grid-cols-1 gap-4">
                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                  <div className="flex items-center gap-2 mb-3">
                    <User className="text-gray-400" size={16} />
                    <p className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Cliente</p>
                  </div>
                  <p className="text-sm font-bold text-gray-900 mb-2">{selectedOrder.customer}</p>
                  <div className="space-y-1">
                    <p className="text-xs text-gray-600"><span className="font-semibold text-gray-700">Email:</span> {selectedOrder.email || <span className="text-gray-400 italic">Não informado</span>}</p>
                    <p className="text-xs text-gray-600"><span className="font-semibold text-gray-700">Celular:</span> {selectedOrder.phone || <span className="text-gray-400 italic">Não informado</span>}</p>
                    <p className="text-xs text-gray-600"><span className="font-semibold text-gray-700">Pedido feito em:</span> {selectedOrder.date}</p>
                  </div>
                </div>
                
              </div>

              {selectedOrder.shippingInfo && (() => {
                const si = selectedOrder.shippingInfo || {};
                const mode = selectedOrder.shippingMode || si.mode || si.shippingMode || '';
                const isPickup = mode === 'retirada';
                const isFree = mode === 'gratis';
                const hasAddress = !!(si.street || si.address);
                // O valor do frete fica no resumo abaixo; aqui só o tipo de envio, quando há frete pago.
                const freteLabel = isPickup || isFree ? null : (si.shippingType === 'sedex' ? 'Sedex' : si.shippingType ? 'PAC' : 'Frete');
                return (
                  <div className="bg-white p-5 rounded-xl border border-gray-200 shadow-sm relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-1 h-full bg-[var(--color-primary)]"></div>
                    <div className="flex items-center gap-2 mb-3">
                      <MapPin className="text-[var(--color-primary)]" size={18} />
                      <p className="text-xs uppercase font-bold text-gray-700 tracking-wider">{isPickup ? 'Retirada' : 'Entrega'}</p>
                    </div>
                    <div className="text-sm text-gray-700 space-y-1.5 pl-1">
                      {si.street ? (
                        <>
                          <p className="font-medium text-gray-900 text-base">{si.street}, {si.number}{si.complement ? ' - ' + si.complement : ''}</p>
                          <p>{si.neighborhood} - {si.city} / {si.state}</p>
                          <p className="text-gray-500 pt-1">CEP: <span className="font-medium text-gray-700">{si.zipCode}</span></p>
                        </>
                      ) : si.address ? (
                        <p className="whitespace-pre-line leading-relaxed text-gray-800">{si.address}</p>
                      ) : !isPickup ? (
                        <p className="text-gray-400 italic">Endereço não informado</p>
                      ) : null}
                      <div className={((hasAddress || si.cpf) && (si.cpf || freteLabel) ? 'mt-3 pt-3 border-t border-gray-100 ' : '') + 'grid grid-cols-1 sm:grid-cols-2 gap-3'}>
                        {si.cpf && (
                          <div>
                            <p className="text-[10px] uppercase text-gray-400 font-bold mb-0.5">CPF / CNPJ</p>
                            <p className="font-medium">{si.cpf}</p>
                          </div>
                        )}
                        {freteLabel && (
                          <div>
                            <p className="text-[10px] uppercase text-gray-400 font-bold mb-0.5">Envio</p>
                            <p className="font-bold text-[var(--color-primary)]">{freteLabel}</p>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-3 border-t border-gray-100 pt-4">
                <p className="text-[10px] uppercase font-bold text-gray-500">Itens do Pedido</p>
                {selectedOrder.items.map((item, i) => (
                  <div key={i} className="flex flex-col gap-2 bg-gray-50 p-4 rounded-xl border border-gray-200">
                    <div className="flex justify-between items-start">
                      <div className="flex gap-3 items-start">
                        {item.image && (
                          <div className="w-12 h-12 rounded-md overflow-hidden bg-white border border-gray-200 shrink-0">
                            <img src={smallImageUrl(item.image)} alt={item.name} className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                          </div>
                        )}
                        <div className="flex flex-col">
                          <div className="flex items-center gap-2">
                            <span className="bg-white border border-gray-200 text-xs px-2 py-0.5 rounded-md font-bold text-gray-700 shadow-sm">{item.quantity}x</span>
                            <span className="text-sm font-bold text-gray-900 leading-tight">{item.name}</span>
                          </div>
                          {item.selectedColor && (
                            <span className="text-xs text-gray-500 mt-1">Cor: <span className="font-semibold text-gray-700">{item.selectedColor}</span></span>
                          )}
                          {item.selectedSize && (
                            <span className="text-xs text-gray-500 mt-1">Tamanho: <span className="font-semibold text-gray-700">{item.selectedSize}</span></span>
                          )}
                        </div>
                      </div>
                      <span className="font-bold text-sm text-[var(--color-primary)]">{formatPrice(item.price * item.quantity)}</span>
                    </div>
                    
                    {/* Exibição das Personalizações */}
                    {(item.customText || item.customMusic || item.fileUrl || item.customImage) && (
                      <div className="mt-2 pl-[4.5rem] space-y-2">
                        {item.customText && (
                          <div className="flex items-start gap-2 text-xs">
                            <span className="text-gray-400 mt-0.5">💬</span>
                            <div>
                              <span className="text-gray-500 font-medium">Texto/Nome:</span>
                              <p className="text-gray-800 font-semibold whitespace-pre-line break-words">{item.customText}</p>
                            </div>
                          </div>
                        )}
                        {item.customMusic && (
                          <div className="flex items-start gap-2 text-xs">
                            <span className="text-gray-400 mt-0.5">🎵</span>
                            <div>
                              <span className="text-gray-500 font-medium">Link Spotify:</span>
                              <a href={item.customMusic} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:text-blue-800 underline block truncate max-w-[200px] sm:max-w-xs">
                                {item.customMusic}
                              </a>
                            </div>
                          </div>
                        )}
                        {item.customImage && (
                          <div className="flex items-start gap-2 text-xs">
                            <span className="text-gray-400 mt-0.5">🖼️</span>
                            <div>
                              <span className="text-gray-500 font-medium">Foto Personalizada:</span>
                              <div className="mt-1">
                                <a href={item.customImage} download={`arte-${(selectedOrder as any)?.orderNumber || "pedido"}.webp`} target="_blank" rel="noopener noreferrer" title="Clique para baixar a arte">
                                  <img src={smallImageUrl(item.customImage)} alt="Foto Personalizada" className="h-16 rounded border border-gray-200 hover:opacity-80 transition-opacity" referrerPolicy="no-referrer" />
                                </a>
                              </div>
                            </div>
                          </div>
                        )}
                        {item.fileUrl && !item.customImage && (
                          <div className="flex items-start gap-2 text-xs">
                            <span className="text-gray-400 mt-0.5">📎</span>
                            <a 
                              href={item.fileUrl} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-blue-600 hover:text-blue-800 underline font-medium flex items-center gap-1"
                            >
                              <ExternalLink size={12} /> Ver arte enviada
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
                <div className="pt-2 space-y-1 text-sm text-gray-600">
                  {selectedOrder.subtotal != null && Math.abs(selectedOrder.subtotal - selectedOrder.total) > 0.005 && (
                    <div className="flex justify-between"><span>Subtotal</span><span>{formatPrice(selectedOrder.subtotal)}</span></div>
                  )}
                  {(selectedOrder.discount || 0) > 0 && (
                    <div className="flex justify-between text-emerald-700"><span>Desconto</span><span>- {formatPrice(selectedOrder.discount || 0)}</span></div>
                  )}
                  {(() => {
                    const si: any = selectedOrder.shippingInfo;
                    const modoAtual = selectedOrder.shippingMode || si?.mode || '';
                    if (!si || modoAtual === 'retirada') return null;
                    const freteAtual = Number(selectedOrder.shippingCost ?? si?.shippingCost ?? si?.cost ?? 0) || 0;
                    const editavel = selectedOrder.status === 'Pendente' || selectedOrder.status === 'Orçamento';
                    return (
                      <div>
                        <div className="flex justify-between"><span>Frete</span><span>{modoAtual === 'gratis' || freteAtual === 0 ? 'Grátis' : formatPrice(freteAtual)}</span></div>
                        {editavel ? (
                          <div className="mt-2 p-3 bg-amber-50 border border-amber-200 rounded-lg space-y-2">
                            <p className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">Frete deste pedido</p>
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs text-gray-600">R$</span>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={freteInput}
                                onChange={e => setFreteInput(e.target.value.replace(/[^0-9,.]/g, ''))}
                                className="w-24 border border-gray-300 rounded-md px-2 py-1.5 text-sm bg-white"
                                placeholder="0,00"
                              />
                              <button type="button" disabled={freteBusy} onClick={() => aplicarFrete('pago')}
                                className="px-3 py-1.5 rounded-md bg-gray-900 text-white text-xs font-bold disabled:opacity-50">Cobrar este valor</button>
                              <button type="button" disabled={freteBusy || (modoAtual === 'gratis' || freteAtual === 0)} onClick={() => aplicarFrete('gratis')}
                                className="px-3 py-1.5 rounded-md border border-emerald-600 text-emerald-700 text-xs font-bold disabled:opacity-40">Não cobrar frete</button>
                            </div>
                            <p className="text-[11px] text-gray-500">O total do pedido é refeito sozinho. Se o cliente já tem um PIX gerado, o valor dele também é atualizado.</p>
                          </div>
                        ) : (
                          <p className="text-[11px] text-gray-400 mt-1">Pedido já pago: o frete não pode mais ser mudado aqui. Para devolver, faça o estorno no Asaas.</p>
                        )}
                      </div>
                    );
                  })()}
                </div>
                <div className="flex justify-between items-center pt-2 font-bold text-lg">
                  <span className="text-gray-900">Total</span>
                  <span className="text-[var(--color-primary)]">{formatPrice(selectedOrder.total)}</span>
                </div>
                {(selectedOrder.status === 'Pendente' || selectedOrder.status === 'Orçamento') && (
                  <div className="mt-3 p-3 bg-sky-50 border border-sky-200 rounded-lg space-y-2">
                    <p className="text-[11px] font-bold text-sky-800 uppercase tracking-wider">Cobrar por PIX (Asaas)</p>
                    {!pixInfo ? (
                      (() => {
                        const so: any = selectedOrder;
                        const entradaPaga = Number(so.entradaPaga?.valor) || 0;
                        const totalPed = Number(so.total) || 0;
                        const entradaNum = Number(String(entradaInput).replace(',', '.')) || 0;
                        if (entradaPaga > 0) {
                          return (
                            <>
                              <p className="text-xs text-emerald-700 font-semibold">✓ Entrada de {formatPrice(entradaPaga)} já recebida.</p>
                              <button type="button" disabled={pixBusy} onClick={() => gerarPix('restante')}
                                className="px-3 py-1.5 rounded-md bg-sky-700 text-white text-xs font-bold disabled:opacity-50">
                                {pixBusy ? 'Gerando...' : `Gerar PIX do restante (${formatPrice(totalPed - entradaPaga)})`}
                              </button>
                              <p className="text-[11px] text-gray-500">Quando o restante cair, o pedido vira "Pago" sozinho, com recibo e contabilidade.</p>
                            </>
                          );
                        }
                        return (
                          <>
                            {![so.doc, so.shippingInfo?.cpf].some((v: any) => [11, 14].includes(String(v || '').replace(/\D/g, '').length)) && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs text-gray-600">CPF/CNPJ do cliente</span>
                                <input type="text" inputMode="numeric" value={cpfInput} maxLength={18}
                                  onChange={e => setCpfInput(e.target.value.replace(/[^0-9.\-\/]/g, ''))}
                                  className="w-44 border border-gray-300 rounded-md px-2 py-1.5 text-sm bg-white" placeholder="000.000.000-00" />
                                <span className="text-[11px] text-gray-500">O Asaas exige para cobrar.</span>
                              </div>
                            )}
                            <div className="flex gap-2">
                              <button type="button" onClick={() => setComEntrada(false)}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold border ${!comEntrada ? 'bg-sky-700 text-white border-sky-700' : 'bg-white text-gray-600 border-gray-300'}`}>Cobrar tudo de uma vez</button>
                              <button type="button" onClick={() => setComEntrada(true)}
                                className={`px-3 py-1.5 rounded-md text-xs font-bold border ${comEntrada ? 'bg-sky-700 text-white border-sky-700' : 'bg-white text-gray-600 border-gray-300'}`}>Entrada + restante</button>
                            </div>
                            {comEntrada && (
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs text-gray-600">Entrada R$</span>
                                <input type="text" inputMode="decimal" value={entradaInput}
                                  onChange={e => setEntradaInput(e.target.value.replace(/[^0-9,.]/g, ''))}
                                  className="w-24 border border-gray-300 rounded-md px-2 py-1.5 text-sm bg-white" />
                                <span className="text-[11px] text-gray-500">Restante: {formatPrice(Math.max(0, totalPed - entradaNum))}</span>
                              </div>
                            )}
                            <button type="button" disabled={pixBusy} onClick={() => gerarPix(comEntrada ? 'entrada' : 'total')}
                              className="px-3 py-1.5 rounded-md bg-sky-700 text-white text-xs font-bold disabled:opacity-50">
                              {pixBusy ? 'Gerando...' : comEntrada ? 'Gerar PIX da entrada' : (so.asaasPaymentId ? 'Ver PIX deste pedido' : 'Gerar PIX deste pedido')}
                            </button>
                            <p className="text-[11px] text-gray-500">
                              {comEntrada ? 'Quando a entrada cair, você recebe um aviso e o pedido continua pendente até o restante ser pago.' : 'Quando o cliente pagar, o pedido vira "Pago" sozinho, com recibo e contabilidade.'}
                            </p>
                          </>
                        );
                      })()
                    ) : (
                      <div className="space-y-2">
                        <p className="text-xs text-gray-700">{pixInfo.parte === 'entrada' ? 'PIX da ENTRADA' : pixInfo.parte === 'restante' ? 'PIX do RESTANTE' : 'PIX do pedido'}: <strong>{formatPrice(pixInfo.valor)}</strong></p>
                        {pixInfo.pixQrCodeUrl && <img src={pixInfo.pixQrCodeUrl} alt="QR Code PIX" className="w-40 h-40 bg-white border rounded" />}
                        <div className="flex flex-wrap gap-2">
                          <button type="button" onClick={() => {
                            const so: any = selectedOrder;
                            let fone = String(so.phone || '').replace(/\D/g, '');
                            if (fone && fone.length <= 11) fone = '55' + fone;
                            const nome = String(so.customer || '').trim().split(/\s+/)[0];
                            const oque = pixInfo.parte === 'entrada' ? 'a entrada' : pixInfo.parte === 'restante' ? 'o restante' : 'o pagamento';
                            const msg = `Olá${nome ? ', ' + nome : ''}! Segue ${oque} do seu pedido #${so.id} na Inkys: ${formatPrice(pixInfo.valor)}.\n\n` +
                              (pixInfo.invoiceUrl ? `Pague pelo link: ${pixInfo.invoiceUrl}\n\n` : '') +
                              (pixInfo.pixCode ? `PIX copia e cola:\n${pixInfo.pixCode}\n\n` : '') +
                              'Assim que o pagamento cair, avisamos você. Obrigado! 💛';
                            window.open(`https://wa.me/${fone}?text=${encodeURIComponent(msg)}`, '_blank', 'noopener');
                          }} className="px-3 py-1.5 rounded-md bg-emerald-600 text-white text-xs font-bold">Enviar pelo WhatsApp</button>
                          {pixInfo.pixCode && (
                            <button type="button" onClick={() => { navigator.clipboard?.writeText(pixInfo.pixCode); toast.success('PIX copia e cola copiado!'); }}
                              className="px-3 py-1.5 rounded-md bg-gray-900 text-white text-xs font-bold">Copiar PIX copia e cola</button>
                          )}
                          {pixInfo.invoiceUrl && (
                            <button type="button" onClick={() => { navigator.clipboard?.writeText(pixInfo.invoiceUrl); toast.success('Link de pagamento copiado!'); }}
                              className="px-3 py-1.5 rounded-md border border-gray-400 text-gray-700 text-xs font-bold">Copiar link de pagamento</button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )}
                {(selectedOrder.paymentMethod || selectedOrder.paidAt) && (
                  <p className="text-xs text-gray-500 pt-1">
                    {selectedOrder.paymentMethod ? 'Forma de pagamento: ' + selectedOrder.paymentMethod : ''}
                    {selectedOrder.paymentMethod && selectedOrder.paidAt ? ' · ' : ''}
                    {selectedOrder.paidAt ? 'Pago em ' + new Date(selectedOrder.paidAt).toLocaleDateString('pt-BR') : ''}
                  </p>
                )}
              </div>

              {(selectedOrder.receipt || localStatus === 'Pago' || localStatus === 'Enviado' || localStatus === 'Orçamento') ? (
                <div className="border-t border-gray-100 pt-4">
                  <p className="text-[10px] uppercase font-bold text-gray-500 mb-2">{localStatus === 'Orçamento' ? 'Visualizar Orçamento' : 'Recibo do Pedido'}</p>
                  <div className={`${localStatus === 'Orçamento' ? 'bg-purple-50 border-purple-200' : 'bg-green-50 border-green-200'} border p-4 rounded-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4`}>
                    <div>
                      <p className={`text-sm font-bold ${localStatus === 'Orçamento' ? 'text-purple-800' : 'text-green-800'} flex items-center gap-1.5`}>
                        <CheckCircle size={16} className={localStatus === 'Orçamento' ? 'text-purple-600' : 'text-green-600'} /> {localStatus === 'Orçamento' ? 'Orçamento disponível' : 'Recibo disponível'}
                      </p>
                      <p className={`text-xs ${localStatus === 'Orçamento' ? 'text-purple-600' : 'text-green-600'}`}>
                        {localStatus === 'Orçamento'
                          ? 'Pronto para visualizar ou enviar via WhatsApp'
                          : selectedOrder.receipt 
                            ? `Recibo gerado em ${selectedOrder.receipt.date}` 
                            : 'Será gerado ao salvar o pedido como Pago ou Enviado'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <button
                        type="button"
                        onClick={() => {
                          const docUrl = `${window.location.origin}/document/${selectedOrder.id}`;
                          let message = `Olá, *${selectedOrder.customer || ''}*!\n\n`;
                          message += `Aqui está o resumo do seu *${localStatus === 'Orçamento' ? 'ORÇAMENTO' : 'PEDIDO'}* #${selectedOrder.id.substring(0, 8)}:\n\n`;
                          
                          selectedOrder.items.forEach((item) => {
                            message += `• ${item.quantity}x ${item.name}${item.selectedColor ? ' (Cor: ' + item.selectedColor + ')' : ''}${item.selectedSize ? ' (Tam: ' + item.selectedSize + ')' : ''} - ${formatPrice(item.price * item.quantity)}\n`;
                          });
                          
                          message += `\n*SUBTOTAL:* ${formatPrice(selectedOrder.subtotal || selectedOrder.total)}\n`;
                          if (selectedOrder.discount > 0) {
                            message += `*DESCONTO:* -${formatPrice(selectedOrder.discount)}\n`;
                          }
                          if (selectedOrder.shippingMode && selectedOrder.shippingMode !== 'retirada') {
                            message += `*FRETE:* ${selectedOrder.shippingMode === 'gratis' ? 'Grátis' : formatPrice(selectedOrder.shippingCost || 0)}\n`;
                          }
                          message += `*TOTAL:* ${formatPrice(selectedOrder.total)}\n\n`;
                          
                          message += `Você pode visualizar, imprimir ou baixar o documento profissional em PDF com o nosso logotipo, fotos dos produtos e nossa *Política de Pagamento* clicando no link abaixo:\n`;
                          message += `🔗 ${docUrl}\n\n`;
                          
                          if (selectedOrder.notes) {
                            message += `*Observações:*\n${selectedOrder.notes}\n\n`;
                          }
                          
                          message += `Qualquer dúvida, estamos à disposição!`;
                      
                          const encodedMessage = encodeURIComponent(message);
                          const phoneNumber = selectedOrder.phone ? selectedOrder.phone.replace(/\D/g, '') : '';
                          
                          if (phoneNumber) {
                            const prefix = phoneNumber.startsWith('55') || phoneNumber.length > 11 ? '' : '55';
                            window.open(`https://wa.me/${prefix}${phoneNumber}?text=${encodedMessage}`, '_blank');
                          } else {
                            window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
                          }
                        }}
                        className="flex-1 sm:flex-none justify-center items-center gap-1.5 bg-[#25D366] hover:bg-[#1DA851] text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors shadow-sm flex"
                      >
                        <MessageCircle size={14} /> WhatsApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setShowReceiptPreview(true)}
                        className={`flex-1 sm:flex-none justify-center items-center gap-1.5 ${localStatus === 'Orçamento' ? 'bg-purple-600 hover:bg-purple-700' : 'bg-green-600 hover:bg-green-700'} text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors shadow-sm flex`}
                      >
                        <FileText size={14} /> Ver {localStatus === 'Orçamento' ? 'Orçamento' : 'Recibo'}
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="space-y-4 border-t border-gray-100 pt-4">
                <p className="text-[10px] uppercase font-bold text-gray-500">Gerenciar Pedido</p>
                
                <div className="flex flex-col gap-4">
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold text-gray-500">Situação do pedido</label>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                      {(['Pendente', 'Pago', 'Enviado', 'Cancelado', 'Orçamento'] as OrderStatus[]).map(status => (
                        <button
                          key={status}
                          onClick={() => {
                            setLocalStatus(status);
                            // A etapa acompanha a situação: enviado = entregue; voltou para pago = ainda não entregue.
                            if (status === 'Enviado') setLocalStage('Entregue');
                            else if (status === 'Pago' && localStage === 'Entregue') setLocalStage('Pronto');
                          }}
                          className={`w-full text-xs px-2 py-2.5 rounded-lg font-bold border transition-all ${
                            localStatus === status
                              ? `border-${statusConfig[status].color.split('-')[1]}-500 text-${statusConfig[status].color.split('-')[1]}-600 bg-${statusConfig[status].color.split('-')[1]}-50`
                              : 'border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                          }`}
                        >
                          {status}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className={`space-y-1.5 ${(selectedOrder.shippingMode || selectedOrder.shippingInfo?.mode) === 'retirada' ? 'hidden' : ''}`}>
                    <label className="text-[10px] uppercase font-bold text-gray-500">Código de Rastreio (Correios)</label>
                    <div className="flex gap-2">
                      <input 
                        type="text" 
                        value={localTracking}
                        onChange={(e) => setLocalTracking(e.target.value)}
                        placeholder="Ex: BR123456789BR"
                        className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none font-mono"
                      />
                    </div>
                  </div>
                </div>
                
                {localStatus !== 'Cancelado' && localStatus !== 'Orçamento' && (
                  <div className="space-y-1.5">
                    <label className="text-[10px] uppercase font-bold text-gray-500">Etapa de Produção (Fila Kanban)</label>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                      {PRODUCTION_STAGES.map(stage => (
                        <button
                          key={stage}
                          onClick={() => {
                            setLocalStage(stage);
                            // A situação acompanha a etapa: entregue = enviado; voltou da entrega = pago.
                            if (stage === 'Entregue' && localStatus === 'Pago') setLocalStatus('Enviado');
                            else if (stage !== 'Entregue' && localStatus === 'Enviado') setLocalStatus('Pago');
                          }}
                          title={PRODUCTION_STAGE_LABELS[stage]}
                          className={`w-full text-xs px-2 py-2.5 rounded-lg font-bold border transition-all leading-tight ${
                            localStage === stage
                              ? 'border-blue-500 text-blue-700 bg-blue-50'
                              : 'border-gray-200 text-gray-500 hover:bg-gray-50 hover:text-gray-900'
                          }`}
                        >
                          {stage}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="space-y-1 pt-2">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Data de entrega combinada</label>
                  <input
                    type="date"
                    value={localDelivery}
                    onChange={(e) => setLocalDelivery(e.target.value)}
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-blue-600 outline-none text-gray-800"
                  />
                  <p className="text-[11px] text-gray-400">Aparece na Agenda, na Home e nos alertas do sino.</p>
                </div>

                <div className="space-y-1 pt-2">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Observações para o cliente</label>
                  <textarea
                    value={localNotes}
                    onChange={(e) => setLocalNotes(e.target.value)}
                    placeholder="Aparece no recibo e na mensagem de WhatsApp. Ex: prazo de entrega, instruções de retirada..."
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none resize-y min-h-[64px] text-gray-800"
                  />
                  <p className="text-[11px] text-gray-400">O cliente vê este texto.</p>
                </div>

                <div className="space-y-1 pt-2">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Anotações internas (só a equipe vê)</label>
                  <textarea 
                    value={localInternal}
                    onChange={(e) => setLocalInternal(e.target.value)}
                    placeholder="Ex: Cliente pediu para embalar para presente..."
                    className="w-full bg-yellow-50 border border-yellow-200 rounded-lg p-3 text-sm focus:border-yellow-400 outline-none resize-y min-h-[80px] text-gray-800 placeholder-yellow-600/50"
                  />
                </div>
              </div>

            </div>

            {!selectedOrder.closedAt && selectedOrder.status !== 'Orçamento' && selectedOrder.status !== 'Pendente' && !canClose(selectedOrder) && (
              <p className="text-[11px] text-gray-400 pt-3 shrink-0">Para encerrar: o pedido precisa estar Pago ou Enviado e na etapa "Entregue" (salve antes), ou estar Cancelado.</p>
            )}
            {/* Footer with Save/Cancel Buttons */}
            <div className="flex flex-wrap justify-between items-center gap-x-3 gap-y-2 pt-4 border-t border-gray-100 shrink-0 mt-4">
              <div className="flex gap-2">
                {selectedOrder.status === 'Cancelado' && (
                  confirmDelete ? (
                    <div className="flex items-center gap-2 bg-red-50 border border-red-200 px-3 py-1.5 rounded-xl">
                      <span className="text-xs font-bold text-red-600 animate-pulse">Tem certeza?</span>
                      <button
                        onClick={handleDelete}
                        disabled={isSaving}
                        className="px-2.5 py-1 text-xs font-black uppercase bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors"
                      >
                        Sim, Excluir
                      </button>
                      <button
                        onClick={() => setConfirmDelete(false)}
                        disabled={isSaving}
                        className="px-2.5 py-1 text-xs font-bold uppercase bg-gray-200 hover:bg-gray-300 text-gray-700 rounded-lg transition-colors"
                      >
                        Não
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setConfirmDelete(true)}
                      disabled={isSaving}
                      className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-red-500 hover:bg-red-50 hover:text-red-600 rounded-xl transition-colors flex items-center gap-2"
                    >
                      <Trash2 size={16} /> Excluir Pedido
                    </button>
                  )
                )}
                {selectedOrder.closedAt ? (
                  <button
                    onClick={() => handleSetClosed(false)}
                    disabled={isSaving}
                    className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-blue-600 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition-colors flex items-center gap-2 disabled:opacity-50"
                  >
                    <ArchiveRestore size={16} /> Reabrir Pedido
                  </button>
                ) : selectedOrder.status !== 'Orçamento' && selectedOrder.status !== 'Pendente' && (
                  <button
                    onClick={() => handleSetClosed(true)}
                    disabled={isSaving || !canClose(selectedOrder)}
                    title={canClose(selectedOrder)
                      ? 'Tira o pedido da lista de ativos e do Kanban. O faturamento continua contando.'
                      : 'Para encerrar: o pedido precisa estar Pago ou Enviado e na etapa "Entregue" (salve antes), ou estar Cancelado.'}
                    className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-emerald-700 hover:bg-emerald-50 rounded-xl transition-colors flex items-center gap-2 disabled:opacity-40 disabled:hover:bg-transparent"
                  >
                    <Archive size={16} /> Encerrar Pedido
                  </button>
                )}
                {selectedOrder.status === 'Orçamento' && (
                  <button
                    onClick={() => {
                      navigate('/admin/pos', { state: { editOrder: selectedOrder } });
                    }}
                    className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-blue-600 hover:bg-blue-50 hover:text-blue-700 rounded-xl transition-colors flex items-center gap-2"
                  >
                    <Edit2 size={16} /> Editar Orçamento
                  </button>
                )}
              </div>
              <div className="flex gap-2 w-full sm:w-auto justify-end">
                <button
                  onClick={() => setSelectedOrder(null)}
                  className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-gray-500 hover:text-gray-900 transition-colors"
                  disabled={isSaving}
                >
                  Fechar
                </button>
                <button
                  onClick={() => handleSave(false)}
                  disabled={isSaving}
                  className="px-4 py-2 text-sm font-bold uppercase tracking-wider border border-gray-300 text-gray-700 rounded-xl hover:bg-gray-50 transition-all disabled:opacity-50"
                >
                  Salvar
                </button>
                <button
                  onClick={() => handleSave(true)}
                  disabled={isSaving}
                  className="px-6 py-2 text-sm font-bold uppercase tracking-wider bg-gray-950 text-white rounded-xl hover:bg-gray-800 transition-all flex items-center gap-2 disabled:opacity-50"
                >
                  {isSaving ? 'Salvando...' : 'Salvar e Sair'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showReceiptPreview && selectedOrder && (selectedOrder.receipt || localStatus === 'Pago' || localStatus === 'Enviado' || localStatus === 'Orçamento') && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-50 flex items-center justify-center p-4 print:p-0 print:bg-white print:static print:z-0">
          <style>{`
            @media print {
              body * {
                visibility: hidden !important;
              }
              #printable-receipt-area, #printable-receipt-area * {
                visibility: visible !important;
              }
              #printable-receipt-area {
                position: absolute !important;
                left: 0 !important;
                top: 0 !important;
                width: 100% !important;
                border: none !important;
                box-shadow: none !important;
                padding: 0 !important;
                margin: 0 !important;
              }
            }
          `}</style>
          <div className="bg-white w-full max-w-3xl rounded-2xl p-6 relative border border-gray-200 shadow-2xl flex flex-col max-h-[95vh] print:max-h-none print:shadow-none print:border-none print:p-0 print:w-full print:h-auto print:static">
            
            {/* Header hidden on print */}
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100 shrink-0 print:hidden">
              <h3 className="text-lg font-black uppercase tracking-wider text-gray-900 flex items-center gap-2">
                <FileText className={localStatus === 'Orçamento' ? "text-purple-600" : "text-green-600"} size={20} /> {localStatus === 'Orçamento' ? 'Orçamento' : 'Recibo do Pedido'} #{selectedOrder.id.substring(0, 8)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    const docUrl = `${window.location.origin}/document/${selectedOrder.id}`;
                    let message = `Olá, *${selectedOrder.customer || ''}*!\n\n`;
                    message += `Aqui está o resumo do seu *${localStatus === 'Orçamento' ? 'ORÇAMENTO' : 'PEDIDO'}* #${selectedOrder.id.substring(0, 8)}:\n\n`;
                    
                    selectedOrder.items.forEach((item) => {
                      message += `• ${item.quantity}x ${item.name}${item.selectedColor ? ' (Cor: ' + item.selectedColor + ')' : ''}${item.selectedSize ? ' (Tam: ' + item.selectedSize + ')' : ''} - ${formatPrice(item.price * item.quantity)}\n`;
                    });
                    
                    message += `\n*SUBTOTAL:* ${formatPrice(selectedOrder.subtotal || selectedOrder.total)}\n`;
                    if (selectedOrder.discount > 0) {
                      message += `*DESCONTO:* -${formatPrice(selectedOrder.discount)}\n`;
                    }
                    if (selectedOrder.shippingMode && selectedOrder.shippingMode !== 'retirada') {
                      message += `*FRETE:* ${selectedOrder.shippingMode === 'gratis' ? 'Grátis' : formatPrice(selectedOrder.shippingCost || 0)}\n`;
                    }
                    message += `*TOTAL:* ${formatPrice(selectedOrder.total)}\n\n`;
                    
                    message += `Você pode visualizar, imprimir ou baixar o documento profissional em PDF com o nosso logotipo, fotos dos produtos e nossa *Política de Pagamento* clicando no link abaixo:\n`;
                    message += `🔗 ${docUrl}\n\n`;
                    
                    if (selectedOrder.notes) {
                      message += `*Observações:*\n${selectedOrder.notes}\n\n`;
                    }
                    
                    message += `Qualquer dúvida, estamos à disposição!`;
                
                    const encodedMessage = encodeURIComponent(message);
                    const phoneNumber = selectedOrder.phone ? selectedOrder.phone.replace(/\D/g, '') : '';
                    
                    if (phoneNumber) {
                      const prefix = phoneNumber.startsWith('55') || phoneNumber.length > 11 ? '' : '55';
                      window.open(`https://wa.me/${prefix}${phoneNumber}?text=${encodedMessage}`, '_blank');
                    } else {
                      window.open(`https://wa.me/?text=${encodedMessage}`, '_blank');
                    }
                  }}
                  className="flex items-center gap-1.5 bg-[#25D366] hover:bg-[#1DA851] text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors"
                >
                  <MessageCircle size={14} /> WhatsApp
                </button>
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors"
                >
                  <Printer size={14} /> Imprimir
                </button>
                <button
                  onClick={handleDownloadPDF}
                  className="flex items-center gap-1.5 bg-green-600 hover:bg-green-700 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors"
                >
                  <Download size={14} /> Baixar PDF
                </button>
                <button 
                  onClick={() => setShowReceiptPreview(false)} 
                  className="text-gray-400 hover:text-gray-900 p-1"
                >
                  <XCircle size={24} />
                </button>
              </div>
            </div>

            {/* Receipt Printable Content */}
            <div className="flex-1 overflow-y-auto pr-1 print:overflow-visible print:pr-0">
              <div id="printable-receipt-area" className="bg-white p-6 sm:p-10 rounded-2xl border border-gray-100 text-gray-800 min-h-[650px] print:border-none print:p-0 flex flex-col justify-between">
                
                <div className="space-y-6">
                  {/* Store Header */}
                  <div className="flex justify-between items-start border-b-2 border-gray-800 pb-6">
                    <div>
                      {settings.logoUrl ? (
                        <img src={convertGoogleDriveUrl(settings.logoUrl)} alt="Logo" className="h-16 object-contain mb-2" referrerPolicy="no-referrer" />
                      ) : (
                        <h2 className="text-2xl font-black text-gray-900 tracking-tighter uppercase mb-2">
                          {settings.storeName || 'Inkys'}
                        </h2>
                      )}
                      {settings.whatsappNumber && (
                        <p className="text-xs text-gray-500 font-semibold tracking-wide">
                          WhatsApp: {settings.whatsappNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <h1 className="text-2xl font-black uppercase tracking-widest text-gray-300 mb-1">
                        {selectedOrder.status === 'Orçamento' ? 'ORÇAMENTO' : 'RECIBO'}
                      </h1>
                      <p className="text-xs text-gray-600 font-medium">
                        <strong>Data:</strong> {selectedOrder.receipt?.date || new Date().toLocaleDateString('pt-BR')}
                      </p>
                      <p className="text-xs text-gray-600 font-medium">
                        <strong>Pedido ID:</strong> #{selectedOrder.id}
                      </p>
                    </div>
                  </div>

                  {/* Client Info */}
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100">
                    <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-1">CLIENTE:</h3>
                    <p className="text-base font-extrabold text-gray-900">
                      {selectedOrder.receipt?.customerName || selectedOrder.customer}
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-2 text-xs text-gray-600 font-medium">
                      {(selectedOrder.receipt?.customerDoc || selectedOrder.doc || selectedOrder.shippingInfo?.cpf) && (
                        <p><strong>CPF/CNPJ:</strong> {selectedOrder.receipt?.customerDoc || selectedOrder.doc || selectedOrder.shippingInfo?.cpf}</p>
                      )}
                      {selectedOrder.phone && (
                        <p><strong>WhatsApp:</strong> {selectedOrder.phone}</p>
                      )}
                    </div>
                  </div>

                  {/* Items Table */}
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b-2 border-gray-800 text-xs font-black uppercase tracking-wider text-gray-400">
                          <th className="py-3 pl-2">DESCRIÇÃO</th>
                          <th className="py-3 text-center w-16">QTD</th>
                          <th className="py-3 text-right w-24">UNIT.</th>
                          <th className="py-3 text-right pr-2 w-28">TOTAL</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedOrder.receipt?.items || selectedOrder.items.map(i => ({ description: i.name, quantity: i.quantity, unitPrice: i.price, image: i.image || i.customImage }))).map((item: any, idx: number) => (
                          <tr key={idx} className="border-b border-gray-100 text-xs">
                            <td className="py-3 pl-2 font-semibold text-gray-900 leading-relaxed">
                              <div className="flex items-center gap-3">
                                {item.image ? (
                                  <img 
                                    src={smallImageUrl(item.image)} 
                                    alt={item.description} 
                                    className="w-10 h-10 object-cover rounded-lg border border-gray-200 shadow-2xs shrink-0" 
                                    referrerPolicy="no-referrer" 
                                  />
                                ) : (
                                  <div className="w-10 h-10 rounded bg-gray-50 flex items-center justify-center border border-gray-100 shrink-0">
                                    <FileText size={14} className="text-gray-400" />
                                  </div>
                                )}
                                <div>
                                  <p className="font-extrabold text-gray-900">{item.description}</p>
                                </div>
                              </div>
                            </td>
                            <td className="py-3 text-center text-gray-600 font-medium">{item.quantity}</td>
                            <td className="py-3 text-right text-gray-600 font-semibold">{formatPrice(item.unitPrice)}</td>
                            <td className="py-3 text-right pr-2 font-extrabold text-gray-900">{formatPrice(item.quantity * item.unitPrice)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  {/* Totals & Notes */}
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-6 pt-4 border-t border-gray-100">
                    <div className="w-full sm:w-1/2 space-y-4">
                      <div className="bg-gray-50/50 p-4 rounded-xl border border-gray-100 text-xs leading-relaxed">
                        <h4 className="text-[10px] font-black text-gray-400 uppercase tracking-wider mb-1">OBSERVAÇÕES</h4>
                        <p className="text-gray-600 font-medium whitespace-pre-wrap">
                          {selectedOrder.receipt?.notes || selectedOrder.notes || `Recibo gerado automaticamente para o pedido #${selectedOrder.id} finalizado.`}
                        </p>
                      </div>

                    </div>

                    <div className="w-full sm:w-64 space-y-2 text-xs font-semibold">
                      <div className="flex justify-between text-gray-500">
                        <span>Subtotal:</span>
                        <span>
                          {formatPrice(
                            (selectedOrder.receipt?.items || selectedOrder.items.map(i => ({ description: i.name, quantity: i.quantity, unitPrice: i.price })))
                              .reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0)
                          )}
                        </span>
                      </div>
                      {(selectedOrder.receipt?.discount || selectedOrder.discount || selectedOrder.shippingInfo?.couponDiscount) ? (
                        <div className="flex justify-between text-red-600 font-bold">
                          <span>Desconto:</span>
                          <span>-{formatPrice(selectedOrder.receipt?.discount || selectedOrder.discount || selectedOrder.shippingInfo?.couponDiscount || 0)}</span>
                        </div>
                      ) : null}
                      {selectedOrder.shippingMode && selectedOrder.shippingMode !== 'retirada' && (
                        <div className="flex justify-between text-gray-500">
                          <span>Frete {selectedOrder.shippingMode === 'gratis' ? '(Grátis)' : ''}:</span>
                          <span>{selectedOrder.shippingMode === 'gratis' ? 'Grátis' : formatPrice(selectedOrder.shippingCost || 0)}</span>
                        </div>
                      )}

                      {selectedOrder.paymentMethod && (
                        <div className="flex justify-between text-gray-700 font-semibold border-t border-dashed border-gray-200 pt-2 mt-2">
                          <span>Forma de Pagamento:</span>
                          <span>
                            {selectedOrder.paymentMethod}
                            {selectedOrder.paymentMethod === 'Cartão de Crédito' && selectedOrder.installments && selectedOrder.installments > 1 ? ` (${selectedOrder.installments}x)` : ''}
                            {(selectedOrder.paymentMethod === 'Pix' || selectedOrder.paymentMethod === 'Dinheiro') && selectedOrder.paymentConditions ? ` - ${selectedOrder.paymentConditions}` : ''}
                          </span>
                        </div>
                      )}

                      {selectedOrder.downPayment && selectedOrder.downPayment > 0 ? (
                        <>
                          <div className="flex justify-between text-green-600 font-semibold pt-1">
                            <span>Entrada:</span>
                            <span>-{formatPrice(selectedOrder.downPayment)}</span>
                          </div>
                          <div className="flex justify-between text-blue-600 font-semibold pt-1">
                            <span>Falta Pagar:</span>
                            <span>{formatPrice((selectedOrder.receipt?.total || selectedOrder.total) - selectedOrder.downPayment)}</span>
                          </div>
                        </>
                      ) : null}

                      <div className="flex justify-between text-lg font-black border-t-2 pt-2 border-gray-800 text-gray-900 mt-2">
                        <span>Total Geral:</span>
                        <span className="text-gray-900">{formatPrice(selectedOrder.receipt?.total || selectedOrder.total)}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {selectedOrder.shippingMode && selectedOrder.shippingMode !== 'retirada' && selectedOrder.shippingInfo && (
                  <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 mt-4">
                    <h3 className="text-[10px] font-black uppercase tracking-wider text-gray-400 mb-1">ENDEREÇO DE ENTREGA:</h3>
                    <p className="text-xs text-gray-700 font-medium whitespace-pre-line">
                      {selectedOrder.shippingInfo.street}, {selectedOrder.shippingInfo.number} {selectedOrder.shippingInfo.complement ? `- ${selectedOrder.shippingInfo.complement}` : ''}
                      <br />
                      {selectedOrder.shippingInfo.neighborhood} - {selectedOrder.shippingInfo.city}/{selectedOrder.shippingInfo.state}
                      <br />
                      CEP: {selectedOrder.shippingInfo.zipCode}
                    </p>
                  </div>
                )}

                {/* Payment Policy Block */}
                {selectedOrder.paymentPolicy && (
                  <div className="bg-blue-50/40 border border-blue-100 p-5 rounded-2xl space-y-2 mt-4 print:mt-6">
                    <div className="flex items-center gap-1.5 text-blue-900 font-extrabold uppercase tracking-wide text-xs">
                      <CreditCard size={14} className="text-blue-700" />
                      <span>Política de Pagamento</span>
                    </div>
                    <p className="text-xs text-blue-900/90 whitespace-pre-line font-medium leading-relaxed">
                      {selectedOrder.paymentPolicy}
                    </p>
                  </div>
                )}

                {/* Additional Notes */}
                {selectedOrder.notes && (
                  <div className="text-xs text-gray-600 border-t border-gray-100 pt-4 mt-4 bg-gray-50/50 p-4 rounded-xl leading-relaxed">
                    <p className="font-extrabold uppercase tracking-wider text-gray-400 mb-1">Observações:</p>
                    <p className="whitespace-pre-line font-medium">{selectedOrder.notes}</p>
                  </div>
                )}

                {/* Bottom Declaration / Footer */}
                <div className="mt-8 border-t border-gray-100 pt-6 text-center text-[10px] text-gray-400 space-y-4">
                  <p className="font-medium">
                    {selectedOrder.status === 'Orçamento'
                      ? 'Este documento trata-se de uma proposta comercial sujeita a aprovação das partes.'
                      : 'Recebemos o valor acima especificado, referente à prestação de serviços / venda de produtos.'}
                  </p>
                  <p className="text-[9px] text-gray-300">Documento gerado eletronicamente por {settings.storeName || 'Inkys'}</p>
                  
                  {/* Centered signature logo */}
                  <div className="flex justify-center pt-2">
                    {settings.logoUrl ? (
                      <img src={convertGoogleDriveUrl(settings.logoUrl)} alt="Assinatura" className="h-12 object-contain opacity-40 grayscale" referrerPolicy="no-referrer" />
                    ) : (
                      <p className="text-[12px] font-black uppercase tracking-widest text-gray-300">{settings.storeName || 'Inkys'}</p>
                    )}
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}
    </div>
  );
}
