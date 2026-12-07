import React from 'react';
import { X, PieChart, Package, Receipt, Building2 } from 'lucide-react';
import { formatPrice, Product } from '../../../data/products';
import { useSettings } from '../../../context/SettingsContext';
import { calculateActualProductProfitability } from '../../../lib/pricingUtils';
import { formatBRL } from './utils';

function CostRow({ icon, label, value, valueClass = 'text-gray-900', last = false }: { icon: React.ReactNode; label: React.ReactNode; value: number; valueClass?: string; last?: boolean }) {
  return (
    <div className={`flex justify-between items-center py-1${last ? '' : ' border-b border-slate-200/60'}`}>
      <span className="text-gray-600 flex items-center gap-1.5 font-medium">
        {icon} {label}
      </span>
      <span className={`font-bold ${valueClass}`}>R$ {formatBRL(value)}</span>
    </div>
  );
}

/** "Formação de Preço e Lucro" — per-unit DRE of a saved product. */
export function ProfitBreakdownModal({ product, onClose }: { product: Product; onClose: () => void }) {
  const { settings } = useSettings();
  const rules = settings?.pricingRules;
  const prof = calculateActualProductProfitability(product.price, product.costPrice || 0, rules, product.packagingCost, undefined, product.desiredProfit);

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 z-50 animate-in fade-in duration-200">
      <div className="bg-white rounded-3xl max-w-lg w-full p-6 shadow-2xl border border-gray-100 space-y-6 relative overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between pb-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center font-black">
              <PieChart size={22} />
            </div>
            <div>
              <h3 className="font-extrabold text-lg text-gray-900">Formação de Preço e Lucro</h3>
              <p className="text-xs text-gray-500 font-medium">{product.name} {product.sku ? `(${product.sku})` : ''}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-xl transition-all"
          >
            <X size={20} />
          </button>
        </div>

        {/* Analysis Body */}
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="bg-slate-900 text-white p-4 rounded-2xl shadow-sm">
              <span className="text-[10px] text-slate-400 uppercase font-extrabold tracking-wider block">Preço de Venda</span>
              <span className="text-2xl font-black text-white">{formatPrice(prof.sellingPrice)}</span>
            </div>
            <div className="bg-emerald-950 text-white p-4 rounded-2xl border border-emerald-800 shadow-sm">
              <span className="text-[10px] text-emerald-300 uppercase font-extrabold tracking-wider block">Lucro Líquido Real</span>
              <span className="text-2xl font-black text-emerald-400">R$ {formatBRL(prof.netProfit)}</span>
              <span className="text-[10px] text-emerald-200 block font-bold mt-0.5">{prof.marginPct.toFixed(1)}% de margem limpa</span>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between pb-2 border-b border-slate-200">
              <span className="font-extrabold text-slate-800 uppercase tracking-wider text-[11px]">Custo Total Absoluto</span>
              <span className="text-sm font-black text-slate-900">R$ {formatBRL(prof.totalCost)}</span>
            </div>

            <div className="space-y-2 pt-1">
              <CostRow icon={<Package size={14} className="text-blue-600" />} label="Matéria-prima / Fornecedor" value={prof.baseCost} />
              <CostRow icon={<Package size={14} className="text-blue-500" />} label="Embalagens e Etiquetas (Fixas)" value={prof.packagingCost} />
              {prof.shippingInCost > 0 && (
                <CostRow icon={<Package size={14} className="text-blue-400" />} label="Frete de Entrada (Fornecedor)" value={prof.shippingInCost} />
              )}
              <CostRow icon={<Receipt size={14} className="text-amber-600" />} label={`Impostos Nota Fiscal (${rules?.taxRatePct ?? 6}%)`} value={prof.taxAmount} valueClass="text-amber-700" />
              <CostRow icon={<Receipt size={14} className="text-amber-500" />} label={`Taxas de Cartão/Gateway (${rules?.gatewayFeePct ?? 4}%)`} value={prof.gatewayFeeAmount} valueClass="text-amber-700" />
              <CostRow icon={<Receipt size={14} className="text-emerald-500" />} label={`Taxa do PIX (${rules?.pixFeeRatePct ?? 0.99}%)`} value={prof.pixFeeAmount} valueClass="text-emerald-700" />
              {prof.commissionAmount > 0 && (
                <CostRow icon={<Receipt size={14} className="text-purple-500" />} label={`Comissão de Vendas (${rules?.commissionPct}%)`} value={prof.commissionAmount} valueClass="text-purple-700" />
              )}
              <CostRow icon={<Building2 size={14} className="text-purple-600" />} label="Rateio de Custos Fixos (Aluguel, Luz, Salários)" value={prof.fixedCostAmount} valueClass="text-purple-700" last />
            </div>
          </div>

          <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-xs text-emerald-950 space-y-2">
            <span className="font-extrabold block text-emerald-900">Resultado Financeiro por Unidade:</span>
            <div className="text-[11px] text-emerald-800 leading-relaxed space-y-1">
              <p>
                💳 <strong>Venda em Cartão:</strong> Sobra <strong className="text-emerald-950 font-extrabold">R$ {formatBRL(prof.netProfit)} ({prof.marginPct.toFixed(1)}%)</strong> de lucro líquido.
              </p>
              <p>
                💸 <strong>Venda em PIX:</strong> Sobra <strong className="text-emerald-950 font-extrabold">R$ {formatBRL(prof.netProfitPix)} ({prof.marginPctPix.toFixed(1)}%)</strong> de lucro líquido.
              </p>
            </div>
          </div>
        </div>

        <div className="pt-2 border-t border-gray-100 flex justify-end">
          <button
            onClick={onClose}
            className="bg-gray-900 text-white font-bold text-xs uppercase px-5 py-2.5 rounded-xl hover:bg-gray-800 transition-all cursor-pointer"
          >
            Fechar
          </button>
        </div>
      </div>
    </div>
  );
}
