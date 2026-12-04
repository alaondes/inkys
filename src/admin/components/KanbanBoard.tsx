import React, { useState } from 'react';
import { ArrowRight, ArrowLeft, Clock, CheckCircle2, AlertCircle, Printer, Scissors, PackageCheck, Image as ImageIcon, ChevronRight, User, DollarSign, ExternalLink } from 'lucide-react';
import { formatPrice } from '../../data/products';
import { updateDoc, doc } from 'firebase/firestore';
import { db } from '../../lib/firebase';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { syncOrderToAccounting } from '../utils/accountingSync';
import { PRODUCTION_STAGE_LABELS, ProductionStage, getProductionStage, getPaymentStatus, isPaidStatus, buildReceipt } from '../utils/orderStatus';

interface KanbanBoardProps {
  orders: any[];
  onOpenOrder?: (order: any) => void;
}

// The Kanban only changes `productionStage`. The payment (`status`) stays as it is, so a paid order
// keeps counting as revenue in Resumo and Contabilidade wherever it is on the board.
const STAGES: { id: ProductionStage; title: string; icon: any; color: string; badge: string }[] = [
  { id: 'Aguardando Arte', title: PRODUCTION_STAGE_LABELS['Aguardando Arte'], icon: Clock, color: 'border-amber-400 bg-amber-50 text-amber-800', badge: 'bg-amber-100 text-amber-800' },
  { id: 'Em Produção', title: PRODUCTION_STAGE_LABELS['Em Produção'], icon: Printer, color: 'border-blue-500 bg-blue-50 text-blue-800', badge: 'bg-blue-100 text-blue-800' },
  { id: 'Acabamento', title: PRODUCTION_STAGE_LABELS['Acabamento'], icon: Scissors, color: 'border-indigo-500 bg-indigo-50 text-indigo-800', badge: 'bg-indigo-100 text-indigo-800' },
  { id: 'Pronto', title: PRODUCTION_STAGE_LABELS['Pronto'], icon: PackageCheck, color: 'border-purple-500 bg-purple-50 text-purple-800', badge: 'bg-purple-100 text-purple-800' },
  { id: 'Entregue', title: PRODUCTION_STAGE_LABELS['Entregue'], icon: CheckCircle2, color: 'border-emerald-500 bg-emerald-50 text-emerald-800', badge: 'bg-emerald-100 text-emerald-800' },
];

// Finished orders pile up forever; show only the most recent ones in the last column.
const MAX_DELIVERED_SHOWN = 15;

export function KanbanBoard({ orders, onOpenOrder }: KanbanBoardProps) {
  const navigate = useNavigate();
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  // On the phone only one stage is shown at a time, picked from the tabs above the cards.
  const [mobileStage, setMobileStage] = useState<ProductionStage>('Aguardando Arte');

  // Quotes and cancelled orders are not production work.
  const boardOrders = orders.filter(o => {
    const s = getPaymentStatus(o.status);
    return s !== 'Cancelado' && s !== 'Orçamento';
  });
  const countFor = (stage: ProductionStage) => boardOrders.filter(o => getProductionStage(o) === stage).length;

  const handleMoveStage = async (orderId: string, currentStage: ProductionStage, direction: 'next' | 'prev') => {
    const currentIndex = STAGES.findIndex(s => s.id === currentStage);
    if (currentIndex === -1) return;

    let targetIndex = direction === 'next' ? currentIndex + 1 : currentIndex - 1;
    if (targetIndex < 0 || targetIndex >= STAGES.length) return;

    const newStage = STAGES[targetIndex].id;
    setUpdatingId(orderId);

    try {
      await updateDoc(doc(db, 'orders', orderId), {
        productionStage: newStage,
        updatedAt: new Date().toISOString()
      });
      toast.success(`Pedido movido para "${STAGES[targetIndex].title}"`);
    } catch (err) {
      console.error(err);
      toast.error("Erro ao mover o pedido.");
    } finally {
      setUpdatingId(null);
    }
  };

  // Same effect as choosing "Pago" in the order details: receipt + revenue in Contabilidade.
  const handleMarkPaid = async (order: any) => {
    setUpdatingId(order.id);
    try {
      const paidAt = order.paidAt || new Date().toISOString();
      await updateDoc(doc(db, 'orders', order.id), {
        status: 'Pago',
        paidAt,
        receipt: buildReceipt(order, 'Pago'),
        updatedAt: new Date().toISOString()
      });
      toast.success('Pedido marcado como pago.');
      const res = await syncOrderToAccounting({ ...order, paidAt });
      if (res.success) toast.success('Receita lançada na Contabilidade.');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao marcar o pedido como pago.');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="space-y-4">
      {/* Stage tabs (phone only) */}
      <div className="lg:hidden -mx-4 px-4 flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none]">
        {STAGES.map(stage => {
          const StageIcon = stage.icon;
          const active = mobileStage === stage.id;
          return (
            <button
              key={stage.id}
              onClick={() => setMobileStage(stage.id)}
              className={`shrink-0 flex items-center gap-1.5 pl-3 pr-2 py-2 rounded-full text-xs font-bold border transition-colors ${
                active ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200'
              }`}
            >
              <StageIcon size={14} />
              {stage.title}
              <span className={`min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-black flex items-center justify-center ${active ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>
                {countFor(stage.id)}
              </span>
            </button>
          );
        })}
      </div>

      {/* Kanban Grid Columns */}
      <div className="grid grid-cols-1 lg:grid-cols-5 gap-4 pb-6">
        {STAGES.map((stage, stageIdx) => {
          const StageIcon = stage.icon;
          const allStageOrders = boardOrders.filter(o => getProductionStage(o) === stage.id);
          const stageOrders = stage.id === 'Entregue' ? allStageOrders.slice(0, MAX_DELIVERED_SHOWN) : allStageOrders;

          return (
            <div
              key={stage.id}
              className={`${mobileStage === stage.id ? 'flex' : 'hidden'} lg:flex flex-col lg:bg-slate-100/80 lg:rounded-2xl lg:p-3 lg:border lg:border-slate-200/80 lg:max-h-[75vh] min-w-0`}
            >
              {/* Column Header */}
              <div className="hidden lg:flex items-center justify-between pb-3 border-b border-slate-200 mb-3 shrink-0 px-1">
                <div className="flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-xl flex items-center justify-center ${stage.badge}`}>
                    <StageIcon size={15} />
                  </div>
                  <h3 className="font-extrabold text-xs text-slate-800 uppercase tracking-tight line-clamp-1">
                    {stage.title}
                  </h3>
                </div>
                <span className="bg-white border border-slate-200 text-slate-700 text-xs font-black px-2 py-0.5 rounded-full shadow-2xs">
                  {allStageOrders.length}
                </span>
              </div>

              {/* Order Cards List */}
              <div className="flex-1 lg:overflow-y-auto space-y-3 lg:pr-1">
                {stageOrders.length === 0 ? (
                  <div className="text-center py-10 border-2 border-dashed border-slate-200 rounded-2xl text-slate-400 text-xs font-medium">
                    Nenhum pedido nesta etapa
                  </div>
                ) : (
                  stageOrders.map((order) => (
                    <div
                      key={order.id}
                      className="bg-white rounded-3xl lg:rounded-2xl p-4 lg:p-3.5 border border-slate-200 shadow-xs hover:shadow-md transition-all space-y-3 group relative"
                    >
                      {/* Top Bar */}
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-black text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-100 font-mono">
                          #{order.id.slice(0, 8)}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {order.displayDate || (order.createdAt?.seconds ? new Date(order.createdAt.seconds * 1000).toLocaleDateString('pt-BR') : '')}
                        </span>
                      </div>

                      {/* Customer Name */}
                      <div>
                        <h4 className="font-bold text-xs text-slate-900 flex items-center gap-1.5 truncate">
                          <User size={13} className="text-slate-400 shrink-0" />
                          {order.customer || 'Cliente Balcão'}
                        </h4>
                        {order.phone && (
                          <span className="text-[10px] text-slate-500 font-medium block pl-5">
                            {order.phone}
                          </span>
                        )}
                      </div>

                      {/* Items Preview */}
                      <div className="bg-slate-50 p-2 rounded-xl text-[11px] text-slate-600 font-medium space-y-1 border border-slate-100">
                        {order.items?.slice(0, 2).map((item: any, idx: number) => (
                          <div key={idx} className="flex justify-between items-center truncate">
                            <span className="truncate">{item.quantity}x {item.name}</span>
                            <span className="font-bold text-slate-800 text-[10px] shrink-0 ml-1">
                              {formatPrice(item.price * item.quantity)}
                            </span>
                          </div>
                        ))}
                        {order.items?.length > 2 && (
                          <span className="text-[10px] text-blue-600 font-bold block pt-1">
                            + {order.items.length - 2} outro(s) item(ns)
                          </span>
                        )}
                      </div>

                      {/* Price & Delivery Badge */}
                      <div className="flex items-center justify-between pt-1">
                        <div>
                          <span className="text-[9px] uppercase font-bold text-slate-400 block">Total</span>
                          <strong className="text-sm font-black text-slate-900">
                            {formatPrice(order.total || 0)}
                          </strong>
                        </div>

                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-slate-100 text-slate-700 uppercase">
                          {order.shippingMode || 'Retirada'}
                        </span>
                      </div>

                      {/* Payment situation (same information as the Pedidos table) */}
                      {isPaidStatus(getPaymentStatus(order.status)) ? (
                        <div className="flex items-center gap-1.5 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-lg px-2 py-1">
                          <DollarSign size={12} /> {getPaymentStatus(order.status) === 'Enviado' ? 'Pago e enviado' : 'Pago'}
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-1.5 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-100 rounded-lg px-2 py-1">
                          <span className="flex items-center gap-1"><AlertCircle size={12} /> Aguardando pagamento</span>
                          <button
                            onClick={() => handleMarkPaid(order)}
                            disabled={updatingId === order.id}
                            className="px-2 py-1 lg:p-0 text-emerald-700 hover:text-emerald-900 hover:underline disabled:opacity-50"
                            title="Marca como Pago, gera o recibo e lança a receita na Contabilidade"
                          >
                            Marcar pago
                          </button>
                        </div>
                      )}

                      {/* Action Stage Switcher Buttons */}
                      <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-1">
                        {stageIdx > 0 ? (
                          <button
                            onClick={() => handleMoveStage(order.id, stage.id, 'prev')}
                            disabled={updatingId === order.id}
                            className="px-3 py-2 lg:p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-xl lg:rounded-lg text-xs lg:text-[10px] font-bold transition-colors flex items-center gap-1"
                            title="Voltar Etapa"
                          >
                            <ArrowLeft size={13} /> Voltar
                          </button>
                        ) : <div />}

                        <button
                          onClick={() => (onOpenOrder ? onOpenOrder(order) : navigate('/admin/orders'))}
                          className="px-2 py-2 lg:p-0 text-xs lg:text-[10px] font-bold text-blue-600 hover:text-blue-800 hover:underline"
                        >
                          Detalhes
                        </button>

                        {stageIdx < STAGES.length - 1 ? (
                          <button
                            onClick={() => handleMoveStage(order.id, stage.id, 'next')}
                            disabled={updatingId === order.id}
                            className="px-4 py-2 lg:p-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl lg:rounded-lg text-xs lg:text-[10px] font-bold transition-colors flex items-center gap-1 shadow-xs"
                            title="Avançar Etapa"
                          >
                            <span className="lg:hidden">{STAGES[stageIdx + 1].title}</span>
                            <span className="hidden lg:inline">Avançar</span> <ArrowRight size={13} />
                          </button>
                        ) : <div />}
                      </div>

                    </div>
                  ))
                )}
              </div>

              {allStageOrders.length > stageOrders.length && (
                <p className="text-[10px] text-slate-500 font-medium text-center pt-2 shrink-0">
                  Mostrando os {stageOrders.length} mais recentes. Veja todos na Tabela.
                </p>
              )}

            </div>
          );
        })}
      </div>
    </div>
  );
}
