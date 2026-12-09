import { convertGoogleDriveUrl } from '../../lib/urlUtils';
import React, { useState, useEffect } from 'react';
import { collection, onSnapshot, doc, deleteDoc, getDocs, setDoc } from '../../lib/db';
import { subscribeShared } from '../hooks/sharedSnapshot';
import { db } from '../../lib/banco';
import { formatPrice } from '../../data/products';
import { Search, XCircle, FileText, Printer, CheckCircle, Trash2, Users, ShoppingBag, TrendingUp, Wallet, Download, Trophy, AlertTriangle, UserPlus, UserCheck, Plus, Edit2, MessageCircle } from 'lucide-react';
import { PageHeader, StatCard, StatGrid, EmptyState } from '../components/ui';
import toast from 'react-hot-toast';
import { useSettings } from '../../context/SettingsContext';

export function Customers() {
  const { settings } = useSettings();
  const [customers, setCustomers] = useState<any[]>([]);
  const [orders, setOrders] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<any | null>(null);
  const [selectedReceiptOrder, setSelectedReceiptOrder] = useState<any | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [form, setForm] = useState<{ id?: string; name: string; email: string; phone: string; birthDate?: string; notes: string } | null>(null);
  const [savingForm, setSavingForm] = useState(false);

  const waLink = (phone?: string) => {
    const d = (phone || '').replace(/\D/g, '');
    if (!d) return '';
    return 'https://wa.me/' + (d.startsWith('55') || d.length > 11 ? d : '55' + d);
  };
  const openNew = () => setForm({ name: '', email: '', phone: '', birthDate: '', notes: '' });
  const openEdit = (c: any) => setForm({ id: c.id, name: c.name || '', email: c.email || '', phone: c.phone || '', birthDate: c.birthDate || '', notes: c.notes || '' });

  const saveCustomer = async () => {
    if (!form) return;
    const name = form.name.trim();
    if (!name) { toast.error('Informe o nome do cliente.'); return; }
    const email = form.email.trim().toLowerCase();
    const phone = form.phone.trim();
    const id = (form.id || email || phone.replace(/\D/g, '') || name.toLowerCase()).replace(/\//g, '_');
    setSavingForm(true);
    try {
      // deleted:false também reativa um cliente que tenha sido excluído antes.
      await setDoc(doc(db, 'customers', id), { name, email, phone, birthDate: form.birthDate || '', notes: form.notes.trim(), deleted: false, updatedAt: new Date().toISOString() }, { merge: true });
      toast.success(form.id ? 'Cliente atualizado.' : 'Cliente cadastrado.');
      setForm(null);
      setSelectedCustomer(null);
    } catch (e) {
      console.error('Erro ao salvar cliente:', e);
      toast.error('Não foi possível salvar o cliente.');
    } finally {
      setSavingForm(false);
    }
  };

  const executeDeleteCustomer = async (customer: any, deleteOrders: boolean = false) => {
    try {
      const { writeBatch } = await import('../../lib/db');
      const batch = writeBatch(db);
      
      if (deleteOrders) {
        const customerOrders = orders.filter(o => {
          const oEmail = o.email?.toLowerCase().trim() || '';
          const oPhone = o.phone?.trim() || '';
          const oName = o.customer?.trim() || '';
          return (
            (customer.email && oEmail === customer.email) ||
            (customer.phone && oPhone === customer.phone) ||
            (customer.name && oName === customer.name) ||
            (oEmail || oPhone || oName) === customer.identifier
          );
        });
        customerOrders.forEach(o => {
          batch.delete(doc(db, 'orders', o.id));
        });
      }
      
      // Mark as deleted in customers collection so they don't reappear
      const cId = (customer.id || customer.identifier).replace(/\//g, '_');
      batch.set(doc(db, 'customers', cId), { deleted: true });
      
      await batch.commit();

      toast.success(deleteOrders ? 'Cliente e seus pedidos foram excluídos com sucesso!' : 'Cliente excluído com sucesso!');
      setSelectedCustomer(null);
    } catch (error) {
      console.error('Erro ao excluir cliente:', error);
      toast.error('Ocorreu um erro ao tentar excluir o cliente.');
    }
  };

  useEffect(() => {
    let active = true;
    let unsubOrders: () => void;
    let unsubCustomers: () => void;
    
    let ordersList: any[] = [];
    let customersList: any[] = [];

    const updateCombined = () => {
      if (!active) return;

      const customerMap = new Map();
      
      // Seed first with registered customers from 'customers' collection
      customersList.forEach(cust => {
        if (cust.deleted) return;
        
        const identifier = cust.email?.toLowerCase().trim() || cust.phone?.trim() || cust.name?.trim() || cust.identifier;
        if (!identifier) return;

        customerMap.set(identifier, {
          id: cust.id,
          identifier,
          email: cust.email || '',
          name: cust.name || 'Cliente',
          phone: cust.phone || '',
          notes: cust.notes || '',
          registered: true,
          totalSpent: 0,
          orderCount: 0,
          lastOrderDate: cust.updatedAt?.toDate ? cust.updatedAt.toDate() : new Date(0)
        });
      });

      // Aggregate state using order lists
      ordersList.forEach(order => {
        const email = order.email?.toLowerCase().trim();
        const phone = order.phone?.trim();
        const name = order.customer?.trim();
        const identifier = email || phone || name;

        if (!identifier) return;

        if (!customerMap.has(identifier)) {
          customerMap.set(identifier, {
            identifier,
            email: email || '',
            name: name || 'Cliente Sem Nome',
            phone: phone || '',
            totalSpent: 0,
            orderCount: 0,
            lastOrderDate: order.date?.toDate ? order.date.toDate() : new Date(0)
          });
        }

        const c = customerMap.get(identifier);

        // Cancelled and quotes are not added to stats, but they do NOT delete or hide the customer
        const orderDate = order.date?.toDate ? order.date.toDate() : new Date(0);
        if (order.status !== 'Cancelado' && order.status !== 'Orçamento') {
          c.totalSpent += (order.total || 0);
          c.orderCount += 1;
          if (orderDate.getTime() > 0 && (!c.firstOrderDate || orderDate < c.firstOrderDate)) c.firstOrderDate = orderDate;
          if (order.status === 'Pendente' && !order.closedAt) c.pendingTotal = (c.pendingTotal || 0) + (order.total || 0);
        }

        if (orderDate > c.lastOrderDate) {
          c.lastOrderDate = orderDate;
          // Cliente cadastrado: nome e telefone vêm do cadastro (que o lojista pode editar), não do último pedido.
          if (order.customer && !c.registered) c.name = order.customer;
          if (order.phone && !c.registered) c.phone = order.phone;
        }
      });
      
      setOrders(ordersList);
      setCustomers(Array.from(customerMap.values()).sort((a, b) => b.totalSpent - a.totalSpent));
    };

    unsubOrders = subscribeShared('orders', (snapshot) => {
      ordersList = snapshot.docs.map(doc => {
        const order = doc.data();
        let formattedDate = 'Data Indisponível';
        if (order.date?.toDate) {
          formattedDate = order.date.toDate().toLocaleDateString('pt-BR', {
            day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
          });
        }
        return {
          id: doc.id,
          ...order,
          dateFormatted: formattedDate
        };
      });
      updateCombined();
    }, (e) => { console.warn("Orders listener warning:", e); });

    unsubCustomers = subscribeShared('customers', (snapshot) => {
      customersList = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      updateCombined();
    }, (e) => { console.warn("Customers listener warning:", e); });

    return () => {
      active = false;
      if (unsubOrders) unsubOrders();
      if (unsubCustomers) unsubCustomers();
    };
  }, []);

  useEffect(() => {
    setShowDeleteConfirm(false);
  }, [selectedCustomer]);

  const filtered = customers.filter(c => c.name?.toLowerCase().includes(search.toLowerCase()) || c.email?.includes(search.toLowerCase()) || c.phone?.includes(search));

  const totalOrders = customers.reduce((n, c) => n + (c.orderCount || 0), 0);
  const totalSold = customers.reduce((n, c) => n + (c.totalSpent || 0), 0);
  const avgTicket = totalOrders > 0 ? totalSold / totalOrders : 0;
  const nowD = new Date();
  const activeCount = customers.filter(c => c.orderCount > 0 && (nowD.getTime() - c.lastOrderDate.getTime()) / 86400000 <= 90).length;
  const newInMonth = customers.filter(c => c.firstOrderDate && c.firstOrderDate.getMonth() === nowD.getMonth() && c.firstOrderDate.getFullYear() === nowD.getFullYear()).length;
  const withPending = customers.filter(c => (c.pendingTotal || 0) > 0).sort((a, b) => b.pendingTotal - a.pendingTotal);

  const exportCsv = () => {
    if (customers.length === 0) { toast.error('Nenhum cliente para exportar.'); return; }
    const esc = (v: any) => '"' + String(v ?? '').replace(/"/g, '""') + '"';
    const rows = [['Nome', 'E-mail', 'Telefone', 'Pedidos', 'Total gasto', 'Última compra'].map(esc).join(';')];
    customers.forEach(c => rows.push([c.name, c.email, c.phone, c.orderCount, String(c.totalSpent.toFixed(2)).replace('.', ','), c.lastOrderDate.getTime() > 0 ? c.lastOrderDate.toLocaleDateString('pt-BR') : ''].map(esc).join(';')));
    const blob = new Blob(['\ufeff' + rows.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'clientes.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Users} title="Clientes" subtitle="Quem já comprou na sua loja e quanto cada cliente gastou." actions={<div className="flex items-center gap-2"><button onClick={openNew} className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-900 text-sm font-black"><Plus size={16} /> Novo cliente</button><button onClick={exportCsv} className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-2xl bg-white border border-slate-200 text-slate-700 text-sm font-bold"><Download size={16} /> Exportar</button></div>} />

      <StatGrid>
        <StatCard icon={Users} tone="blue" label="Total de clientes" value={customers.length} />
        <StatCard icon={UserCheck} tone="green" label="Clientes ativos" value={activeCount} hint="compraram nos últimos 90 dias" />
        <StatCard icon={UserPlus} tone="violet" label="Novos no mês" value={newInMonth} />
        <StatCard icon={ShoppingBag} tone="violet" label="Pedidos" value={totalOrders} />
        <StatCard icon={TrendingUp} tone="amber" label="Ticket médio" value={formatPrice(avgTicket)} />
        <StatCard icon={Wallet} tone="green" label="Total vendido" value={formatPrice(totalSold)} />
      </StatGrid>

      {withPending.length > 0 && (
        <div className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4">
          <p className="flex items-center gap-2 font-black text-slate-900 mb-2"><AlertTriangle size={18} className="text-amber-500" /> Clientes com pendências</p>
          {withPending.map((c, i) => (
            <button key={i} onClick={() => setSelectedCustomer(c)} className="w-full flex items-center gap-3 py-2 text-left"><span className="flex-1 min-w-0 text-sm font-bold truncate">{c.name}</span><b className="text-sm text-amber-700">{formatPrice(c.pendingTotal)}</b></button>
          ))}
        </div>
      )}

      <div className="bg-white border border-slate-200/80 px-3.5 py-3 lg:p-4 rounded-2xl flex items-center gap-2.5 lg:gap-3">
        <Search className="text-gray-400 shrink-0" size={18} />
        <input
          type="text"
          placeholder="Buscar nome, e-mail ou telefone"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="bg-transparent border-none outline-none text-gray-900 text-sm font-semibold w-full placeholder-gray-400"
        />
      </div>

      {/* Phone: one card per customer */}
      <div className="lg:hidden space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 px-1">
          {filtered.length} cliente(s)
        </p>
        {filtered.map((c, i) => (
          <button
            key={i}
            onClick={() => setSelectedCustomer(c)}
            className="w-full bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-4 text-left active:scale-[0.99] transition-transform"
          >
            <div className="flex items-center gap-3">
              <span className="w-11 h-11 rounded-2xl bg-amber-100 text-amber-800 flex items-center justify-center text-base font-black shrink-0">
                {(c.name || '?').trim().charAt(0).toUpperCase() || '?'}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-900 truncate">{c.name || 'Cliente'}</span>
                <span className="block text-[11px] text-slate-500 font-medium truncate">
                  {[c.phone, c.email].filter(Boolean).join(' · ') || 'Sem contato'}
                </span>
              </span>
              <span className="text-base font-black text-slate-900 shrink-0">{formatPrice(c.totalSpent)}</span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-3 pl-14">
              <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-bold bg-blue-50 text-blue-600">
                {c.orderCount} pedido(s)
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                {c.lastOrderDate.getTime() > 0 ? 'Última compra ' + c.lastOrderDate.toLocaleDateString('pt-BR') : 'Sem compras'}
              </span>
            </div>
          </button>
        ))}
        {filtered.length === 0 && (
          <EmptyState icon={Users} title="Nenhum cliente encontrado" text={search ? "Tente buscar por outro nome, e-mail ou telefone." : "Os clientes aparecem aqui assim que fizerem o primeiro pedido."} />
        )}
      </div>

      {/* Computer: table */}
      <div className="hidden lg:block bg-white rounded-3xl overflow-hidden border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[700px]">
            <thead>
              <tr className="border-b border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="p-4 font-bold">Cliente</th>
                <th className="p-4 font-bold">Contato</th>
                <th className="p-4 font-bold text-center">Pedidos</th>
                <th className="p-4 font-bold text-right">Total Gasto</th>
                <th className="p-4 font-bold text-right">Última Compra</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filtered.map((c, i) => (
                <tr 
                  key={i} 
                  onClick={() => setSelectedCustomer(c)}
                  className="hover:bg-pink-50/10 cursor-pointer transition-colors"
                >
                  <td className="p-4">
                    <div className="font-bold text-gray-900 flex items-center gap-1.5">
                      {c.totalSpent > 0 && customers.indexOf(c) < 3 && <Trophy size={14} className="text-amber-500 shrink-0" aria-label={'Top ' + (customers.indexOf(c) + 1)} />}
                      {c.name}
                    </div>
                    <div className="text-xs text-gray-500">{c.email}</div>
                  </td>
                  <td className="p-4 text-sm text-gray-500">
                    <span className="inline-flex items-center gap-2">
                      {c.phone}
                      {waLink(c.phone) && (
                        <a href={waLink(c.phone)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} title="Chamar no WhatsApp" className="text-[#25D366] hover:text-[#1DA851]"><MessageCircle size={16} /></a>
                      )}
                    </span>
                  </td>
                  <td className="p-4 text-sm font-bold text-center">
                    <span className="bg-blue-50 text-blue-600 px-2.5 py-1 rounded-full">{c.orderCount}</span>
                  </td>
                  <td className="p-4 text-sm font-bold text-[var(--color-primary)] text-right">{formatPrice(c.totalSpent)}</td>
                  <td className="p-4 text-sm text-gray-500 text-right">{c.lastOrderDate.getTime() > 0 ? c.lastOrderDate.toLocaleDateString('pt-BR') : '—'}</td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-8 text-center text-gray-500">Nenhum cliente encontrado.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedCustomer && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4 text-gray-900">
          <div className="bg-white w-full max-w-2xl rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 relative border border-gray-200 shadow-xl flex flex-col max-h-[92dvh] sm:max-h-[90vh]">
            <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100 shrink-0">
              <div>
                <h3 className="text-xl font-bold uppercase tracking-wider text-gray-900">
                  Histórico de Pedidos
                </h3>
                <p className="text-sm text-gray-500">{selectedCustomer.name}{selectedCustomer.email ? ` (${selectedCustomer.email})` : ''}</p>
                <div className="flex flex-wrap items-center gap-2 mt-3">
                  <button type="button" onClick={() => openEdit(selectedCustomer)} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-50"><Edit2 size={13} /> Editar</button>
                  {waLink(selectedCustomer.phone) && (
                    <a href={waLink(selectedCustomer.phone)} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#25D366] hover:bg-[#1DA851] text-white text-xs font-bold"><MessageCircle size={13} /> WhatsApp</a>
                  )}
                </div>
                {selectedCustomer.notes && <p className="text-xs text-gray-600 bg-yellow-50 border border-yellow-200 rounded-lg p-2 mt-3 whitespace-pre-line"><b>Anotação:</b> {selectedCustomer.notes}</p>}
              </div>
              <button 
                onClick={() => setSelectedCustomer(null)} 
                className="text-gray-400 hover:text-gray-900"
              >
                <XCircle size={24} />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto space-y-4 pr-2">
              {orders
                .filter(o => {
                  const oEmail = o.email?.toLowerCase().trim() || '';
                  const oPhone = o.phone?.trim() || '';
                  const oName = o.customer?.trim() || '';
                  return (
                    (selectedCustomer.email && oEmail === selectedCustomer.email) ||
                    (selectedCustomer.phone && oPhone === selectedCustomer.phone) ||
                    (selectedCustomer.name && oName === selectedCustomer.name) ||
                    (oEmail || oPhone || oName) === selectedCustomer.identifier
                  );
                })
                .map((order, idx) => (
                  <div key={idx} className="border border-gray-200 rounded-xl p-4 bg-gray-50/50 space-y-3">
                    <div className="flex justify-between items-start">
                      <div>
                        <p className="text-xs font-mono text-[var(--color-primary)] font-bold"># {order.id}</p>
                        <p className="text-xs text-gray-500 mt-0.5">{order.dateFormatted}</p>
                      </div>
                      <div className="text-right">
                        <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold ${
                          order.status === 'Pendente' ? 'bg-yellow-100 text-yellow-600' :
                          order.status === 'Pago' ? 'bg-blue-100 text-blue-600' :
                          order.status === 'Enviado' ? 'bg-green-100 text-green-600' :
                          'bg-red-100 text-red-600'
                        }`}>
                          {order.status}
                        </span>
                        <p className="text-sm font-bold text-gray-900 mt-1">{formatPrice(order.total)}</p>
                      </div>
                    </div>

                    <div className="border-t border-gray-100 pt-2.5">
                      <p className="text-[10px] uppercase font-bold text-gray-400 mb-1.5">Itens comprados</p>
                      <div className="space-y-1.5">
                        {order.items?.map((item: any, i: number) => (
                          <div key={i} className="flex justify-between text-xs text-gray-700">
                            <span>{item.quantity}x {item.name}</span>
                            <span className="font-semibold">{formatPrice(item.price * item.quantity)}</span>
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-2">
                      {order.trackingCode && (
                        <div className="flex-1 bg-white border border-gray-100 p-2 rounded-lg text-xs flex justify-between items-center min-w-[120px]">
                          <span className="text-gray-500">Rastreio:</span>
                          <span className="font-mono font-bold text-gray-700">{order.trackingCode}</span>
                        </div>
                      )}
                      {(order.receipt || order.status === 'Enviado') && (
                        <button
                          type="button"
                          onClick={() => setSelectedReceiptOrder(order)}
                          className="flex items-center justify-center gap-1.5 px-3 py-2 bg-green-50 hover:bg-green-100 border border-green-200 rounded-lg text-xs font-bold text-green-700 transition-colors"
                        >
                          <FileText size={14} /> Ver Recibo
                        </button>
                      )}
                    </div>
                  </div>
                ))}
            </div>

            <div className="pt-4 border-t border-gray-100 shrink-0 mt-4">
              {showDeleteConfirm ? (
                <div className="bg-red-50 border border-red-200 p-4 rounded-xl space-y-3">
                  <p className="text-xs font-bold text-red-800 uppercase tracking-wider flex items-center gap-1.5">
                    ⚠️ Atenção: Confirmar Exclusão
                  </p>
                  <p className="text-xs text-red-700 leading-relaxed">
                    Deseja realmente excluir o cliente <strong>"{selectedCustomer.name}"</strong>? Isso apagará permanentemente todos os <strong>{selectedCustomer.orderCount}</strong> pedidos vinculados ao e-mail <strong>{selectedCustomer.email}</strong>. Esta ação não pode ser desfeita.
                  </p>
                  <div className="flex gap-2.5 justify-end">
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(false)}
                      className="px-3.5 py-2 text-xs font-black uppercase tracking-wider bg-white border border-gray-200 text-gray-700 hover:bg-gray-50 rounded-lg transition-colors"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => executeDeleteCustomer(selectedCustomer, false)}
                      className="px-3.5 py-2 text-xs font-black uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Trash2 size={13} /> Apenas o Cliente
                    </button>
                    <button
                      type="button"
                      onClick={() => executeDeleteCustomer(selectedCustomer, true)}
                      className="px-3.5 py-2 text-xs font-black uppercase tracking-wider bg-red-800 hover:bg-red-900 text-white rounded-lg transition-colors flex items-center gap-1"
                    >
                      <Trash2 size={13} /> Cliente + Pedidos
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex justify-between items-center">
                  <button
                    type="button"
                    onClick={() => setShowDeleteConfirm(true)}
                    className="px-4 py-2 text-xs font-bold uppercase tracking-wider bg-red-600 hover:bg-red-700 text-white rounded-xl flex items-center gap-1.5 transition-all"
                  >
                    <Trash2 size={14} /> Excluir Cliente
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedCustomer(null)}
                    className="px-6 py-2 text-sm font-bold uppercase tracking-wider bg-gray-950 text-white rounded-xl hover:bg-gray-800 transition-all"
                  >
                    Fechar
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {selectedReceiptOrder && (
        <div className="fixed inset-0 bg-black/60 backdrop-blur-xs z-[60] flex items-center justify-center p-4 print:p-0 print:bg-white print:static print:z-0 text-gray-900">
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
                <FileText className="text-green-600" size={20} /> Recibo do Pedido #{selectedReceiptOrder.id.substring(0, 8)}
              </h3>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="flex items-center gap-1.5 bg-gray-900 hover:bg-gray-800 text-white text-xs font-bold uppercase tracking-wider px-3.5 py-2 rounded-lg transition-colors"
                >
                  <Printer size={14} /> Imprimir / PDF
                </button>
                <button 
                  onClick={() => setSelectedReceiptOrder(null)} 
                  className="text-gray-400 hover:text-gray-900 p-1"
                >
                  <XCircle size={24} />
                </button>
              </div>
            </div>

            {/* Receipt Printable Content */}
            <div className="flex-1 overflow-y-auto pr-1 print:overflow-visible print:pr-0">
              <div id="printable-receipt-area" className="bg-white p-6 rounded-xl border border-gray-100 text-gray-800 min-h-[500px] print:border-none print:p-0">
                
                {/* Store Header */}
                <div className="flex justify-between items-start border-b-2 border-gray-800 pb-6 mb-6">
                  <div>
                    {settings.logoUrl ? (
                      <img src={convertGoogleDriveUrl(settings.logoUrl || undefined)} alt="Logo" className="h-14 object-contain mb-2" referrerPolicy="no-referrer" />
                    ) : (
                      <h2 className="text-xl font-black text-pink-600 tracking-tighter uppercase mb-2">
                        {settings.storeName || 'Minha Loja'}
                      </h2>
                    )}
                    {settings.whatsappNumber && <p className="text-xs text-gray-600 font-medium">WhatsApp: {settings.whatsappNumber}</p>}
                  </div>
                  <div className="text-right">
                    <h1 className="text-2xl font-black uppercase tracking-widest text-gray-300 mb-1">
                      Recibo
                    </h1>
                    <p className="text-xs"><strong>Data:</strong> {selectedReceiptOrder.receipt?.date || selectedReceiptOrder.dateFormatted || new Date().toLocaleDateString('pt-BR')}</p>
                    <p className="text-xs"><strong>Pedido ID:</strong> #{selectedReceiptOrder.id}</p>
                  </div>
                </div>

                {/* Client Info */}
                <div className="mb-6 bg-gray-50 p-4 rounded-lg print:bg-transparent print:p-0 print:border-b print:border-gray-200 print:rounded-none">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-gray-500 mb-1">Cliente:</h3>
                  <p className="text-base font-bold text-gray-900">{selectedReceiptOrder.receipt?.customerName || selectedReceiptOrder.customer}</p>
                  {(selectedReceiptOrder.receipt?.customerDoc || selectedReceiptOrder.shippingInfo?.cpf) && (
                    <p className="text-xs text-gray-600 mt-1 font-medium">CPF/CNPJ: {selectedReceiptOrder.receipt?.customerDoc || selectedReceiptOrder.shippingInfo?.cpf}</p>
                  )}
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto mb-6">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b-2 border-gray-800 text-xs font-bold uppercase tracking-wider text-gray-500">
                        <th className="py-2.5 pl-2">Descrição</th>
                        <th className="py-2.5 text-center w-16">Qtd</th>
                        <th className="py-2.5 text-right w-24">Unit.</th>
                        <th className="py-2.5 text-right pr-2 w-24">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(selectedReceiptOrder.receipt?.items || selectedReceiptOrder.items?.map((i: any) => ({ description: i.name, quantity: i.quantity, unitPrice: i.price })) || []).map((item: any, idx: number) => (
                        <tr key={idx} className="border-b border-gray-100 text-sm">
                          <td className="py-2.5 pl-2 font-medium text-gray-900">{item.description}</td>
                          <td className="py-2.5 text-center text-gray-600">{item.quantity}</td>
                          <td className="py-2.5 text-right text-gray-600">{formatPrice(item.unitPrice)}</td>
                          <td className="py-2.5 text-right pr-2 font-bold text-gray-900">{formatPrice(item.quantity * item.unitPrice)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Totals */}
                <div className="flex justify-end mb-8">
                  <div className="w-60 space-y-2 text-sm">
                    <div className="flex justify-between text-gray-600">
                      <span>Subtotal:</span>
                      <span>
                        {formatPrice(
                          (selectedReceiptOrder.receipt?.items || selectedReceiptOrder.items?.map((i: any) => ({ description: i.name, quantity: i.quantity, unitPrice: i.price })) || [])
                            .reduce((sum: number, item: any) => sum + (item.quantity * item.unitPrice), 0)
                        )}
                      </span>
                    </div>
                    {(selectedReceiptOrder.receipt?.discount || selectedReceiptOrder.shippingInfo?.couponDiscount) ? (
                      <div className="flex justify-between text-red-500">
                        <span>Desconto:</span>
                        <span>-{formatPrice(selectedReceiptOrder.receipt?.discount || selectedReceiptOrder.shippingInfo?.couponDiscount || 0)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-lg font-black border-t border-gray-800 pt-2 text-gray-900">
                      <span>Total:</span>
                      <span>{formatPrice(selectedReceiptOrder.receipt?.total || selectedReceiptOrder.total)}</span>
                    </div>
                  </div>
                </div>

                {/* Notes */}
                <div className="mt-8 text-xs text-gray-500 border-t border-gray-100 pt-4">
                  <p className="font-bold uppercase tracking-wider text-gray-400 mb-1">Observações:</p>
                  <p className="whitespace-pre-line text-gray-600">{selectedReceiptOrder.receipt?.notes || `Recibo gerado automaticamente para o pedido #${selectedReceiptOrder.id} finalizado e enviado.`}</p>
                </div>

                {/* Sign-off */}
                <div className="mt-16 pt-6 border-t border-gray-200 text-center text-xs text-gray-500">
                  <p>Recebemos o valor acima especificado, referente à prestação de serviços / venda de produtos.</p>
                  <div className="mt-8 flex justify-center">
                    {settings.logoUrl ? (
                      <img src={convertGoogleDriveUrl(settings.logoUrl)} alt="Assinatura" className="h-16 object-contain opacity-80" referrerPolicy="no-referrer" />
                    ) : (
                      <div className="h-16"></div>
                    )}
                  </div>
                </div>

              </div>
            </div>

          </div>
        </div>
      )}

      {form && (
        <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[60] flex items-end sm:items-center justify-center sm:p-4 text-gray-900">
          <div className="bg-white w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 border border-gray-200 shadow-xl max-h-[92dvh] overflow-y-auto">
            <div className="flex justify-between items-center mb-5">
              <h3 className="text-lg font-bold uppercase tracking-wider">{form.id ? 'Editar cliente' : 'Novo cliente'}</h3>
              <button onClick={() => setForm(null)} className="text-gray-400 hover:text-gray-900" aria-label="Fechar"><XCircle size={24} /></button>
            </div>
            <div className="space-y-3">
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500">Nome *</label>
                <input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-[var(--color-primary)]" autoFocus />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Telefone / WhatsApp</label>
                  <input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-[var(--color-primary)]" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">E-mail</label>
                  <input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-[var(--color-primary)]" />
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500">Aniversário (opcional)</label>
                <input type="date" value={form.birthDate || ''} onChange={e => setForm({ ...form, birthDate: e.target.value })} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-[var(--color-primary)]" />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase font-bold text-gray-500">Anotação (só a equipe vê)</label>
                <textarea value={form.notes} onChange={e => setForm({ ...form, notes: e.target.value })} rows={3} placeholder="Ex: prefere retirar na loja, aniversário em março..." className="w-full bg-yellow-50 border border-yellow-200 rounded-lg p-2.5 text-sm outline-none focus:border-yellow-400 resize-y" />
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setForm(null)} disabled={savingForm} className="px-4 py-2 text-sm font-bold uppercase tracking-wider text-gray-500 hover:text-gray-900">Cancelar</button>
              <button onClick={saveCustomer} disabled={savingForm} className="px-5 py-2 text-sm font-bold uppercase tracking-wider bg-gray-950 text-white rounded-xl hover:bg-gray-800 disabled:opacity-50">{savingForm ? 'Salvando...' : 'Salvar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
