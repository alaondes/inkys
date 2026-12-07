import { Tags, Lock, RefreshCw } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useSettings } from '../../../../context/SettingsContext';
import { calculateSuggestedPriceFromProfitVal } from '../../../../lib/pricingUtils';
import { computeRulesBasedPrice, formatBRL, maskBRLCurrency, maskedPrice, parseBRLCurrency } from '../utils';
import { RealCostPanel, RealtimeDrePanel } from './PricingPanels';
import { ProductFormTabProps, inputClass, labelClass } from './types';
import { useCollection } from '../../../hooks/useCollection';
import { materialUnitCost, usageCost, MaterialUsage } from '../../../utils/materialStock';

/** "Precificação & Custos": raw materials, cost, packaging, profit, prices and DRE panels. */
export function PricingTab({ formData, setFormData }: ProductFormTabProps) {
  const { settings } = useSettings();
  const rules = settings?.pricingRules;
  const defaultPkg = rules?.defaultPackagingCost !== undefined ? rules.defaultPackagingCost : 2.00;
  const { items: stockMaterials } = useCollection<any>('materials');
  const usesMaterials = (formData.selectedMaterialIds || []).length > 0 || (formData.materialUsage || []).length > 0;

  const isPrecedingFieldsFilled = !!(
    formData.name?.trim() &&
    formData.category &&
    ((formData.costPrice !== undefined && formData.costPrice > 0) || usesMaterials)
  );

  /** When a desired profit is set, the selling price follows the suggested price; otherwise it is kept. */
  const followSuggested = (currentPrice: number | undefined, cost: number, pkg: number, profit: number) => {
    const suggested = calculateSuggestedPriceFromProfitVal(cost, rules, pkg, profit);
    return profit > 0 && suggested > 0 ? Math.round(suggested * 100) / 100 : currentPrice;
  };

  const toggleMaterial = (materialId: string, isChecked: boolean) => {
    const currentIds = [...(formData.selectedMaterialIds || [])];
    const newIds = isChecked ? currentIds.filter(id => id !== materialId) : [...currentIds, materialId];

    // Total materials cost (insumos de Financeiro + materiais do Estoque)
    const newCostSum = settings.rawMaterials!
      .filter(m => newIds.includes(m.id))
      .reduce((sum, m) => sum + m.cost, 0) + usageCost(formData.materialUsage, stockMaterials);

    const pkg = formData.packagingCost || 0;
    const profit = formData.desiredProfit || 0;

    setFormData(prev => ({
      ...prev,
      selectedMaterialIds: newIds,
      costPrice: newCostSum > 0 ? newCostSum : undefined,
      price: followSuggested(prev.price, newCostSum, pkg, profit)
    }));
  };

  const setUsage = (materialId: string, rawQty: string) => {
    const qty = rawQty === '' ? 0 : Math.max(0, Number(rawQty.replace(',', '.')) || 0);
    const others = (formData.materialUsage || []).filter(u => u.materialId !== materialId);
    const usage: MaterialUsage[] = qty > 0 ? [...others, { materialId, qty }] : others;
    const raw = (settings.rawMaterials || []).filter(m => (formData.selectedMaterialIds || []).includes(m.id)).reduce((s, m) => s + m.cost, 0);
    const total = raw + usageCost(usage, stockMaterials);
    const pkg = formData.packagingCost !== undefined ? formData.packagingCost : defaultPkg;
    const profit = formData.desiredProfit || 0;
    setFormData(prev => ({
      ...prev,
      materialUsage: usage,
      costPrice: total > 0 ? Math.round(total * 100) / 100 : undefined,
      price: followSuggested(prev.price, total, pkg, profit)
    }));
  };

  const handleCostChange = (raw: string) => {
    const costVal = raw !== '' ? parseBRLCurrency(raw) : undefined;
    const pkg = formData.packagingCost !== undefined ? formData.packagingCost : defaultPkg;
    const profit = formData.desiredProfit || 0;

    setFormData(prev => ({
      ...prev,
      costPrice: costVal,
      price: followSuggested(prev.price, costVal || 0, pkg, profit)
    }));
  };

  const handlePackagingChange = (val: string) => {
    let costVal: number | undefined = undefined;
    if (val === 'default') {
      costVal = rules?.defaultPackagingCost ?? 2.00;
    } else if (val === 'none') {
      costVal = 0;
    } else {
      const selectedModel = settings.packagingModels?.find(m => m.id === val);
      costVal = selectedModel ? selectedModel.cost : undefined;
    }

    const cost = formData.costPrice || 0;
    const profit = formData.desiredProfit || 0;

    setFormData(prev => ({
      ...prev,
      selectedPackagingId: val,
      packagingCost: costVal,
      price: followSuggested(prev.price, cost, costVal !== undefined ? costVal : 0, profit)
    }));
  };

  const handleProfitChange = (raw: string) => {
    const profitVal = raw !== '' ? parseBRLCurrency(raw) : undefined;
    const cost = formData.costPrice || 0;
    const pkg = formData.packagingCost !== undefined ? formData.packagingCost : defaultPkg;

    setFormData(prev => ({
      ...prev,
      desiredProfit: profitVal,
      price: followSuggested(prev.price, cost, pkg, profitVal || 0)
    }));
  };

  const handleSuggestPrice = () => {
    const roundedPrice = computeRulesBasedPrice(formData, settings);
    setFormData({ ...formData, price: roundedPrice });
    toast.success(`Preço sugerido calculado: R$ ${formatBRL(roundedPrice)}`);
  };

  return (
    <>
      {/* Materiais do Estoque */}
      {stockMaterials.length > 0 && (
        <div className="col-span-2 bg-emerald-50/50 border border-emerald-100 rounded-2xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-emerald-950">
            <Tags size={16} className="text-emerald-600" />
            <span className="text-xs font-black uppercase tracking-wider">Materiais do Estoque</span>
          </div>
          <p className="text-[10px] text-emerald-800">
            Informe quanto de cada material este produto usa. O custo é somado automaticamente e o estoque baixa quando o pedido é pago.
          </p>
          <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
            {stockMaterials.slice().sort((a, b) => (a.name || '').localeCompare(b.name || '')).map(mat => {
              const used = (formData.materialUsage || []).find(u => u.materialId === mat.id);
              return (
                <div key={mat.id} className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-bold ${used ? 'bg-emerald-100/70 border-emerald-300' : 'bg-white border-gray-200'}`}>
                  <div className="flex-1 min-w-0">
                    <p className="truncate text-gray-900">{mat.name}</p>
                    <p className="text-[10px] font-semibold text-gray-500">R$ {formatBRL(materialUnitCost(mat))} por {String(mat.useUnit || 'un').toLowerCase()} · estoque {Number(mat.stock) || 0}</p>
                  </div>
                  <input
                    type="number" min={0} step="any" inputMode="decimal"
                    value={used?.qty ?? ''}
                    onChange={e => setUsage(mat.id, e.target.value)}
                    placeholder="0"
                    aria-label={`Quantidade de ${mat.name}`}
                    className="w-20 bg-white border border-gray-200 rounded-lg p-2 text-sm outline-none text-right shrink-0"
                  />
                  <span className="text-[10px] text-gray-500 w-10 shrink-0">{String(mat.useUnit || 'un').toLowerCase()}</span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Insumos */}
      {settings?.rawMaterials && settings.rawMaterials.length > 0 && (
        <div className="col-span-2 bg-purple-50/50 border border-purple-100 rounded-2xl p-4 space-y-3 shadow-2xs">
          <div className="flex items-center gap-1.5 text-purple-950">
            <Tags size={16} className="text-purple-600" />
            <span className="text-xs font-black uppercase tracking-wider">Composição de Custo por Insumos</span>
          </div>
          <p className="text-[10px] text-purple-800">
            Selecione as matérias-primas e insumos para somar no custo deste produto automaticamente:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
            {settings.rawMaterials.map(mat => {
              const isChecked = (formData.selectedMaterialIds || []).includes(mat.id);
              return (
                <label
                  key={mat.id}
                  className={`flex items-center justify-between p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer select-none ${
                    isChecked
                      ? 'bg-purple-100/80 border-purple-300 text-purple-950'
                      : 'bg-white border-gray-200 text-gray-700 hover:bg-gray-50'
                  }`}
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleMaterial(mat.id, isChecked)}
                      className="accent-purple-600"
                    />
                    <span>{mat.name}</span>
                  </div>
                  <span className={isChecked ? 'text-purple-700' : 'text-emerald-600'}>
                    R$ {formatBRL(mat.cost)}
                  </span>
                </label>
              );
            })}
          </div>

          {usesMaterials && (
            <div className="text-[11px] font-extrabold text-purple-900 bg-purple-100/50 p-2 rounded-lg flex justify-between items-center">
              <span>Total Insumos Selecionados:</span>
              <span className="text-xs font-black">
                R$ {formatBRL(formData.costPrice || 0)}
              </span>
            </div>
          )}
        </div>
      )}

      {/* Preço de Custo */}
      <div className="space-y-1 col-span-2 sm:col-span-1">
        <div className="flex justify-between items-center">
          <label className={labelClass}>Preço de Custo (R$)</label>
          <span className="text-[9px] text-gray-400 font-semibold lowercase">(fornecedor)</span>
        </div>
        <div className="relative">
          <input
            type="text"
            disabled={usesMaterials}
            value={maskedPrice(formData.costPrice)}
            onChange={e => handleCostChange(e.target.value)}
            className={`w-full border rounded-lg p-3 text-sm outline-none font-bold ${
              usesMaterials
                ? 'bg-purple-50 border-purple-200 text-purple-700 cursor-not-allowed pl-9'
                : 'bg-gray-50 border-gray-200 text-gray-900 focus:border-[var(--color-primary)]'
            }`}
            placeholder="Ex: 12,00 (Opcional)"
          />
          {usesMaterials && (
            <span className="absolute left-3 top-3.5 text-purple-500">
              <Lock size={14} />
            </span>
          )}
        </div>
        {usesMaterials && (
          <p className="text-[9px] text-purple-600 font-bold mt-1">Calculado de forma automática pelos insumos</p>
        )}
      </div>

      {/* Modelo de Embalagem */}
      <div className="space-y-1 col-span-2 sm:col-span-1">
        <div className="flex justify-between items-center">
          <label className={labelClass}>Modelo de Embalagem</label>
          <span className="text-[9px] text-gray-400 font-semibold lowercase">
            (Soma no custo)
          </span>
        </div>
        <select
          value={formData.selectedPackagingId || 'default'}
          onChange={e => handlePackagingChange(e.target.value)}
          className={`${inputClass} font-semibold text-gray-800`}
        >
          <option value="default">Embalagem Padrão (R$ {formatBRL(rules?.defaultPackagingCost ?? 2.00)})</option>
          <option value="none">Nenhuma Embalagem (R$ 0,00)</option>
          {settings.packagingModels?.map(model => (
            <option key={model.id} value={model.id}>
              {model.name} (R$ {formatBRL(model.cost)})
            </option>
          ))}
        </select>
      </div>

      {isPrecedingFieldsFilled ? (
        <>
          <RealCostPanel formData={formData} rules={rules} />

          {/* Lucro Desejado */}
          <div className="space-y-1 col-span-2 sm:col-span-1">
            <div className="flex justify-between items-center">
              <label className="text-[10px] uppercase font-bold text-emerald-700">Lucro Desejado (R$)</label>
              <span className="text-[9px] text-emerald-600 font-bold lowercase">
                (Valor líquido limpo)
              </span>
            </div>
            <input
              type="text"
              value={maskedPrice(formData.desiredProfit)}
              onChange={e => handleProfitChange(e.target.value)}
              className="w-full bg-emerald-50/50 border border-emerald-200 rounded-lg p-3 text-sm focus:border-emerald-500 outline-none font-bold text-emerald-700"
              placeholder="Ex: 10,00"
            />
          </div>

          {/* Preço de Venda */}
          <div className="space-y-1 col-span-2 sm:col-span-1">
            <div className="flex justify-between items-center">
              <label className={labelClass}>Preço Venda (R$)</label>
              <button
                type="button"
                onClick={handleSuggestPrice}
                className="text-[9px] uppercase font-black text-emerald-600 hover:text-emerald-700 flex items-center gap-0.5"
                title="Calcular com base nas regras de precificação"
              >
                <RefreshCw size={10} /> Sugerir Preço
              </button>
            </div>
            <input
              required
              type="text"
              value={formData.price !== undefined ? maskBRLCurrency(Math.round(formData.price * 100).toString()) : ''}
              onChange={e => setFormData({ ...formData, price: parseBRLCurrency(e.target.value) })}
              className={`${inputClass} font-bold text-gray-900`}
              placeholder="Ex: 36,90"
            />
          </div>

          {/* Preço Promocional */}
          <div className="space-y-1 col-span-2 sm:col-span-1">
            <div className="flex justify-between items-center">
              <label className="text-[10px] uppercase font-bold text-red-600 flex items-center gap-1">
                <span>Valor Promocional (R$)</span>
              </label>
              <span className="text-[9px] text-gray-400 font-semibold lowercase">(Preço De / riscado)</span>
            </div>
            <input
              type="text"
              value={maskedPrice(formData.compareAtPrice)}
              onChange={e => {
                const raw = e.target.value;
                setFormData({ ...formData, compareAtPrice: raw === '' ? undefined : parseBRLCurrency(raw) });
              }}
              className="w-full bg-red-50/40 border border-red-200/80 rounded-lg p-3 text-sm focus:border-red-500 outline-none font-semibold"
              placeholder="Ex: 49,90 (Opcional)"
            />
          </div>

          <RealtimeDrePanel formData={formData} rules={rules} />
        </>
      ) : (
        <div className="col-span-2 bg-amber-50 border border-amber-200 rounded-2xl p-5 text-center space-y-2 shadow-2xs">
          <p className="text-xs font-black text-amber-950 uppercase tracking-wide flex items-center justify-center gap-1.5">
            ⚠️ Preencha os Dados de Cadastro Primeiro
          </p>
          <p className="text-[11px] text-amber-800/90 leading-relaxed max-w-sm mx-auto">
            O <strong>Preço de Venda</strong> e os <strong>Indicadores DRE</strong> só serão exibidos após você preencher o <strong>Nome do Produto</strong>, <strong>Categoria</strong> (aba Cadastro Geral) e o <strong>Preço de Custo / Insumos</strong>.
          </p>
        </div>
      )}
    </>
  );
}
