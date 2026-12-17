import { convertGoogleDriveUrl, smallImageUrl } from '../../lib/urlUtils';
import React, { useRef, useState } from 'react';
import { X, Calculator, ArrowRight, ArrowLeft, Check, Sparkles, Copy, ShoppingBag, Ruler, Image as ImageIcon, Layers, Send, Save, Search } from 'lucide-react';
import { formatPrice } from '../../data/products';
import toast from 'react-hot-toast';
import { useNavigate } from 'react-router-dom';
import { db, auth } from '../../lib/banco';
import { doc, setDoc, serverTimestamp } from '../../lib/db';
import { generateSequentialId } from '../../lib/firestoreUtils';
import { useSettings } from '../../context/SettingsContext';
import { MediaOption, useCalculatorItems } from './calculatorData';

interface CalculationWizardModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddToCart?: (item: any) => void;
  /** Dentro da tela (sem janela por cima): usado na aba "Calcular impressos" do Novo Pedido. */
  inline?: boolean;
}

const EMPTY_MEDIA: MediaOption = { id: '', name: 'Nenhum material cadastrado', category: '', pricePerM2: 0, image: '', description: '' };

export function CalculationWizardModal({ isOpen, onClose, onAddToCart, inline = false }: CalculationWizardModalProps) {
  const { media: MEDIA_OPTIONS, finishes: FINISHES, minTotal } = useCalculatorItems();
  const navigate = useNavigate();
  const [step, setStep] = useState<1 | 2 | 3>(1);
  
  // Step 1 State
  const [selectedId, setSelectedId] = useState<string>('');
  const selectedMedia: MediaOption = MEDIA_OPTIONS.find(m => m.id === selectedId) || MEDIA_OPTIONS[0] || EMPTY_MEDIA;

  // Step 2 State
  const [widthCm, setWidthCm] = useState<number>(100);
  const [heightCm, setHeightCm] = useState<number>(100);
  const [quantity, setQuantity] = useState<number>(1);
  const [customPriceOverride, setCustomPriceOverride] = useState<number | null>(null);

  // Step 3 State
  const [selectedFinishes, setSelectedFinishes] = useState<string[]>(['refile']);

  // Cliente e validade do orçamento
  const { settings } = useSettings();
  const [custName, setCustName] = useState('');
  const [custPhone, setCustPhone] = useState('');
  const [quoteDays, setQuoteDays] = useState(7);
  const [savingQuote, setSavingQuote] = useState(false);
  const [nameErr, setNameErr] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);

  // Busca e filtro por categoria (etapa 1)
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('todas');

  if (!isOpen && !inline) return null;

  const noMedia = MEDIA_OPTIONS.length === 0;
  const isUnitItem = selectedMedia.unit === 'unidade';
  
  // Calculations
  const widthM = widthCm / 100;
  const heightM = heightCm / 100;
  const areaM2 = Math.max(0.01, widthM * heightM);

  const basePricePerItem = (customPriceOverride ?? selectedMedia.pricePerM2) * (isUnitItem ? 1 : areaM2);

  // Produto sem medida não usa acabamento cobrado por m².
  const visibleFinishes = isUnitItem ? FINISHES.filter(f => f.type !== 'm2') : FINISHES;
  const activeFinishes = selectedFinishes.filter(id => visibleFinishes.some(f => f.id === id));
  const finishesTotalCost = activeFinishes.reduce((acc, finishId) => {
    const f = visibleFinishes.find(item => item.id === finishId);
    if (!f) return acc;
    if (f.type === 'm2') return acc + (f.price * areaM2);
    return acc + f.price;
  }, 0);

  const packagingCharge = Number(selectedMedia.packagingCharge) || 0; // embalagem cobrada do cliente
  const rawUnit = basePricePerItem + finishesTotalCost + packagingCharge;
  const rawTotal = rawUnit * quantity;
  const minApplied = minTotal > 0 && rawTotal < minTotal;
  const grandTotal = minApplied ? minTotal : rawTotal;
  const unitPriceFinal = grandTotal / quantity;

  // Custos do item (vão para o orçamento e alimentam o lucro em Vendas Detalhadas).
  const hasCost = selectedMedia.costPrice !== undefined && selectedMedia.costPrice !== null && Number(selectedMedia.costPrice) > 0;
  const materialCostUnit = (Number(selectedMedia.costPrice) || 0) * (isUnitItem ? 1 : areaM2);
  const packagingCostUnit = Number(selectedMedia.packagingCost) || 0;
  const costFields = { ...(hasCost ? { costPrice: Math.round(materialCostUnit * 100) / 100 } : {}), packagingCost: packagingCostUnit };

  const cats = Array.from(new Set(MEDIA_OPTIONS.map(m => (m.category || '').trim()).filter(Boolean)));
  const term = q.trim().toLowerCase();
  const shownMedia = MEDIA_OPTIONS.filter(m =>
    (cat === 'todas' || (m.category || '').trim() === cat) &&
    (!term || `${m.name} ${m.description} ${m.category}`.toLowerCase().includes(term)));

  const toggleFinish = (finishId: string) => {
    if (selectedFinishes.includes(finishId)) {
      setSelectedFinishes(selectedFinishes.filter(id => id !== finishId));
    } else {
      setSelectedFinishes([...selectedFinishes, finishId]);
    }
  };

  const handleFinishAndSendToPos = () => {
    const itemData = {
      id: `wiz-${Date.now()}`,
      name: isUnitItem ? selectedMedia.name : `${selectedMedia.name} (${widthCm}x${heightCm}cm)`,
      price: unitPriceFinal,
      quantity,
      image: selectedMedia.image && !selectedMedia.image.startsWith('data:') ? selectedMedia.image : '',
      ...costFields,
      details: {
        ...(isUnitItem ? {} : { widthCm, heightCm, areaM2: areaM2.toFixed(2) }),
        finishes: activeFinishes.map(id => FINISHES.find(f => f.id === id)?.name).filter(Boolean)
      },
      isCustom: true
    };

    if (onAddToCart) {
      onAddToCart(itemData);
      toast.success("Item calculado adicionado ao carrinho!");
      onClose();
    } else {
      navigate('/admin/pos', { state: { editOrder: null, addCustomItem: itemData } });
      toast.success("Calculado! Redirecionando para o PDV...");
      onClose();
    }
  };

  const buildText = (idLabel?: string, validUntil?: string) => {
    const finishesNames = activeFinishes.map(id => FINISHES.find(f => f.id === id)?.name).filter(Boolean).join(', ') || 'Nenhum';
    const fmt = (d: string) => d.split('-').reverse().join('/');
    return `*ORÇAMENTO${idLabel ? ' #' + idLabel : ''} - ${settings.storeName || 'Inkys'}*\n\n` +
      (custName.trim() ? `👤 *Cliente:* ${custName.trim()}\n` : '') +
      `📌 *Produto:* ${selectedMedia.name}\n` +
      (isUnitItem ? '' : `📏 *Medidas:* ${widthCm} x ${heightCm} cm [${areaM2.toFixed(2)} m²]\n`) +
      `✨ *Acabamento:* ${finishesNames}\n` +
      `🔢 *Quantidade:* ${quantity} un.\n` +
      `💰 *Valor unitário:* ${formatPrice(unitPriceFinal)}\n` +
      `🏷️ *TOTAL:* ${formatPrice(grandTotal)}\n\n` +
      (validUntil ? `⏳ *Válido até:* ${fmt(validUntil)}\n\n` : '') +
      `Para aprovar, é só responder esta mensagem com "APROVADO"!`;
  };

  // Grava como orçamento (aparece em Orçamentos, onde pode ser editado, reenviado ou aprovado depois).
  const saveAsQuote = async (sendWhats: boolean) => {
    if (!custName.trim()) {
      toast.error('Informe o nome do cliente para salvar o orçamento.');
      setNameErr(true);
      nameRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      nameRef.current?.focus();
      return;
    }
    if (sendWhats && custPhone.replace(/\D/g, '').length < 10) { toast.error('Informe o WhatsApp do cliente (com DDD) para enviar.'); return; }
    setSavingQuote(true);
    try {
      const validUntil = new Date(Date.now() + Math.max(1, quoteDays) * 86400000).toLocaleDateString('en-CA');
      const id = await generateSequentialId(db, 'Orçamento', settings.storeName);
      const finishesNames = activeFinishes.map(fid => FINISHES.find(f => f.id === fid)?.name).filter(Boolean);
      await setDoc(doc(db, 'orders', id), {
        customer: custName.trim(),
        phone: custPhone.trim(),
        email: '',
        date: serverTimestamp(),
        createdAt: serverTimestamp(),
        subtotal: grandTotal,
        discount: 0,
        total: grandTotal,
        status: 'Orçamento',
        isQuote: true,
        validUntil,
        sellerEmail: (auth.currentUser?.email || '').toLowerCase(),
        items: [{
          id: `calc-${Date.now()}`,
          name: isUnitItem ? selectedMedia.name : `${selectedMedia.name} (${widthCm}x${heightCm}cm)`,
          quantity,
          price: unitPriceFinal,
          image: selectedMedia.image && !selectedMedia.image.startsWith('data:') ? selectedMedia.image : '',
          ...costFields,
          details: { ...(isUnitItem ? {} : { widthCm, heightCm, areaM2: areaM2.toFixed(2) }), finishes: finishesNames },
          isCustom: true,
        }],
        shippingMode: 'retirada',
        shippingCost: 0,
        shippingInfo: { mode: 'retirada', cost: 0 },
        notes: finishesNames.length ? `Acabamentos: ${finishesNames.join(', ')}` : '',
        paymentMethod: '',
      });
      const num = custPhone.replace(/\D/g, '');
      if (num.length >= 8) {
        await setDoc(doc(db, 'customers', num), { identifier: num, name: custName.trim(), phone: custPhone.trim(), email: '', updatedAt: serverTimestamp() }, { merge: true });
      }
      if (sendWhats) {
        const full = num.startsWith('55') || num.length > 11 ? num : '55' + num;
        window.open(`https://wa.me/${full}?text=${encodeURIComponent(buildText(id.slice(0, 8), validUntil))}`, '_blank');
        toast.success(`Orçamento ${id} salvo e aberto no WhatsApp.`);
      } else {
        toast.success(`Orçamento ${id} salvo! Para enviar depois, abra Vendas → Orçamentos.`, { duration: 6000 });
      }
      onClose();
      navigate('/admin/quotes');
    } catch (e: any) {
      toast.error('Não foi possível salvar o orçamento: ' + (e.message || 'erro'));
    } finally { setSavingQuote(false); }
  };

  const copySummaryText = () => {
    const text = buildText();
    navigator.clipboard.writeText(text);
    toast.success("Resumo do orçamento copiado para a área de transferência!");
  };

  return (
    <div className={inline ? '' : 'fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200'}>
      <div className={inline ? 'bg-white w-full rounded-2xl border border-gray-200 shadow-sm overflow-hidden flex flex-col' : 'bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]'}>
        
        {/* Header */}
        {!inline && (
        <div className="bg-slate-900 text-white p-5 sm:p-6 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-blue-400">
              <Calculator size={22} />
            </div>
            <div>
              <h2 className="text-lg font-black tracking-tight uppercase flex items-center gap-2 text-white">
                Calcular Impressos
              </h2>
              <p className="text-xs text-slate-400 font-medium">
                Passo a passo visual em 3 etapas
              </p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <button 
              onClick={onClose}
              className="text-slate-400 hover:text-white p-2 rounded-xl hover:bg-slate-800 transition-colors"
            >
              <X size={22} />
            </button>
          </div>
        </div>

        )}

        {/* Step Progress Indicator Bar */}
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 shrink-0 flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-4 w-full max-w-2xl mx-auto">
            
            {/* Step 1 */}
            <button 
              onClick={() => setStep(1)}
              className={`flex items-center gap-2 text-xs font-bold transition-all ${
                step === 1 ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${
                step === 1 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-200 text-slate-600'
              }`}>
                1
              </span>
              <span className="hidden sm:inline uppercase tracking-wider">1. Qual Mídia/Produto?</span>
            </button>

            <div className="flex-1 h-0.5 bg-slate-200 rounded-full" />

            {/* Step 2 */}
            <button 
              onClick={() => setStep(2)}
              className={`flex items-center gap-2 text-xs font-bold transition-all ${
                step === 2 ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${
                step === 2 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-200 text-slate-600'
              }`}>
                2
              </span>
              <span className="hidden sm:inline uppercase tracking-wider">{isUnitItem ? '2. Quantidade' : '2. Dimensões Largura x Altura'}</span>
            </button>

            <div className="flex-1 h-0.5 bg-slate-200 rounded-full" />

            {/* Step 3 */}
            <button 
              onClick={() => setStep(3)}
              className={`flex items-center gap-2 text-xs font-bold transition-all ${
                step === 3 ? 'text-blue-600' : 'text-slate-400 hover:text-slate-600'
              }`}
            >
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black ${
                step === 3 ? 'bg-blue-600 text-white shadow-md' : 'bg-slate-200 text-slate-600'
              }`}>
                3
              </span>
              <span className="hidden sm:inline uppercase tracking-wider">3. Acabamentos & Resumo</span>
            </button>

          </div>
        </div>

        {/* Content Area */}
        <div className={inline ? 'p-4 sm:p-6 space-y-6 bg-slate-50/50' : 'flex-1 overflow-y-auto p-5 sm:p-8 space-y-6 bg-slate-50/50'}>

          {/* STEP 1: SELECT MEDIA */}
          {step === 1 && (
            <div className="space-y-5 animate-in fade-in duration-200">
              <div className="text-center max-w-lg mx-auto">
                <h3 className="text-xl font-extrabold text-slate-900 uppercase tracking-tight">
                  Etapa 1: Selecione a Mídia ou Material
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Escolha o material ou produto com o qual você vai trabalhar.
                </p>
              </div>

              {MEDIA_OPTIONS.length > 4 && (
                <div className="space-y-3">
                  <div className="relative max-w-md mx-auto">
                    <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input value={q} onChange={e => setQ(e.target.value)} placeholder="Buscar material ou produto..." className="w-full bg-white border border-slate-200 rounded-xl py-2.5 pl-9 pr-3 text-sm font-medium focus:border-blue-600 outline-none" />
                  </div>
                  {cats.length > 1 && (
                    <div className="flex gap-2 overflow-x-auto pb-1 justify-start sm:justify-center">
                      {['todas', ...cats].map(c => (
                        <button key={c} onClick={() => setCat(c)} className={`px-3.5 py-1.5 rounded-full text-xs font-bold border whitespace-nowrap capitalize ${cat === c ? 'bg-blue-600 text-white border-transparent' : 'bg-white text-slate-600 border-slate-200'}`}>{c === 'todas' ? 'Todos' : c}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {!noMedia && shownMedia.length === 0 && <p className="text-center text-sm text-slate-500">Nenhum item encontrado para essa busca.</p>}
              {noMedia && (
                <div className="bg-white border border-dashed border-slate-300 rounded-2xl p-8 text-center text-sm text-slate-500">
                  Nenhum material cadastrado ainda.{' Cadastre em Produção → Calcular Impressos.'}
                </div>
              )}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {shownMedia.map((media) => {
                  const isSelected = selectedMedia.id === media.id;
                  return (
                    <div
                      key={media.id}
                      onClick={() => { setSelectedId(media.id); setCustomPriceOverride(null); }}
                      className={`bg-white rounded-2xl border-2 p-3.5 transition-all cursor-pointer flex flex-col justify-between group hover:shadow-lg relative ${
                        isSelected 
                          ? 'border-blue-600 ring-4 ring-blue-500/10 shadow-md' 
                          : 'border-slate-200/80 hover:border-slate-300'
                      }`}
                    >
                      {isSelected && (
                        <span className="absolute top-3 right-3 bg-blue-600 text-white p-1 rounded-full shadow-md z-10">
                          <Check size={14} />
                        </span>
                      )}

                      <div className="space-y-3">
                        <div className="h-28 rounded-xl overflow-hidden bg-slate-100 relative">
                          {media.image ? (
                            <img 
                              src={smallImageUrl(media.image)} 
                              alt={media.name} 
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                              referrerPolicy="no-referrer"
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center text-slate-300"><ImageIcon size={32} /></div>
                          )}
                          {media.category && (
                            <span className="absolute bottom-2 left-2 bg-slate-900/80 backdrop-blur-xs text-white text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider">
                              {media.category}
                            </span>
                          )}
                        </div>

                        <div>
                          <h4 className="font-extrabold text-slate-900 text-sm leading-snug">
                            {media.name}
                          </h4>
                          <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                            {media.description}
                          </p>
                        </div>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Preço Padrão</span>
                        <span className="font-black text-sm text-blue-600">
                          {formatPrice(media.pricePerM2)} {media.unit === 'unidade' ? '/ un' : '/ m²'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 2: DIMENSIONS & SCALED PREVIEW */}
          {step === 2 && isUnitItem && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="text-center max-w-lg mx-auto">
                <h3 className="text-xl font-extrabold text-slate-900 uppercase tracking-tight">Etapa 2: Quantidade</h3>
                <p className="text-xs text-slate-500 mt-1 font-medium">Produto: <strong className="text-blue-600">{selectedMedia.name}</strong> (vendido por unidade, sem medidas)</p>
              </div>
              <div className="bg-white border border-slate-200 p-6 sm:p-8 rounded-3xl shadow-sm max-w-xl mx-auto space-y-5">
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">Quantidade (unidades)</label>
                    <input type="number" min="1" value={quantity} onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))} className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-lg font-black text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all" />
                  </div>
                  <div>
                    <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">Preço da unidade (R$)</label>
                    <input type="number" min="0" step="0.01" value={customPriceOverride ?? selectedMedia.pricePerM2} onChange={(e) => setCustomPriceOverride(Number(e.target.value))} className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-lg font-black text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all" />
                  </div>
                </div>
                {packagingCharge > 0 && (
                  <p className="text-xs text-slate-500">Embalagem cobrada: <strong>{formatPrice(packagingCharge)}</strong> por unidade (já entra no total).</p>
                )}
                <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center justify-between">
                  <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider">Preço base da peça</span>
                  <strong className="text-xl font-black text-emerald-800">{formatPrice(basePricePerItem)}</strong>
                </div>
              </div>
            </div>
          )}

          {step === 2 && !isUnitItem && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="text-center max-w-lg mx-auto">
                <h3 className="text-xl font-extrabold text-slate-900 uppercase tracking-tight">
                  Etapa 2: Informe as Dimensões (Largura x Altura)
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Mídia selecionada: <strong className="text-blue-600">{selectedMedia.name}</strong>
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 items-center bg-white border border-slate-200 p-6 sm:p-8 rounded-3xl shadow-sm">
                
                {/* Inputs Column */}
                <div className="space-y-5">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5 flex items-center gap-1">
                        <Ruler size={14} className="text-blue-600" /> Largura (cm)
                      </label>
                      <input 
                        type="number"
                        min="1"
                        value={widthCm || ''}
                        onChange={(e) => setWidthCm(Math.max(1, Number(e.target.value)))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-lg font-black text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all"
                        placeholder="Ex: 100"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5 flex items-center gap-1">
                        <Ruler size={14} className="text-blue-600" /> Altura (cm)
                      </label>
                      <input 
                        type="number"
                        min="1"
                        value={heightCm || ''}
                        onChange={(e) => setHeightCm(Math.max(1, Number(e.target.value)))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-lg font-black text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all"
                        placeholder="Ex: 100"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4 pt-2">
                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                        Quantidade (unidades)
                      </label>
                      <input 
                        type="number"
                        min="1"
                        value={quantity}
                        onChange={(e) => setQuantity(Math.max(1, Number(e.target.value)))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-base font-bold text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all"
                      />
                    </div>

                    <div>
                      <label className="text-xs font-bold uppercase tracking-wider text-slate-600 block mb-1.5">
                        Ajustar R$ / m²
                      </label>
                      <input 
                        type="number"
                        min="0"
                        step="0.01"
                        value={customPriceOverride ?? selectedMedia.pricePerM2}
                        onChange={(e) => setCustomPriceOverride(Number(e.target.value))}
                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl p-3 text-base font-bold text-slate-900 focus:bg-white focus:border-blue-600 outline-none transition-all"
                      />
                    </div>
                  </div>

                  {/* Calculated metrics badge */}
                  <div className="bg-emerald-50 border border-emerald-200 p-4 rounded-2xl flex items-center justify-between">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">
                        Área Calculada
                      </span>
                      <strong className="text-xl font-black text-emerald-950">
                        {areaM2.toFixed(2)} m²
                      </strong>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-emerald-700 tracking-wider block">
                        Preço Base da Mídia
                      </span>
                      <strong className="text-xl font-black text-emerald-800">
                        {formatPrice(basePricePerItem)}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Scaled Visual Box Column */}
                <div className="flex flex-col items-center justify-center bg-slate-100/70 border border-slate-200 rounded-2xl p-6 min-h-[220px] relative overflow-hidden">
                  <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 mb-3">
                    Visualização em Escala Proporcional
                  </span>

                  {/* Scaled Box */}
                  <div 
                    className="bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl border-2 border-white shadow-xl flex flex-col items-center justify-center p-3 text-white transition-all duration-300 max-w-[240px] max-h-[160px]"
                    style={{
                      aspectRatio: `${widthCm} / ${heightCm}`,
                      width: widthCm >= heightCm ? '180px' : `${Math.max(60, (widthCm / heightCm) * 140)}px`,
                      height: heightCm > widthCm ? '140px' : `${Math.max(60, (heightCm / widthCm) * 140)}px`,
                    }}
                  >
                    <span className="font-extrabold text-xs drop-shadow-sm text-center">
                      {widthCm} x {heightCm} cm
                    </span>
                    <span className="text-[10px] opacity-80 font-medium">
                      {areaM2.toFixed(2)} m²
                    </span>
                  </div>

                  <p className="text-[11px] text-slate-500 font-medium mt-4 text-center">
                    {widthM.toFixed(2)} m (Largura) × {heightM.toFixed(2)} m (Altura)
                  </p>
                </div>

              </div>
            </div>
          )}

          {/* STEP 3: FINISHES & SUMMARY */}
          {step === 3 && (
            <div className="space-y-6 animate-in fade-in duration-200">
              <div className="text-center max-w-lg mx-auto">
                <h3 className="text-xl font-extrabold text-slate-900 uppercase tracking-tight">
                  Etapa 3: Escolha os Acabamentos & Revise o Orçamento
                </h3>
                <p className="text-xs text-slate-500 mt-1 font-medium">
                  Adicione acabamentos extras para um resultado impecável.
                </p>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                
                {/* Finishes Selection List */}
                <div className="lg:col-span-2 bg-white border border-slate-200 p-6 rounded-3xl space-y-4 shadow-sm">
                  <h4 className="text-xs font-black uppercase tracking-wider text-slate-700 flex items-center gap-2">
                    <Layers size={16} className="text-blue-600" /> Opções de Acabamento
                  </h4>

                  <div className="space-y-2.5">
                    {visibleFinishes.map((finish) => {
                      const isChecked = selectedFinishes.includes(finish.id);
                      return (
                        <div
                          key={finish.id}
                          onClick={() => toggleFinish(finish.id)}
                          className={`p-3.5 rounded-2xl border-2 flex items-center justify-between cursor-pointer transition-all ${
                            isChecked
                              ? 'border-blue-600 bg-blue-50/50 text-slate-900 font-bold'
                              : 'border-slate-100 hover:border-slate-200 bg-slate-50/50 text-slate-600'
                          }`}
                        >
                          <div className="flex items-center gap-3">
                            <div className={`w-5 h-5 rounded-md flex items-center justify-center border transition-all ${
                              isChecked ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300 bg-white'
                            }`}>
                              {isChecked && <Check size={12} />}
                            </div>
                            <span className="text-xs">{finish.name}</span>
                          </div>

                          <span className="text-xs font-extrabold text-blue-700">
                            {finish.price === 0 ? 'Incluso' : `+ ${formatPrice(finish.price)} ${finish.type === 'm2' ? '/m²' : ''}`}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                  <div className="pt-4 mt-2 border-t border-slate-100 space-y-3">
                    <h4 className="text-xs font-black uppercase tracking-wider text-slate-700">Para quem é este orçamento?</h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase">Nome do cliente</label>
                        <input ref={nameRef} value={custName} onChange={e => { setCustName(e.target.value); setNameErr(false); }} placeholder="Ex.: Maria Silva" className={`w-full bg-slate-50 border rounded-xl p-3 text-sm font-semibold focus:bg-white outline-none ${nameErr ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-200 focus:border-blue-600'}`} />
                      </div>
                      <div>
                        <label className="text-[11px] font-bold text-slate-500 uppercase">WhatsApp (com DDD)</label>
                        <input value={custPhone} onChange={e => setCustPhone(e.target.value)} inputMode="tel" placeholder="(11) 90000-0000" className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold focus:bg-white focus:border-blue-600 outline-none" />
                      </div>
                    </div>
                    <div className="max-w-[200px]">
                      <label className="text-[11px] font-bold text-slate-500 uppercase">Validade (dias)</label>
                      <input type="number" min={1} value={quoteDays} onChange={e => setQuoteDays(Math.max(1, Number(e.target.value) || 1))} className="w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-sm font-semibold focus:bg-white focus:border-blue-600 outline-none" />
                    </div>
                  </div>
                </div>

                {/* Summary Card */}
                <div className="bg-slate-900 text-white p-6 rounded-3xl space-y-5 flex flex-col justify-between shadow-xl">
                  <div className="space-y-4">
                    <div className="flex items-center justify-between border-b border-slate-800 pb-3">
                      <span className="text-xs uppercase font-extrabold text-blue-400 tracking-wider">
                        Resumo do Cálculo
                      </span>
                      <span className="bg-blue-500/20 text-blue-300 text-[10px] font-black px-2 py-0.5 rounded-full border border-blue-500/30 uppercase">
                        {quantity}x
                      </span>
                    </div>

                    <div className="space-y-2 text-xs">
                      <div className="flex justify-between text-slate-300">
                        <span>Mídia ({selectedMedia.name}):</span>
                        <strong className="text-white">{formatPrice(basePricePerItem)}</strong>
                      </div>

                      {!isUnitItem && (
                        <div className="flex justify-between text-slate-300">
                          <span>Dimensões:</span>
                          <strong className="text-white">{widthCm}x{heightCm}cm ({areaM2.toFixed(2)}m²)</strong>
                        </div>
                      )}
                      {packagingCharge > 0 && (
                        <div className="flex justify-between text-slate-300">
                          <span>Embalagem:</span>
                          <strong className="text-white">{formatPrice(packagingCharge)}</strong>
                        </div>
                      )}

                      <div className="flex justify-between text-slate-300">
                        <span>Acabamentos ({activeFinishes.length}):</span>
                        <strong className="text-white">{formatPrice(finishesTotalCost)}</strong>
                      </div>

                      <div className="pt-2 border-t border-slate-800 flex justify-between text-slate-300">
                        <span>Preço Unitário:</span>
                        <strong className="text-emerald-400 font-extrabold">{formatPrice(unitPriceFinal)}</strong>
                      </div>
                      {minApplied && (
                        <p className="text-[11px] text-amber-300">Pedido mínimo aplicado: {formatPrice(minTotal)}.</p>
                      )}
                    </div>
                  </div>

                  <div className="pt-4 border-t border-slate-800 space-y-3">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block tracking-wider">
                        VALOR TOTAL CALCULADO
                      </span>
                      <strong className="text-3xl font-black text-emerald-400 tracking-tight">
                        {formatPrice(grandTotal)}
                      </strong>
                    </div>

                    <div className="space-y-2">
                      <button
                        onClick={() => saveAsQuote(true)}
                        disabled={savingQuote}
                        className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase tracking-wider py-3.5 px-4 rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                      >
                        <Send size={16} /> Salvar e enviar no WhatsApp
                      </button>

                      <button
                        onClick={() => saveAsQuote(false)}
                        disabled={savingQuote}
                        className="w-full bg-blue-500 hover:bg-blue-400 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wider py-3 px-4 rounded-xl transition-all flex items-center justify-center gap-2"
                      >
                        <Save size={16} /> Salvar para enviar depois
                      </button>

                      <div className="grid grid-cols-2 gap-2">
                        <button onClick={handleFinishAndSendToPos} className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-[11px] uppercase tracking-wider py-2.5 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5">
                          <ShoppingBag size={14} /> Lançar no PDV
                        </button>
                        <button onClick={copySummaryText} className="bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-[11px] uppercase tracking-wider py-2.5 px-2 rounded-xl transition-all flex items-center justify-center gap-1.5">
                          <Copy size={14} /> Copiar texto
                        </button>
                      </div>
                    </div>
                  </div>

                </div>

              </div>
            </div>
          )}

        </div>

        {/* Footer Navigation Buttons */}
        <div className="bg-white border-t border-slate-200 p-4 px-6 flex items-center justify-between shrink-0">
          {step > 1 ? (
            <button
              onClick={() => setStep((step - 1) as any)}
              className="px-5 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold uppercase tracking-wider rounded-xl transition-colors flex items-center gap-2"
            >
              <ArrowLeft size={16} /> Voltar
            </button>
          ) : (
            <div />
          )}

          {step < 3 ? (
            <button
              onClick={() => setStep((step + 1) as any)}
              disabled={noMedia}
              className="disabled:opacity-40 px-6 py-2.5 bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider rounded-xl transition-all shadow-md flex items-center gap-2"
            >
              Avançar <ArrowRight size={16} />
            </button>
          ) : null}
        </div>

      </div>
    </div>
  );
}
