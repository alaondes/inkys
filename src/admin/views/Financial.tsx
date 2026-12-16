import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { 
  Calculator, 
  CreditCard, 
  Truck, 
  Save, 
  Banknote, 
  Percent, 
  DollarSign, 
  TrendingUp, 
  Home, 
  Zap, 
  Users, 
  Megaphone, 
  Laptop, 
  Building2, 
  HelpCircle, 
  CheckCircle2, 
  Receipt, 
  ShieldCheck,
  Plus,
  Trash2,
  Package,
  Layers,
  ArrowRight,
  Tags
} from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useProducts } from '../../context/ProductContext';
import { calculateSuggestedPrice, defaultPricingRules, PricingRulesConfig } from '../../lib/pricingUtils';

export function Financial() {
  const { settings, updateSettings } = useSettings();
  const { products, setProducts } = useProducts();

  const [activeTab, setActiveTab] = useState<'precificacao' | 'pagamentos' | 'frete'>('precificacao');

  // Precificação Fixa State
  const [pricingRules, setPricingRules] = useState<PricingRulesConfig>({
    taxRatePct: settings.pricingRules?.taxRatePct ?? 6,
    gatewayFeePct: settings.pricingRules?.gatewayFeePct ?? 4,
    fixedCostPct: settings.pricingRules?.fixedCostPct ?? 10,
    desiredProfitPct: settings.pricingRules?.desiredProfitPct ?? 20,
    commissionPct: settings.pricingRules?.commissionPct ?? 0,
    pixFeeRatePct: settings.pricingRules?.pixFeeRatePct ?? 0.99,
    defaultPackagingCost: settings.pricingRules?.defaultPackagingCost ?? 2.00,
    defaultShippingInCost: settings.pricingRules?.defaultShippingInCost ?? 0.00,
    useCalculatedFixedCost: settings.pricingRules?.useCalculatedFixedCost ?? true,
    rentCostMonthly: settings.pricingRules?.rentCostMonthly ?? 1200,
    utilitiesCostMonthly: settings.pricingRules?.utilitiesCostMonthly ?? 400,
    salariesCostMonthly: settings.pricingRules?.salariesCostMonthly ?? 3000,
    marketingCostMonthly: settings.pricingRules?.marketingCostMonthly ?? 500,
    softwareAccountingCostMonthly: settings.pricingRules?.softwareAccountingCostMonthly ?? 300,
    otherFixedCostsMonthly: settings.pricingRules?.otherFixedCostsMonthly ?? 100,
    estimatedMonthlyRevenue: settings.pricingRules?.estimatedMonthlyRevenue ?? 50000,
  });
  const [simCost, setSimCost] = useState<number>(20);
  const [rawMaterials, setRawMaterials] = useState<{ id: string; name: string; cost: number }[]>(settings.rawMaterials || []);
  const [packagingModels, setPackagingModels] = useState<{ id: string; name: string; cost: number }[]>(settings.packagingModels || []);

  useEffect(() => {
    if (settings.rawMaterials) {
      setRawMaterials(settings.rawMaterials);
    }
  }, [settings.rawMaterials]);

  useEffect(() => {
    if (settings.packagingModels) {
      setPackagingModels(settings.packagingModels);
    }
  }, [settings.packagingModels]);

  // Pagamentos State
  const [paymentMethods, setPaymentMethods] = useState(settings.paymentMethods || { pix: true, credit: true, debit: true, boleto: false });
  const [pixDiscountPct, setPixDiscountPct] = useState<number>(Math.round((settings.pixDiscount ?? 0.10) * 100));
  const [installments, setInstallments] = useState<number>(settings.installments || 2);

  // Frete State
  const [freeShippingThreshold, setFreeShippingThreshold] = useState<number>(settings.freeShippingThreshold || 0);
  const [fixedShippingRates, setFixedShippingRates] = useState<Record<string, number>>(
    settings.fixedShippingRates || { 'SP': 15.90, 'RJ': 20.00 }
  );
  const [newStateUf, setNewStateUf] = useState('');
  const [newStateRate, setNewStateRate] = useState('');

  const [toastMessage, setToastMessage] = useState<{ message: string; type: 'success' | 'error' } | null>(null);

  useEffect(() => {
    if (settings.pricingRules) {
      setPricingRules({
        taxRatePct: settings.pricingRules.taxRatePct ?? 6,
        gatewayFeePct: settings.pricingRules.gatewayFeePct ?? 4,
        fixedCostPct: settings.pricingRules.fixedCostPct ?? 10,
        desiredProfitPct: settings.pricingRules.desiredProfitPct ?? 20,
        commissionPct: settings.pricingRules.commissionPct ?? 0,
        pixFeeRatePct: settings.pricingRules.pixFeeRatePct ?? 0.99,
        defaultPackagingCost: settings.pricingRules.defaultPackagingCost ?? 2.00,
        defaultShippingInCost: settings.pricingRules.defaultShippingInCost ?? 0.00,
        useCalculatedFixedCost: true,
        rentCostMonthly: settings.pricingRules.rentCostMonthly ?? 1200,
        utilitiesCostMonthly: settings.pricingRules.utilitiesCostMonthly ?? 400,
        salariesCostMonthly: settings.pricingRules.salariesCostMonthly ?? 3000,
        marketingCostMonthly: settings.pricingRules.marketingCostMonthly ?? 500,
        softwareAccountingCostMonthly: settings.pricingRules.softwareAccountingCostMonthly ?? 300,
        otherFixedCostsMonthly: settings.pricingRules.otherFixedCostsMonthly ?? 100,
        estimatedMonthlyRevenue: settings.pricingRules.estimatedMonthlyRevenue ?? 50000,
      });
    }
    if (settings.paymentMethods) setPaymentMethods(settings.paymentMethods);
    if (settings.pixDiscount !== undefined) setPixDiscountPct(Math.round(settings.pixDiscount * 100));
    if (settings.installments) setInstallments(settings.installments);
    if (settings.freeShippingThreshold !== undefined) setFreeShippingThreshold(settings.freeShippingThreshold);
    if (settings.fixedShippingRates) setFixedShippingRates(settings.fixedShippingRates);
  }, [settings]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const applyPricingRulesToAllProductsAutomatically = async (rules: PricingRulesConfig) => {
    if (!products || products.length === 0) return 0;
    
    // Calculate effective fixed cost pct:
    let effectiveFixedCostPct = 0;
    if (rules.estimatedMonthlyRevenue && rules.estimatedMonthlyRevenue > 100) {
      const rent = rules.rentCostMonthly || 0;
      const utilities = rules.utilitiesCostMonthly || 0;
      const salaries = rules.salariesCostMonthly || 0;
      const marketing = rules.marketingCostMonthly || 0;
      const software = rules.softwareAccountingCostMonthly || 0;
      const other = rules.otherFixedCostsMonthly || 0;
      const totalFixed = rent + utilities + salaries + marketing + software + other;
      effectiveFixedCostPct = (totalFixed / rules.estimatedMonthlyRevenue) * 100;
    }

    const taxRatePct = rules.taxRatePct || 0;
    const gatewayFeePct = rules.gatewayFeePct || 0;
    const commissionPct = rules.commissionPct || 0;
    const defaultPackagingCost = rules.defaultPackagingCost !== undefined ? rules.defaultPackagingCost : 2.00;
    const defaultProfitPct = rules.desiredProfitPct !== undefined ? rules.desiredProfitPct : 20;

    let updatedCount = 0;
    const updatedProducts = products.map(p => {
      const product = p as any;
      const costPrice = Number(product.costPrice) || 0;
      
      const customPackaging = product.selectedPackagingId === 'none' ? 0 : (
        product.selectedPackagingId === 'default' || !product.selectedPackagingId ? (
          product.packagingCost !== undefined ? Number(product.packagingCost) : (rules.defaultPackagingCost !== undefined ? Number(rules.defaultPackagingCost) : defaultPackagingCost)
        ) : (
          (packagingModels || []).find((m: any) => m.id === product.selectedPackagingId)?.cost ?? (
            product.packagingCost !== undefined ? Number(product.packagingCost) : (rules.defaultPackagingCost !== undefined ? Number(rules.defaultPackagingCost) : defaultPackagingCost)
          )
        )
      );
      
      const profitVal = product.desiredProfit !== undefined ? Number(product.desiredProfit) : undefined;
      const desiredProfitPct = product.desiredProfitPct !== undefined ? Number(product.desiredProfitPct) : defaultProfitPct;
      
      let newPrice = 0;
      
      if (profitVal !== undefined && profitVal > 0) {
        // Calculate from profit value
        const sumPct = Math.min(99, Math.max(0, taxRatePct + gatewayFeePct + commissionPct + effectiveFixedCostPct));
        const divisor = Math.max(0.01, 1 - (sumPct / 100));
        newPrice = (costPrice + customPackaging + profitVal) / divisor;
      } else {
        // Calculate from percentage
        const sumPct = Math.min(99, Math.max(0, taxRatePct + gatewayFeePct + commissionPct + effectiveFixedCostPct + desiredProfitPct));
        const divisor = Math.max(0.01, 1 - (sumPct / 100));
        newPrice = (costPrice + customPackaging) / divisor;
      }
      
      const roundedPrice = Math.round(newPrice * 100) / 100;
      if (roundedPrice > 0 && roundedPrice !== product.price) {
        updatedCount++;
        return {
          ...p,
          price: roundedPrice
        };
      }
      return p;
    });

    if (updatedCount > 0) {
      await setProducts(updatedProducts);
    }
    return updatedCount;
  };

  const handlePricingRuleChange = (key: keyof PricingRulesConfig, value: number | boolean) => {
    setPricingRules(prev => ({ ...prev, [key]: value }));
  };

  const handleSavePricingRules = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const loadToast = toast.loading('Salvando despesas fixas e recalculando catálogo...');
    try {
      const updatedRules = { ...pricingRules, useCalculatedFixedCost: true };
      await updateSettings({ pricingRules: updatedRules, rawMaterials: rawMaterials, packagingModels: packagingModels });
      const updatedCount = await applyPricingRulesToAllProductsAutomatically(updatedRules);
      
      toast.dismiss(loadToast);
      if (updatedCount > 0) {
        toast.success(`Regras de precificação salvas! ${updatedCount} produto(s) recalculado(s) com sucesso.`);
      } else {
        toast.success('Regras de precificação e despesas fixas salvas com sucesso!');
      }
    } catch (error) {
      console.error(error);
      toast.dismiss(loadToast);
      toast.error('Erro ao salvar no banco.');
    }
  };

  const handleSavePaymentMethods = async () => {
    try {
      await updateSettings({ 
        paymentMethods, 
        pixDiscount: pixDiscountPct / 100, 
        installments 
      });
      showToast('Configurações de pagamento atualizadas com sucesso!');
    } catch (error) {
      showToast('Erro ao salvar pagamentos.', 'error');
    }
  };

  // Embalagem de cada tipo de produto para o frete dos Correios (mesmos valores de partida do servidor)
  const PERFIS_FRETE: [string, string][] = [['caneca', 'Caneca'], ['azulejo', 'Azulejo'], ['camiseta', 'Camiseta'], ['outros', 'Outros produtos']];
  const PERFIS_PADRAO: Record<string, { weight: number; length: number; width: number; height: number }> = {
    caneca: { weight: 0.6, length: 12, width: 12, height: 12 },
    azulejo: { weight: 0.5, length: 20, width: 20, height: 5 },
    camiseta: { weight: 0.3, length: 30, width: 25, height: 5 },
    outros: { weight: 0.5, length: 20, width: 15, height: 10 },
  };
  const [originCep, setOriginCep] = useState<string>(settings.originCep || '71884300');
  const [freightProfiles, setFreightProfiles] = useState<Record<string, { weight: number; length: number; width: number; height: number }>>(
    { ...PERFIS_PADRAO, ...(settings.freightProfiles || {}) }
  );
  const setPerfil = (tipo: string, campo: 'weight' | 'length' | 'width' | 'height', v: string) =>
    setFreightProfiles(prev => ({ ...prev, [tipo]: { ...prev[tipo], [campo]: parseFloat(v.replace(',', '.')) || 0 } }));

  const handleSaveShipping = async (e: React.FormEvent) => {
    e.preventDefault();
    const cepLimpo = originCep.replace(/\D/g, '');
    if (cepLimpo.length !== 8) { showToast('O CEP de origem precisa ter 8 números.', 'error'); return; }
    if (Object.values(freightProfiles).some(p => !(p.weight > 0 && p.length > 0 && p.width > 0 && p.height > 0))) {
      showToast('Preencha peso e tamanho de todos os tipos (maiores que zero).', 'error'); return;
    }
    try {
      await updateSettings({
        freeShippingThreshold,
        fixedShippingRates,
        originCep: cepLimpo,
        freightProfiles
      });
      showToast('Configurações de frete salvas com sucesso!');
    } catch (error) {
      showToast('Erro ao salvar frete.', 'error');
    }
  };

  const handleAddStateRate = () => {
    const uf = newStateUf.trim().toUpperCase();
    const rate = parseFloat(newStateRate);
    if (!uf || uf.length !== 2) {
      toast.error('Informe uma sigla de estado (UF) válida com 2 letras.');
      return;
    }
    if (isNaN(rate) || rate < 0) {
      toast.error('Informe um valor de frete válido.');
      return;
    }
    setFixedShippingRates(prev => ({ ...prev, [uf]: rate }));
    setNewStateUf('');
    setNewStateRate('');
  };

  const handleRemoveStateRate = (uf: string) => {
    setFixedShippingRates(prev => {
      const copy = { ...prev };
      delete copy[uf];
      return copy;
    });
  };

  // Metrics
  const totalFixedExpenses = (pricingRules.rentCostMonthly || 0) + 
    (pricingRules.utilitiesCostMonthly || 0) + 
    (pricingRules.salariesCostMonthly || 0) + 
    (pricingRules.marketingCostMonthly || 0) + 
    (pricingRules.softwareAccountingCostMonthly || 0) + 
    (pricingRules.otherFixedCostsMonthly || 0);

  const revenueEst = pricingRules.estimatedMonthlyRevenue || 1;
  const fixedRatePct = (totalFixedExpenses / revenueEst) * 100;

  return (
    <div className="space-y-8 max-w-6xl mx-auto animate-in fade-in duration-500 pb-12">
      
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-200/80 shadow-2xs">
        <div>
          <div className="flex items-center gap-2.5 text-emerald-600 font-extrabold text-xs uppercase tracking-wider mb-1">
            <DollarSign size={20} className="bg-emerald-100 p-1 rounded-lg" /> Módulo Financeiro
          </div>
          <h2 className="text-2xl font-black text-gray-900 tracking-tight">Precificação, Pagamentos e Frete</h2>
          <p className="text-gray-500 text-sm mt-0.5">
            Gerencie precificação com custos fixos, métodos de pagamento e regras de frete da sua loja.
          </p>
        </div>

        {/* Quick Stats Badges */}
        <div className="flex items-center gap-3 flex-wrap">
          <div className="bg-purple-50 border border-purple-100 px-4 py-2.5 rounded-2xl">
            <span className="text-[10px] text-purple-600 font-extrabold uppercase block">Despesas Fixas Totais</span>
            <span className="text-base font-black text-purple-900">R$ {totalFixedExpenses.toLocaleString('pt-BR')}/mês</span>
          </div>
        </div>
      </div>

      {/* Tabs Switcher */}
      <div className="flex items-center gap-2 border-b border-gray-200 overflow-x-auto pb-px">
        <button
          onClick={() => setActiveTab('precificacao')}
          className={`flex items-center gap-2 px-5 py-3.5 rounded-t-2xl font-extrabold text-xs uppercase tracking-wider transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'precificacao'
              ? 'bg-white text-amber-700 border-amber-500 shadow-2xs'
              : 'text-gray-500 hover:text-gray-800 border-transparent hover:bg-gray-100/60'
          }`}
        >
          <Calculator size={18} /> Precificação Fixa & Custos
        </button>

        <button
          onClick={() => setActiveTab('pagamentos')}
          className={`flex items-center gap-2 px-5 py-3.5 rounded-t-2xl font-extrabold text-xs uppercase tracking-wider transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'pagamentos'
              ? 'bg-white text-amber-700 border-amber-500 shadow-2xs'
              : 'text-gray-500 hover:text-gray-800 border-transparent hover:bg-gray-100/60'
          }`}
        >
          <CreditCard size={18} /> Pagamentos & Descontos
        </button>

        <button
          onClick={() => setActiveTab('frete')}
          className={`flex items-center gap-2 px-5 py-3.5 rounded-t-2xl font-extrabold text-xs uppercase tracking-wider transition-all whitespace-nowrap border-b-2 ${
            activeTab === 'frete'
              ? 'bg-white text-amber-700 border-amber-500 shadow-2xs'
              : 'text-gray-500 hover:text-gray-800 border-transparent hover:bg-gray-100/60'
          }`}
        >
          <Truck size={18} /> Frete & Entrega
        </button>
      </div>

      {/* TAB 1: PRECIFICAÇÃO FIXA */}
      {activeTab === 'precificacao' && (
        <div className="space-y-8 bg-white border border-gray-200/80 p-6 md:p-8 rounded-3xl shadow-sm animate-in fade-in duration-300">
          <div>
            <div className="flex items-center gap-2 text-purple-600 text-xs font-bold uppercase tracking-wider">
              <Calculator size={16} /> Estrutura de Custos & Margens
            </div>
            <h3 className="text-xl font-black text-gray-900 mt-1">Calculadora de Precificação e Despesas Fixas</h3>
            <p className="text-gray-500 text-sm mt-1">
              Configure seus custos operacionais para que o sistema calcule automaticamente o preço de venda ideal com margem de lucro garantida.
            </p>
          </div>

          <form onSubmit={handleSavePricingRules} className="space-y-8">
            {/* Cadastro de Insumos Globais */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-800 pb-2 border-b border-slate-200">
                <Tags className="text-purple-600" size={20} />
                <div>
                  <h4 className="font-extrabold text-sm uppercase tracking-wider">Insumos e Matérias-Primas Globais</h4>
                  <p className="text-[11px] text-gray-500">Cadastre os materiais e insumos que utiliza para produzir ou embalar seus produtos</p>
                </div>
              </div>

              {/* Add form */}
              <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl border border-gray-200/80">
                <div className="flex-1 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Nome do Insumo / Material</label>
                  <input
                    type="text"
                    id="newMaterialName"
                    placeholder="Ex: Caneca Branca, Adesivo, Caixa de Presente"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-purple-600 font-medium"
                  />
                </div>
                <div className="w-full sm:w-48 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Custo Unitário (R$)</label>
                  <input
                    type="number"
                    id="newMaterialCost"
                    step="0.01"
                    min="0"
                    placeholder="0,00"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-purple-600 font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={async () => {
                      const nameEl = document.getElementById('newMaterialName') as HTMLInputElement;
                      const costEl = document.getElementById('newMaterialCost') as HTMLInputElement;
                      if (!nameEl?.value.trim()) {
                        toast.error('Insira o nome do insumo.');
                        return;
                      }
                      const costVal = parseFloat(costEl?.value) || 0;
                      if (costVal <= 0) {
                        toast.error('Insira um custo válido maior que zero.');
                        return;
                      }
                      const newItem = {
                        id: Math.random().toString(36).substr(2, 9),
                        name: nameEl.value.trim(),
                        cost: costVal
                      };
                      const updated = [...rawMaterials, newItem];
                      setRawMaterials(updated);
                      
                      const loadToast = toast.loading('Salvando insumo...');
                      try {
                        await updateSettings({ rawMaterials: updated });
                        toast.dismiss(loadToast);
                        toast.success('Insumo cadastrado e salvo com sucesso!');
                        nameEl.value = '';
                        costEl.value = '';
                      } catch (error) {
                        toast.dismiss(loadToast);
                        toast.error('Erro ao salvar no banco.');
                      }
                    }}
                    className="w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white font-bold text-xs px-5 py-3 rounded-lg uppercase tracking-wider transition-all"
                  >
                    Adicionar Insumo
                  </button>
                </div>
              </div>

              {/* List of raw materials */}
              {rawMaterials.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {rawMaterials.map(item => (
                    <div key={item.id} className="bg-white p-3 rounded-xl border border-gray-200 flex items-center justify-between gap-2 shadow-2xs">
                      <div>
                        <span className="font-extrabold text-xs text-gray-800 block">{item.name}</span>
                        <span className="text-[11px] text-emerald-600 font-black">R$ {item.cost.toFixed(2).replace('.', ',')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = rawMaterials.filter(m => m.id !== item.id);
                          setRawMaterials(updated);
                          
                          const loadToast = toast.loading('Removendo insumo...');
                          try {
                            await updateSettings({ rawMaterials: updated });
                            toast.dismiss(loadToast);
                            toast.success('Insumo removido e salvo com sucesso!');
                          } catch (error) {
                            toast.dismiss(loadToast);
                            toast.error('Erro ao salvar no banco.');
                          }
                        }}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                        title="Excluir"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-xs text-gray-400 font-semibold italic bg-white rounded-xl border border-dashed border-gray-200">
                  Nenhum insumo ou matéria-prima cadastrado ainda.
                </div>
              )}
            </div>

            {/* Cadastro de Modelos de Embalagem */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-800 pb-2 border-b border-slate-200">
                <Package className="text-emerald-600" size={20} />
                <div>
                  <h4 className="font-extrabold text-sm uppercase tracking-wider">Modelos de Embalagem e Custos</h4>
                  <p className="text-[11px] text-gray-500">Cadastre os modelos de caixas ou sacolas com seus respectivos custos para selecionar nos produtos</p>
                </div>
              </div>

              {/* Add packaging model form */}
              <div className="flex flex-col sm:flex-row gap-3 bg-white p-4 rounded-xl border border-gray-200/80">
                <div className="flex-1 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Nome da Embalagem / Modelo</label>
                  <input
                    type="text"
                    id="newPackagingName"
                    placeholder="Ex: Caixa Correio P, Sacola Kraft M, Caixa Brinde"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-600 font-medium"
                  />
                </div>
                <div className="w-full sm:w-48 space-y-1">
                  <label className="text-[10px] uppercase font-bold text-gray-500">Custo (R$)</label>
                  <input
                    type="number"
                    id="newPackagingCost"
                    step="0.01"
                    min="0"
                    placeholder="0,00"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none focus:border-emerald-600 font-bold"
                  />
                </div>
                <div className="flex items-end">
                  <button
                    type="button"
                    onClick={async () => {
                      const nameEl = document.getElementById('newPackagingName') as HTMLInputElement;
                      const costEl = document.getElementById('newPackagingCost') as HTMLInputElement;
                      if (!nameEl?.value.trim()) {
                        toast.error('Insira o nome da embalagem.');
                        return;
                      }
                      const costVal = parseFloat(costEl?.value) || 0;
                      if (costVal <= 0) {
                        toast.error('Insira um custo válido maior que zero.');
                        return;
                      }
                      const newItem = {
                        id: Math.random().toString(36).substr(2, 9),
                        name: nameEl.value.trim(),
                        cost: costVal
                      };
                      const updated = [...packagingModels, newItem];
                      setPackagingModels(updated);
                      
                      const loadToast = toast.loading('Salvando embalagem...');
                      try {
                        await updateSettings({ packagingModels: updated });
                        toast.dismiss(loadToast);
                        toast.success('Embalagem cadastrada com sucesso!');
                        nameEl.value = '';
                        costEl.value = '';
                      } catch (error) {
                        toast.dismiss(loadToast);
                        toast.error('Erro ao salvar no banco.');
                      }
                    }}
                    className="w-full sm:w-auto bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs px-5 py-3 rounded-lg uppercase tracking-wider transition-all"
                  >
                    Adicionar Embalagem
                  </button>
                </div>
              </div>

              {/* List of packaging models */}
              {packagingModels.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {packagingModels.map(item => (
                    <div key={item.id} className="bg-white p-3 rounded-xl border border-gray-200 flex items-center justify-between gap-2 shadow-2xs">
                      <div>
                        <span className="font-extrabold text-xs text-gray-800 block">{item.name}</span>
                        <span className="text-[11px] text-emerald-600 font-black">R$ {item.cost.toFixed(2).replace('.', ',')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const updated = packagingModels.filter(m => m.id !== item.id);
                          setPackagingModels(updated);
                          
                          const loadToast = toast.loading('Removendo embalagem...');
                          try {
                            await updateSettings({ packagingModels: updated });
                            toast.dismiss(loadToast);
                            toast.success('Embalagem removida com sucesso!');
                          } catch (error) {
                            toast.dismiss(loadToast);
                            toast.error('Erro ao salvar no banco.');
                          }
                        }}
                        className="p-1.5 text-red-500 hover:bg-red-50 rounded-lg transition-all"
                        title="Excluir"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-center py-6 text-xs text-gray-400 font-semibold italic bg-white rounded-xl border border-dashed border-gray-200">
                  Nenhum modelo de embalagem cadastrado ainda.
                </div>
              )}
            </div>

            {/* Bloco 2: Custos Variáveis sobre a Venda (%) */}
            <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-5 space-y-4">
              <div className="flex items-center gap-2 text-slate-800 pb-2 border-b border-slate-200">
                <Receipt className="text-amber-600" size={20} />
                <div>
                  <h4 className="font-extrabold text-sm uppercase tracking-wider">2. Custos Variáveis sobre a Venda (%)</h4>
                  <p className="text-[11px] text-gray-500">Impostos, comissões e taxas incidentes no faturamento</p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 pt-1">
                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700">
                    Impostos sobre a Nota Fiscal (%)
                  </label>
                  <p className="text-[10px] text-gray-400">Ex: Simples Nacional, MEI, ICMS/ISS (ex: 6%)</p>
                  <div className="relative mt-1">
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      max="100"
                      value={pricingRules.taxRatePct} 
                      onChange={e => handlePricingRuleChange('taxRatePct', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pl-3 pr-8 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                    <span className="absolute right-3 top-2.5 text-gray-400 font-bold text-sm">%</span>
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700">
                    Taxas de Maquininha / Gateway (%)
                  </label>
                  <p className="text-[10px] text-gray-400">Taxa média de cartão de crédito/débito (ex: 4%)</p>
                  <div className="relative mt-1">
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      max="100"
                      value={pricingRules.gatewayFeePct} 
                      onChange={e => handlePricingRuleChange('gatewayFeePct', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pl-3 pr-8 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                    <span className="absolute right-3 top-2.5 text-gray-400 font-bold text-sm">%</span>
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700">
                    Taxa do PIX (%)
                  </label>
                  <p className="text-[10px] text-gray-400">Taxa de intermediação para recebimento via PIX (ex: 0.99%)</p>
                  <div className="relative mt-1">
                    <input 
                      type="number" 
                      step="0.01" 
                      min="0" 
                      max="100"
                      value={pricingRules.pixFeeRatePct ?? 0.99} 
                      onChange={e => handlePricingRuleChange('pixFeeRatePct', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pl-3 pr-8 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                    <span className="absolute right-3 top-2.5 text-gray-400 font-bold text-sm">%</span>
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700">
                    Comissões Vendedores / Marketplaces (%)
                  </label>
                  <p className="text-[10px] text-gray-400">Comissão de vendas ou taxas de marketplace (ex: 0% a 15%)</p>
                  <div className="relative mt-1">
                    <input 
                      type="number" 
                      step="0.1" 
                      min="0" 
                      max="100"
                      value={pricingRules.commissionPct} 
                      onChange={e => handlePricingRuleChange('commissionPct', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pl-3 pr-8 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                    <span className="absolute right-3 top-2.5 text-gray-400 font-bold text-sm">%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Bloco 3: Despesas Fixas e Estruturais */}
            <div className="bg-purple-50/50 border border-purple-100 rounded-2xl p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-purple-200/60">
                <div className="flex items-center gap-2 text-purple-900">
                  <Building2 className="text-purple-600" size={20} />
                  <div>
                    <h4 className="font-extrabold text-sm uppercase tracking-wider">3. Despesas Fixas e Estruturais da Loja (R$/mês)</h4>
                    <p className="text-[11px] text-purple-700">Discrimine aluguel, luz, salários e contas mensais para calcular a taxa de rateio proporcional ao faturamento</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => handleSavePricingRules()}
                  className="flex items-center justify-center gap-1.5 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-xl font-extrabold text-xs uppercase tracking-wider transition-all shadow-xs shrink-0"
                >
                  <Save size={15} />
                  <span>SALVAR DESPESAS FIXAS</span>
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Home size={14} className="text-purple-600" /> Aluguel do Espaço / Loja (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">Aluguel da loja, galpão ou estúdio</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="50"
                      min="0"
                      value={pricingRules.rentCostMonthly}
                      onChange={e => handlePricingRuleChange('rentCostMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Zap size={14} className="text-amber-500" /> Luz, Água & Internet (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">Energia elétrica, água, internet e telefone</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="20"
                      min="0"
                      value={pricingRules.utilitiesCostMonthly}
                      onChange={e => handlePricingRuleChange('utilitiesCostMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Users size={14} className="text-blue-600" /> Salários & Pró-labore (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">Salário de funcionários e retirada dos sócios</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="100"
                      min="0"
                      value={pricingRules.salariesCostMonthly}
                      onChange={e => handlePricingRuleChange('salariesCostMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Megaphone size={14} className="text-rose-600" /> Marketing & Anúncios (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">Tráfego pago Meta/Google Ads, anúncios e influenciadores</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="50"
                      min="0"
                      value={pricingRules.marketingCostMonthly}
                      onChange={e => handlePricingRuleChange('marketingCostMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Laptop size={14} className="text-indigo-600" /> Sistemas & Contabilidade (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">ERP (Bling/Tiny), plataforma, domínio e honorários do contador</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="20"
                      min="0"
                      value={pricingRules.softwareAccountingCostMonthly}
                      onChange={e => handlePricingRuleChange('softwareAccountingCostMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-white p-3.5 rounded-xl border border-gray-200/80 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-gray-700 flex items-center gap-1.5">
                    <Building2 size={14} className="text-gray-600" /> Outras Despesas Fixas (R$/mês)
                  </label>
                  <p className="text-[10px] text-gray-400">Manutenção, taxas administrativas e despesas diversas</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-gray-400 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="50"
                      min="0"
                      value={pricingRules.otherFixedCostsMonthly}
                      onChange={e => handlePricingRuleChange('otherFixedCostsMonthly', parseFloat(e.target.value) || 0)}
                      className="w-full bg-gray-50 border border-gray-200 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-gray-900"
                    />
                  </div>
                </div>

                <div className="space-y-1 bg-purple-50/50 p-3.5 rounded-xl border border-purple-200 shadow-2xs">
                  <label className="text-[11px] uppercase font-bold text-purple-900 flex items-center gap-1.5">
                    <TrendingUp size={14} className="text-purple-600" /> Faturamento Mensal Estimado (R$/mês)
                  </label>
                  <p className="text-[10px] text-purple-700/80 font-semibold">Faturamento total esperado para rateio das despesas fixas</p>
                  <div className="relative mt-1">
                    <span className="absolute left-3 top-2.5 text-purple-600 font-bold text-sm">R$</span>
                    <input
                      type="number"
                      step="1000"
                      min="100"
                      value={pricingRules.estimatedMonthlyRevenue}
                      onChange={e => handlePricingRuleChange('estimatedMonthlyRevenue', parseFloat(e.target.value) || 100)}
                      className="w-full bg-white border border-purple-300 rounded-lg py-2 pr-3 pl-10 text-sm focus:border-purple-600 outline-none font-bold text-purple-950"
                    />
                  </div>
                </div>
              </div>


            </div>

            <div className="pt-4 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-end gap-4">
              <button type="submit" className="flex items-center justify-center gap-2 w-full sm:w-auto bg-purple-600 hover:bg-purple-700 text-white px-6 py-3.5 rounded-xl font-bold text-sm uppercase tracking-wider transition-all shadow-md">
                <Save size={18} /> Salvar Regras de Precificação
              </button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 2: PAGAMENTOS */}
      {activeTab === 'pagamentos' && (
        <div className="space-y-8 bg-white border border-gray-200/80 p-6 md:p-8 rounded-3xl shadow-sm animate-in fade-in duration-300">
          <div>
            <div className="flex items-center gap-2 text-purple-600 text-xs font-bold uppercase tracking-wider">
              <CreditCard size={16} /> Métodos de Pagamento & Checkout
            </div>
            <h3 className="text-xl font-black text-gray-900 mt-1">Configuração de Pagamentos e Descontos</h3>
            <p className="text-gray-500 text-sm mt-1">
              Ative ou desative as formas de pagamento aceitas pela loja no checkout do site.
            </p>
          </div>

          <div className="space-y-6">
            <div className="grid md:grid-cols-2 gap-4">
              <PaymentToggle
                icon={Banknote}
                title="Pix (Transferência Rápida)"
                active={paymentMethods.pix !== false}
                onToggle={() => setPaymentMethods(p => ({ ...p, pix: !p.pix }))}
              />
              <PaymentToggle
                icon={CreditCard}
                title="Cartão de Crédito"
                active={paymentMethods.credit !== false}
                onToggle={() => setPaymentMethods(p => ({ ...p, credit: !p.credit }))}
              />
              <PaymentToggle
                icon={CreditCard}
                title="Cartão de Débito"
                active={paymentMethods.debit !== false}
                onToggle={() => setPaymentMethods(p => ({ ...p, debit: !p.debit }))}
              />
              <PaymentToggle
                icon={Receipt}
                title="Boleto Bancário"
                active={!!paymentMethods.boleto}
                onToggle={() => setPaymentMethods(p => ({ ...p, boleto: !p.boleto }))}
              />
            </div>

            <div className="grid sm:grid-cols-2 gap-6 p-6 border border-gray-100 rounded-2xl bg-gray-50/60">
              <div className="space-y-1.5">
                <label className="text-[11px] uppercase tracking-wider text-gray-700 font-bold ml-1 flex items-center gap-1.5">
                  <Percent size={14} className="text-emerald-600" /> Desconto Especial no Pix (%)
                </label>
                <p className="text-[10px] text-gray-400 ml-1">Incentive o pagamento no Pix oferecendo desconto direto no checkout</p>
                <div className="relative mt-1">
                  <input
                    type="number"
                    step="1"
                    min="0"
                    max="50"
                    value={pixDiscountPct}
                    onChange={e => setPixDiscountPct(parseFloat(e.target.value) || 0)}
                    className="w-full bg-white border border-gray-200 rounded-xl p-3 font-extrabold text-sm text-gray-900 focus:border-purple-600 outline-none"
                  />
                  <span className="absolute right-3 top-3.5 text-gray-400 font-bold text-sm">%</span>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] uppercase tracking-wider text-gray-700 font-bold ml-1 flex items-center gap-1.5">
                  <CreditCard size={14} className="text-blue-600" /> Parcelas sem Juros (Máximo)
                </label>
                <p className="text-[10px] text-gray-400 ml-1">Número máximo de parcelas sem acréscimo no cartão</p>
                <input
                  type="number"
                  step="1"
                  min="1"
                  max="12"
                  value={installments}
                  onChange={e => setInstallments(parseInt(e.target.value) || 1)}
                  className="w-full bg-white border border-gray-200 rounded-xl p-3 font-extrabold text-sm text-gray-900 focus:border-purple-600 outline-none mt-1"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                onClick={handleSavePaymentMethods}
                className="flex items-center justify-center gap-2 w-full sm:w-auto bg-[var(--color-primary)] text-white px-6 py-3.5 rounded-xl font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all shadow-md"
              >
                <Save size={18} /> Salvar Configurações de Pagamento
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: FRETE & ENTREGA */}
      {activeTab === 'frete' && (
        <div className="space-y-8 bg-white border border-gray-200/80 p-6 md:p-8 rounded-3xl shadow-sm animate-in fade-in duration-300">
          <div>
            <div className="flex items-center gap-2 text-purple-600 text-xs font-bold uppercase tracking-wider">
              <Truck size={16} /> Logística & Fretes
            </div>
            <h3 className="text-xl font-black text-gray-900 mt-1">Regras de Frete e Entrega</h3>
            <p className="text-gray-500 text-sm mt-1">
              Defina o valor mínimo para Frete Grátis e ajuste tabelas de frete fixo por estado.
            </p>
          </div>

          <form onSubmit={handleSaveShipping} className="space-y-8">
            {/* Frete Grátis */}
            <div className="p-6 border border-gray-200/80 rounded-2xl bg-gray-50/60 space-y-4">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-gray-800 flex items-center gap-2">
                <Truck size={18} className="text-purple-600" /> Promoção de Frete Grátis
              </h4>
              <div className="space-y-1.5 max-w-md">
                <label className="text-[11px] uppercase tracking-wider text-gray-600 font-bold ml-1">
                  Valor Mínimo do Pedido para Frete Grátis (R$)
                </label>
                <div className="relative mt-1">
                  <span className="absolute left-3 top-3 text-gray-400 font-bold text-sm">R$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={freeShippingThreshold || ''}
                    onChange={e => setFreeShippingThreshold(parseFloat(e.target.value) || 0)}
                    placeholder="Ex: 199.90 (Coloque 0 para desativar)"
                    className="w-full bg-white border border-gray-200 rounded-xl py-3 pl-10 pr-3 font-extrabold text-sm text-gray-900 focus:border-purple-600 outline-none"
                  />
                </div>
                <p className="text-[10px] text-gray-400 ml-1">
                  Pedidos com valor igual ou superior a esta quantia receberão frete R$ 0,00 no carrinho.
                </p>
              </div>
            </div>

            {/* Frete dos Correios: embalagem por tipo de produto */}
            <div className="p-6 border border-gray-200/80 rounded-2xl bg-white space-y-4">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-gray-800 flex items-center gap-2">
                <Truck size={18} className="text-green-600" /> Frete dos Correios (PAC e SEDEX)
              </h4>
              <p className="text-xs text-gray-500">
                O cliente digita o CEP e vê o preço real dos Correios. Para calcular, o site precisa saber de onde você envia e o peso e o tamanho da embalagem de cada tipo de produto (já com a caixa). Se o serviço ficar fora do ar, vale a tabela fixa abaixo.
              </p>
              <div className="space-y-1.5 max-w-xs">
                <label className="text-[11px] uppercase tracking-wider text-gray-600 font-bold ml-1">CEP de onde a loja envia</label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={9}
                  value={originCep}
                  onChange={e => setOriginCep(e.target.value)}
                  placeholder="00000-000"
                  className="w-full bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm font-bold focus:border-purple-600 outline-none"
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-[11px] uppercase tracking-wider text-gray-500">
                      <th className="py-2 pr-3">Tipo de produto</th>
                      <th className="py-2 pr-3">Peso (kg)</th>
                      <th className="py-2 pr-3">Comprimento (cm)</th>
                      <th className="py-2 pr-3">Largura (cm)</th>
                      <th className="py-2 pr-3">Altura (cm)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {PERFIS_FRETE.map(([tipo, rotulo]) => (
                      <tr key={tipo} className="border-t border-gray-100">
                        <td className="py-2 pr-3 font-bold text-gray-800">{rotulo}</td>
                        {(['weight', 'length', 'width', 'height'] as const).map(campo => (
                          <td key={campo} className="py-2 pr-3">
                            <input
                              type="number"
                              step={campo === 'weight' ? '0.05' : '1'}
                              min="0"
                              value={freightProfiles[tipo]?.[campo] ?? ''}
                              onChange={e => setPerfil(tipo, campo, e.target.value)}
                              className="w-24 bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm font-bold focus:border-purple-600 outline-none"
                            />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[10px] text-gray-400">
                O site escolhe o tipo pelo nome do produto (caneca, azulejo, camiseta). O que não combinar usa "Outros". Com vários itens no carrinho, o frete considera todos juntos. Mínimo dos Correios: 16 × 11 × 2 cm.
              </p>
            </div>

            {/* Tabela de Fretes Fixos por Estado */}
            <div className="p-6 border border-gray-200/80 rounded-2xl bg-white space-y-4">
              <h4 className="text-sm font-extrabold uppercase tracking-wider text-gray-800 flex items-center gap-2">
                <Layers size={18} className="text-blue-600" /> Tabela de Frete Fixo por Estado (UF)
              </h4>
              <p className="text-xs text-gray-500">
                Cadastre valores fixos de entrega para estados específicos do Brasil.
              </p>

              <div className="flex items-center gap-3 flex-wrap">
                <input
                  type="text"
                  maxLength={2}
                  value={newStateUf}
                  onChange={e => setNewStateUf(e.target.value.toUpperCase())}
                  placeholder="UF (Ex: SP)"
                  className="w-28 bg-gray-50 border border-gray-200 rounded-xl p-3 text-sm font-bold uppercase focus:border-purple-600 outline-none"
                />
                <div className="relative w-40">
                  <span className="absolute left-3 top-3 text-gray-400 font-bold text-sm">R$</span>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    value={newStateRate}
                    onChange={e => setNewStateRate(e.target.value)}
                    placeholder="Valor (Ex: 15.90)"
                    className="w-full bg-gray-50 border border-gray-200 rounded-xl py-3 pl-9 pr-3 text-sm font-bold focus:border-purple-600 outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleAddStateRate}
                  className="flex items-center gap-1.5 bg-gray-900 hover:bg-black text-white px-4 py-3 rounded-xl font-bold text-xs uppercase tracking-wider transition-all"
                >
                  <Plus size={16} /> Adicionar Estado
                </button>
              </div>

              {Object.keys(fixedShippingRates).length > 0 ? (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 pt-2">
                  {Object.entries(fixedShippingRates).map(([uf, rate]) => (
                    <div key={uf} className="flex items-center justify-between bg-gray-50 p-3 rounded-xl border border-gray-200">
                      <div>
                        <span className="font-black text-sm text-gray-900 uppercase">{uf}</span>
                        <span className="text-xs font-bold text-purple-700 block">R$ {Number(rate).toFixed(2).replace('.', ',')}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStateRate(uf)}
                        className="text-gray-400 hover:text-red-600 p-1.5 transition-colors rounded-lg hover:bg-red-50"
                        title="Remover"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-gray-400 italic pt-2">Nenhum estado cadastrado. O frete padrão de consulta de CEP será aplicado.</p>
              )}
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                className="flex items-center justify-center gap-2 w-full sm:w-auto bg-[var(--color-primary)] text-white px-6 py-3.5 rounded-xl font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all shadow-md"
              >
                <Save size={18} /> Salvar Regras de Frete
              </button>
            </div>
          </form>
        </div>
      )}

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
          <div className={`flex items-center gap-3 px-6 py-4 rounded-xl shadow-lg border ${
            toastMessage.type === 'success' 
              ? 'bg-white border-green-100 text-green-800' 
              : 'bg-white border-red-100 text-red-800'
          }`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              toastMessage.type === 'success' ? 'bg-green-100' : 'bg-red-100'
            }`}>
              <CheckCircle2 size={16} className={toastMessage.type === 'success' ? 'text-green-600' : 'text-red-600'} />
            </div>
            <span className="font-medium text-sm">{toastMessage.message}</span>
          </div>
        </div>
      )}

    </div>
  );
}

function PaymentToggle({ icon: Icon, title, active, onToggle }: { icon: any; title: string; active: boolean; onToggle: () => void }) {
  return (
    <div
      className={`p-4 rounded-2xl border flex items-center justify-between transition-all cursor-pointer ${
        active ? 'bg-purple-50/60 border-purple-500 shadow-2xs' : 'bg-white border-gray-200 hover:border-gray-300'
      }`}
      onClick={onToggle}
    >
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-xl flex items-center justify-center transition-colors ${
          active ? 'bg-purple-600 text-white shadow-xs' : 'bg-gray-100 text-gray-400'
        }`}>
          <Icon size={20} />
        </div>
        <span className={`font-bold text-sm ${active ? 'text-gray-900' : 'text-gray-500'}`}>{title}</span>
      </div>

      <div className={`w-11 h-6 rounded-full relative transition-colors ${active ? 'bg-purple-600' : 'bg-gray-200'}`}>
        <div className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition-all shadow-sm ${active ? 'left-[22px]' : 'left-[2px]'}`} />
      </div>
    </div>
  );
}
