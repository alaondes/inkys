import { TrendingUp } from 'lucide-react';
import type { PricingRulesConfig } from '../../../../lib/pricingUtils';
import { formatBRL, getPanelFixedCostPct } from '../utils';
import type { ProductFormData } from './types';

function CostLine({ label, title, value }: { label: string; title?: string; value: number }) {
  return (
    <div className="flex items-center justify-between py-1 border-b border-dashed border-purple-100/50">
      <span className="flex items-center gap-1.5 font-bold" title={title}>
        {label}
      </span>
      <span className="font-extrabold text-purple-950">
        R$ {formatBRL(value)}
      </span>
    </div>
  );
}

/** "Custo Real Total do Produto": direct costs plus taxes, fees and allocated fixed costs. */
export function RealCostPanel({ formData, rules }: { formData: ProductFormData; rules: PricingRulesConfig | undefined }) {
  const cost = formData.costPrice || 0;
  const pkg = formData.packagingCost !== undefined ? formData.packagingCost : (rules?.defaultPackagingCost ?? 2.00);
  const totalDirect = cost + pkg;

  const price = formData.price || 0;
  const taxPct = rules?.taxRatePct || 6;
  const gatewayPct = rules?.gatewayFeePct || 4;
  const commissionPct = rules?.commissionPct || 0;
  const fixedCostPct = getPanelFixedCostPct(rules);

  const taxAmount = (price * taxPct) / 100;
  const gatewayAmount = (price * gatewayPct) / 100;
  const commissionAmount = (price * commissionPct) / 100;
  const fixedCostAmount = (price * fixedCostPct) / 100;

  const totalCostReal = totalDirect + taxAmount + gatewayAmount + commissionAmount + fixedCostAmount;

  return (
    <div className="col-span-2 bg-purple-50/60 border border-purple-100 rounded-2xl p-4.5 space-y-3.5 shadow-sm">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 pb-2.5 border-b border-purple-100">
        <div>
          <h5 className="text-xs font-black text-purple-950 uppercase tracking-wider flex items-center gap-1.5">
            📊 Custo Real Total do Produto (Soma Tudo)
          </h5>
          <p className="text-[10px] text-purple-700/80 font-semibold">Preço de compra + embalagem + taxas + custos fixos rateados</p>
        </div>
        <span className="text-sm font-black text-purple-950 bg-purple-100/80 px-3 py-1.5 rounded-xl border border-purple-200">
          R$ {formatBRL(totalCostReal)}
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2 text-[11px] text-purple-900/90">
        <CostLine label="🛠️ Insumos / Compra (Fornecedor):" value={cost} />
        <CostLine label="📦 Embalagem Selecionada:" value={pkg} />
        <CostLine label={`🧾 Impostos (${taxPct}%):`} title="Impostos sobre Nota Fiscal" value={taxAmount} />
        <CostLine label={`💳 Taxas Cartão/Gateway (${gatewayPct}%):`} title="Taxas de Maquininha e Gateway" value={gatewayAmount} />
        <CostLine label={`👥 Comissões (${commissionPct}%):`} title="Comissões de Vendedores e Marketplaces" value={commissionAmount} />
        <CostLine label={`🏠 Custo Fixo Rateado (${fixedCostPct.toFixed(1)}%):`} title="Rateio de Custos Fixos (Aluguel, Água/Luz, Salários, Mkt, ERP, etc)" value={fixedCostAmount} />
      </div>

      <div className="text-[9px] text-purple-600/90 font-semibold italic bg-purple-100/30 p-2 rounded-lg border border-purple-100/40">
        * Este painel soma automaticamente as Despesas Fixas (Aluguel, Água, Luz, Internet, Salários/Pró-labore, Marketing, Sistemas/Contabilidade e Outras) e as taxas variáveis faturadas. Quando você as altera nas configurações, o Custo Real atualiza em todos os produtos instantaneamente.
      </div>
    </div>
  );
}

/** "Demonstrativo do Preço (DRE Real-time)": what is left per sale, by card and by PIX. */
export function RealtimeDrePanel({ formData, rules }: { formData: ProductFormData; rules: PricingRulesConfig | undefined }) {
  const price = formData.price || 0;
  const cost = formData.costPrice || 0;
  const pkg = formData.packagingCost || 0;
  const totalDirectCost = cost + pkg;

  const taxPct = rules?.taxRatePct || 6;
  const gatewayPct = rules?.gatewayFeePct || 4;
  const commissionPct = rules?.commissionPct || 0;
  const fixedCostPct = getPanelFixedCostPct(rules);

  const totalVariablePct = taxPct + gatewayPct + commissionPct + fixedCostPct;
  const variableCostsVal = (price * totalVariablePct) / 100;
  const realProfit = price - totalDirectCost - variableCostsVal;
  const realMarginPct = price > 0 ? (realProfit / price) * 100 : 0;

  const pixFeePct = rules?.pixFeeRatePct ?? 0.99;
  const totalVariablePixPct = taxPct + pixFeePct + commissionPct + fixedCostPct;
  const variableCostsPixVal = (price * totalVariablePixPct) / 100;
  const realProfitPix = price - totalDirectCost - variableCostsPixVal;
  const realMarginPixPct = price > 0 ? (realProfitPix / price) * 100 : 0;

  return (
    <div className="col-span-2 bg-gradient-to-br from-slate-900 to-slate-950 text-white rounded-2xl p-4 mt-2 space-y-3.5 border border-slate-800 shadow-lg">
      <div className="flex items-center justify-between border-b border-slate-800 pb-2">
        <span className="text-xs font-black uppercase tracking-wider text-purple-400 flex items-center gap-1.5">
          <TrendingUp size={14} /> Demonstrativo do Preço (DRE Real-time)
        </span>
        <span className="text-[10px] text-gray-400 font-bold lowercase">
          Para preço de venda: R$ {formatBRL(price)}
        </span>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-center">
        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
          <span className="text-[9px] text-gray-400 uppercase font-bold block mb-0.5">Custos Diretos</span>
          <span className="text-xs font-extrabold text-red-400 block">
            R$ {formatBRL(totalDirectCost)}
          </span>
          <span className="text-[9px] text-gray-500 font-semibold italic block">
            Custo + Embalagem
          </span>
        </div>

        <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
          <span className="text-[9px] text-gray-400 uppercase font-bold block mb-0.5">Variáveis & Taxas</span>
          <span className="text-[10px] font-extrabold text-amber-400 block leading-tight">
            Card: R$ {formatBRL(variableCostsVal)} ({totalVariablePct.toFixed(1)}%)
          </span>
          <span className="text-[10px] font-extrabold text-emerald-400 block leading-tight">
            PIX: R$ {formatBRL(variableCostsPixVal)} ({totalVariablePixPct.toFixed(1)}%)
          </span>
        </div>

        <ProfitTile label="Sobra Cartão" labelClass="text-purple-300" profit={realProfit} marginPct={realMarginPct} />
        <ProfitTile label="Sobra PIX" labelClass="text-emerald-300" profit={realProfitPix} marginPct={realMarginPixPct} />
      </div>
    </div>
  );
}

function ProfitTile({ label, labelClass, profit, marginPct }: { label: string; labelClass: string; profit: number; marginPct: number }) {
  const positive = profit >= 0;
  return (
    <div className="bg-slate-900/60 p-2.5 rounded-xl border border-slate-800">
      <span className={`text-[9px] ${labelClass} uppercase font-black block mb-0.5`}>{label}</span>
      <span className={`text-xs font-black block ${positive ? 'text-emerald-400' : 'text-rose-400'}`}>
        R$ {formatBRL(profit)}
      </span>
      <span className={`text-[9px] font-bold uppercase block ${positive ? 'text-emerald-500' : 'text-rose-500'}`}>
        Margem: {marginPct.toFixed(1)}%
      </span>
    </div>
  );
}
