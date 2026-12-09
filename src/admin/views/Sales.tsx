import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, Search, Download, TrendingUp, Wallet, PackageOpen, Percent, ChevronDown, ChevronUp, ExternalLink, AlertTriangle, ShoppingBag } from 'lucide-react';
import toast from 'react-hot-toast';
import { formatPrice } from '../../data/products';
import { useSettings } from '../../context/SettingsContext';
import { useProducts } from '../../context/ProductContext';
import { defaultPricingRules, calculateEffectiveFixedCostPct } from '../../lib/pricingUtils';
import { PageHeader, StatCard, StatGrid, EmptyState, Pill } from '../components/ui';
import { inputCls, btnGhost } from '../components/Modal';
import { useCollection } from '../hooks/useCollection';

type Period = 'hoje' | '7d' | 'mes' | 'mesPassado' | 'ano' | 'tudo';
type Scope = 'pagas' | 'receber' | 'todas';

const PERIODS: { id: Period; label: string }[] = [
  { id: 'hoje', label: 'Hoje' }, { id: '7d', label: 'Últimos 7 dias' }, { id: 'mes', label: 'Este mês' },
  { id: 'mesPassado', label: 'Mês passado' }, { id: 'ano', label: 'Este ano' }, { id: 'tudo', label: 'Tudo' },
];

const ymd = (d: Date) => d.toLocaleDateString('en-CA');
const periodRange = (p: Period): [string, string] => {
  const now = new Date();
  const today = ymd(now);
  if (p === 'hoje') return [today, today];
  if (p === '7d') return [ymd(new Date(now.getTime() - 6 * 86400000)), today];
  if (p === 'mes') return [ymd(new Date(now.getFullYear(), now.getMonth(), 1)), today];
  if (p === 'mesPassado') return [ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), ymd(new Date(now.getFullYear(), now.getMonth(), 0))];
  if (p === 'ano') return [`${now.getFullYear()}-01-01`, today];
  return ['0000-01-01', '9999-12-31'];
};
const toDate = (v: any): string => {
  if (!v) return '';
  if (typeof v === 'string') { const t = Date.parse(v); return isNaN(t) ? v.slice(0, 10) : ymd(new Date(t)); }
  if (typeof v.seconds === 'number') return ymd(new Date(v.seconds * 1000));
  if (typeof v.toMillis === 'function') return ymd(new Date(v.toMillis()));
  return '';
};
const fmtDate = (d: string) => (d ? d.split('-').reverse().join('/') : '—');
const pct = (n: number) => `${n.toFixed(1).replace('.', ',')}%`;

interface Line { name: string; qty: number; price: number; unitCost: number; costKnown: boolean }
interface Sale {
  id: string; date: string; customer: string; paid: boolean; method: string; lines: Line[];
  itemsTotal: number; discount: number; shipping: number; total: number; base: number;
  productCost: number; packaging: number; tax: number; fee: number; feeLabel: string; commission: number;
  gross: number; fixed: number; net: number; margin: number; missingCost: boolean;
}

export function Sales() {
  const navigate = useNavigate();
  const { settings } = useSettings();
  const { products } = useProducts() as any;
  const { items: orders, loading } = useCollection<any>('orders');
  const [period, setPeriod] = useState<Period>('mes');
  const [scope, setScope] = useState<Scope>('pagas');
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const rules = { ...defaultPricingRules, ...(settings?.pricingRules || {}) };
  const fixedPct = calculateEffectiveFixedCostPct(rules as any);

  const sales = useMemo(() => {
    const byId: Record<string, any> = {};
    (products || []).forEach((p: any) => { byId[String(p.id)] = p; });
    const out: Sale[] = [];
    orders.forEach((o: any) => {
      const st = String(o.status || '');
      if (o.isQuote || ['Orçamento', 'Recusado', 'Expirado', 'Cancelado'].includes(st)) return;
      const paid = st === 'Pago' || st === 'Enviado';
      const date = paid ? (toDate(o.paidAt) || toDate(o.createdAt) || toDate(o.date)) : (toDate(o.createdAt) || toDate(o.date));
      const total = Number(o.total) || 0;
      const shipping = Number(o.shippingCost ?? o.shippingInfo?.cost ?? 0) || 0;
      const base = Math.max(0, total - shipping); // o frete cobrado é repassado à transportadora
      const lines: Line[] = (o.items || []).map((i: any) => {
        const prod = byId[String(i.id)];
        const known = i.costPrice !== undefined && i.costPrice !== null ? true : !!(prod && prod.costPrice > 0);
        const unitCost = Number(i.costPrice !== undefined && i.costPrice !== null ? i.costPrice : prod?.costPrice) || 0;
        return { name: i.name, qty: Number(i.quantity) || 1, price: Number(i.price) || 0, unitCost, costKnown: known };
      });
      const itemsTotal = lines.reduce((s, l) => s + l.price * l.qty, 0);
      const productCost = lines.reduce((s, l) => s + l.unitCost * l.qty, 0);
      const packaging = (o.items || []).reduce((s: number, i: any) => {
        const prod = byId[String(i.id)];
        const per = prod?.packagingCost !== undefined ? Number(prod.packagingCost) || 0 : (Number(rules.defaultPackagingCost) || 0);
        return s + per * (Number(i.quantity) || 1);
      }, 0) + (Number(rules.defaultShippingInCost) || 0) * (o.items || []).reduce((s: number, i: any) => s + (Number(i.quantity) || 1), 0);
      const method = String(o.paymentMethod || '');
      const isCash = /dinheiro|especie|espécie/i.test(method);
      const isPix = /pix/i.test(method);
      const feePct = isCash ? 0 : isPix ? (rules.pixFeeRatePct ?? 0.99) : (Number(rules.gatewayFeePct) || 0);
      const fee = total * (feePct / 100);
      const tax = base * ((Number(rules.taxRatePct) || 0) / 100);
      const commission = base * ((Number(rules.commissionPct) || 0) / 100);
      const gross = base - productCost - packaging - tax - fee - commission;
      const fixed = base * (fixedPct / 100);
      const net = gross - fixed;
      out.push({
        id: String(o.id), date, customer: o.customer || 'Cliente balcão', paid, method: method || (isPix ? 'Pix' : '—'), lines,
        itemsTotal, discount: Number(o.discount) || 0, shipping, total, base, productCost, packaging, tax, fee,
        feeLabel: isCash ? 'Dinheiro (sem taxa)' : isPix ? `Taxa Pix (${pct(Number(rules.pixFeeRatePct ?? 0.99))})` : `Taxa do cartão/gateway (${pct(Number(rules.gatewayFeePct) || 0)})`,
        commission, gross, fixed, net, margin: base > 0 ? (net / base) * 100 : 0,
        missingCost: lines.some(l => !l.costKnown),
      });
    });
    return out.sort((a, b) => b.date.localeCompare(a.date));
  }, [orders, products, rules.taxRatePct, rules.gatewayFeePct, rules.pixFeeRatePct, rules.commissionPct, rules.defaultPackagingCost, rules.defaultShippingInCost, fixedPct]);

  const [from, to] = periodRange(period);
  const term = q.trim().toLowerCase();
  const list = sales
    .filter(s => s.date >= from && s.date <= to)
    .filter(s => scope === 'todas' || (scope === 'pagas' ? s.paid : !s.paid))
    .filter(s => !term || s.id.toLowerCase().includes(term) || s.customer.toLowerCase().includes(term) || s.lines.some(l => l.name.toLowerCase().includes(term)));

  const sum = (f: (s: Sale) => number) => list.reduce((a, s) => a + f(s), 0);
  const revenue = sum(s => s.total);
  const costs = sum(s => s.productCost + s.packaging);
  const feesTaxes = sum(s => s.tax + s.fee + s.commission);
  const fixedTotal = sum(s => s.fixed);
  const netTotal = sum(s => s.net);
  const base = sum(s => s.base);
  const missing = list.filter(s => s.missingCost).length;

  const exportCsv = () => {
    if (!list.length) return toast.error('Não há vendas nesta lista.');
    const head = ['Data', 'Pedido', 'Cliente', 'Situação', 'Pagamento', 'Itens', 'Total', 'Frete', 'Custo produtos', 'Embalagem', 'Imposto', 'Taxa pagamento', 'Comissão', 'Lucro bruto', 'Custos fixos', 'Lucro líquido', 'Margem %'];
    const n = (v: number) => v.toFixed(2).replace('.', ',');
    const rows = list.map(s => [fmtDate(s.date), s.id, s.customer, s.paid ? 'Paga' : 'A receber', s.method, s.lines.map(l => `${l.qty}x ${l.name}`).join(' | '), n(s.total), n(s.shipping), n(s.productCost), n(s.packaging), n(s.tax), n(s.fee), n(s.commission), n(s.gross), n(s.fixed), n(s.net), n(s.margin)]);
    const esc = (v: string) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = '﻿' + [head, ...rows].map(r => r.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }));
    const a = document.createElement('a');
    a.href = url; a.download = `vendas-detalhadas-${ymd(new Date())}.csv`; a.click();
    URL.revokeObjectURL(url);
  };

  const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
    <button onClick={onClick} className={`px-4 py-2 rounded-full text-sm font-bold border whitespace-nowrap ${active ? 'bg-[var(--color-primary)] text-white border-transparent' : 'bg-white text-slate-700 border-slate-200'}`}>{children}</button>
  );
  const Row = ({ label, value, neg, bold, hint }: { label: string; value: number; neg?: boolean; bold?: boolean; hint?: string }) => (
    <div className={`flex justify-between gap-3 text-xs py-1 ${bold ? 'font-black text-slate-900 border-t border-slate-200 mt-1 pt-2' : 'text-slate-600'}`}>
      <span>{label}{hint ? <span className="text-slate-400"> · {hint}</span> : null}</span>
      <span className={bold ? (value >= 0 ? 'text-emerald-600' : 'text-red-600') : ''}>{neg ? '− ' : ''}{formatPrice(Math.abs(value))}</span>
    </div>
  );

  return (
    <div className="space-y-4 lg:space-y-6">
      <PageHeader icon={Receipt} title="Vendas detalhadas" subtitle="Cada venda com custos, taxas e o lucro líquido que sobrou."
        actions={<button className={btnGhost + ' bg-white flex items-center gap-2'} onClick={exportCsv}><Download size={16} /> Exportar planilha</button>} />

      <StatGrid>
        <StatCard icon={ShoppingBag} tone="blue" label="Faturamento" value={formatPrice(revenue)} hint={`${list.length} venda(s)`} />
        <StatCard icon={PackageOpen} tone="amber" label="Custo dos produtos" value={formatPrice(costs)} hint="material + embalagem" />
        <StatCard icon={Percent} tone="slate" label="Taxas e impostos" value={formatPrice(feesTaxes)} hint="imposto, pagamento, comissão" />
        <StatCard icon={Wallet} tone="violet" label="Custos fixos rateados" value={formatPrice(fixedTotal)} hint={`${pct(fixedPct)} da venda`} />
        <StatCard icon={TrendingUp} tone={netTotal >= 0 ? 'green' : 'red'} label="Lucro líquido" value={formatPrice(netTotal)} hint={base > 0 ? `margem ${pct((netTotal / base) * 100)}` : 'sem vendas no período'} />
        <StatCard icon={TrendingUp} tone="green" label="Lucro médio por venda" value={formatPrice(list.length ? netTotal / list.length : 0)} hint="já descontado tudo" />
      </StatGrid>

      {missing > 0 && (
        <div className="flex gap-3 items-start bg-amber-50 border border-amber-200 rounded-2xl p-3 text-xs text-amber-900">
          <AlertTriangle size={16} className="shrink-0 mt-0.5" />
          <p><b>{missing} venda(s)</b> têm item sem custo cadastrado, então o lucro delas aparece maior que o real. Preencha o "preço de custo" do produto em Produtos & Catálogo.</p>
        </div>
      )}

      <div className="grid sm:grid-cols-[1fr_auto] gap-2">
        <div className="relative">
          <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input className={inputCls + ' pl-9'} placeholder="Buscar por cliente, pedido ou produto..." value={q} onChange={e => setQ(e.target.value)} />
        </div>
        <select className={inputCls + ' sm:w-auto'} value={period} onChange={e => setPeriod(e.target.value as Period)}>
          {PERIODS.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
        </select>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
        <Chip active={scope === 'pagas'} onClick={() => setScope('pagas')}>Vendas pagas</Chip>
        <Chip active={scope === 'receber'} onClick={() => setScope('receber')}>A receber</Chip>
        <Chip active={scope === 'todas'} onClick={() => setScope('todas')}>Todas</Chip>
      </div>

      {loading ? (
        <p className="text-center text-sm text-slate-400 py-10">Carregando vendas...</p>
      ) : list.length === 0 ? (
        <EmptyState icon={Receipt} title="Nenhuma venda neste período" text="Troque o período ou o filtro. As vendas aparecem aqui assim que o pedido é pago." />
      ) : (
        <div className="space-y-2.5">
          {list.map(s => (
            <div key={s.id} className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
              <button onClick={() => setOpen(open === s.id ? null : s.id)} className="w-full text-left p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <p className="font-black text-slate-900 truncate">{s.customer}</p>
                  <p className="text-[11px] text-slate-500 truncate">{fmtDate(s.date)} · #{s.id.slice(0, 10)} · {s.method}</p>
                  <p className="text-[11px] text-slate-400 truncate">{s.lines.map(l => `${l.qty}x ${l.name}`).join(', ')}</p>
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-bold text-slate-700">{formatPrice(s.total)}</p>
                  <p className={`text-base font-black ${s.net >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>{formatPrice(s.net)}</p>
                  <p className="text-[10px] text-slate-400">lucro líquido · {pct(s.margin)}</p>
                </div>
                <div className="shrink-0 text-slate-400">{open === s.id ? <ChevronUp size={18} /> : <ChevronDown size={18} />}</div>
              </button>
              {open === s.id && (
                <div className="px-4 pb-4 border-t border-slate-100 pt-3 grid md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Itens vendidos</p>
                    {s.lines.map((l, i) => (
                      <div key={i} className="flex justify-between gap-3 text-xs py-1 text-slate-700">
                        <span>{l.qty}x {l.name} {!l.costKnown && <Pill tone="amber">sem custo</Pill>}</span>
                        <span className="text-right">{formatPrice(l.price * l.qty)}<span className="block text-[10px] text-slate-400">custo {formatPrice(l.unitCost * l.qty)}</span></span>
                      </div>
                    ))}
                    <div className="flex items-center gap-2 mt-3 flex-wrap">
                      {s.paid ? <Pill tone="green">Paga</Pill> : <Pill tone="amber">A receber</Pill>}
                      <button onClick={() => navigate('/admin/orders', { state: { openOrderId: s.id } })} className="text-xs font-bold text-slate-600 px-2.5 py-1.5 rounded-lg bg-slate-100 flex items-center gap-1"><ExternalLink size={13} /> Abrir pedido</button>
                    </div>
                  </div>
                  <div>
                    <p className="text-[11px] font-black uppercase tracking-wider text-slate-400 mb-1.5">Como chegamos no lucro</p>
                    <Row label="Total do pedido" value={s.total} />
                    {s.shipping > 0 && <Row label="Frete cobrado (repassado)" value={s.shipping} neg />}
                    <Row label="Receita da venda" value={s.base} bold />
                    <Row label="Custo dos produtos" value={s.productCost} neg />
                    <Row label="Embalagem" value={s.packaging} neg />
                    <Row label="Imposto" value={s.tax} neg hint={pct(Number(rules.taxRatePct) || 0)} />
                    <Row label={s.feeLabel} value={s.fee} neg />
                    {s.commission > 0 && <Row label="Comissão" value={s.commission} neg />}
                    <Row label="Lucro bruto" value={s.gross} bold />
                    <Row label="Custos fixos rateados" value={s.fixed} neg hint={pct(fixedPct)} />
                    <Row label="Lucro líquido" value={s.net} bold />
                    {s.discount > 0 && <p className="text-[10px] text-slate-400 mt-1">Esta venda teve {formatPrice(s.discount)} de desconto (já descontado no total).</p>}
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <p className="text-[11px] text-slate-400 leading-relaxed">
        O lucro líquido usa as taxas e custos fixos definidos em <b>Precificação, Pagamentos e Frete</b>. O frete cobrado do cliente é tratado como repasse à transportadora. A comissão do vendedor do RH é calculada à parte, em Gestão.
      </p>
    </div>
  );
}
