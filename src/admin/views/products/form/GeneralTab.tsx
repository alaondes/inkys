import { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoriesModal } from '../CategoriesModal';
import { TypesModal } from '../TypesModal';
import { Trash2, PlusCircle, MinusCircle, Bold, Italic, AlignLeft } from 'lucide-react';
import type { Product } from '../../../../data/products';
import { useSettings } from '../../../../context/SettingsContext';
import { generateNextSku } from '../utils';
import { getProductType, getPersonalization, productTypeOptions } from '../../../../utils/productType';
import { ProductFormTabProps, inputClass, labelClass } from './types';
import { TermHelp } from '../../../components/TermHelp';

interface GeneralTabProps extends ProductFormTabProps {
  /** Catalog used to continue SKU numbering when the category changes. */
  products: Product[];
}

/** "Cadastro Geral": name, SKU, category, observation, description, sizes and colors. */
export function GeneralTab({ formData, setFormData, products }: GeneralTabProps) {
  const { settings, updateSettings } = useSettings();
  const descriptionRef = useRef<HTMLTextAreaElement>(null);
  const [gerCategorias, setGerCategorias] = useState(false);
  const [gerTipos, setGerTipos] = useState(false);

  const insertFormatting = (tagStart: string, tagEnd: string) => {
    if (!descriptionRef.current) return;
    const start = descriptionRef.current.selectionStart;
    const end = descriptionRef.current.selectionEnd;
    const text = formData.description || "";
    const selectedText = text.substring(start, end);
    const newText = text.substring(0, start) + tagStart + selectedText + tagEnd + text.substring(end);
    setFormData({ ...formData, description: newText });

    // Focus back on the textarea and place cursor correctly
    setTimeout(() => {
      if (descriptionRef.current) {
        descriptionRef.current.focus();
        descriptionRef.current.setSelectionRange(
          start + tagStart.length + selectedText.length,
          start + tagStart.length + selectedText.length
        );
      }
    }, 0);
  };

  const handleCategoryChange = (newCat: string) => {
    const updates: Partial<Product> = { category: newCat };
    const previousAutoSku = generateNextSku(formData.category || "", settings, products);
    if (!formData.sku || formData.sku === previousAutoSku) {
      updates.sku = generateNextSku(newCat, settings, products);
    }
    setFormData({ ...formData, ...updates });
  };

  const handleNewCategory = () => {
    const nome = (window.prompt('Nome da nova categoria:') || '').trim();
    if (!nome) return;
    const existente = (settings.categories || []).find(c => c.toLowerCase() === nome.toLowerCase());
    if (!existente) updateSettings({ categories: [...(settings.categories || []), nome] });
    handleCategoryChange(existente || nome);
  };

  const handleNewType = () => {
    const nome = (window.prompt('Nome do novo tipo de produto:') || '').trim();
    if (!nome) return;
    const todos = productTypeOptions(settings.customProductTypes);
    const existente = todos.find(t => t.toLowerCase() === nome.toLowerCase());
    if (!existente) updateSettings({ customProductTypes: [...(settings.customProductTypes || []), nome] });
    setFormData({ ...formData, productType: existente || nome });
  };

  // Sizes
  const handleAddSize = () => setFormData({ ...formData, sizes: [...(formData.sizes || []), 'Novo Tamanho'] });
  const handleUpdateSize = (index: number, value: string) => {
    const currentSizes = [...(formData.sizes || [])];
    currentSizes[index] = value;
    setFormData({ ...formData, sizes: currentSizes });
  };
  const handleRemoveSize = (index: number) => {
    const currentSizes = [...(formData.sizes || [])];
    currentSizes.splice(index, 1);
    setFormData({ ...formData, sizes: currentSizes });
  };

  // Colors
  const handleAddColor = () => setFormData({ ...formData, colors: [...(formData.colors || []), { name: 'Nova Cor', hex: '#ffffff' }] });
  const handleUpdateColor = (index: number, key: 'name' | 'hex', value: string) => {
    const currentColors = [...(formData.colors || [])];
    currentColors[index] = { ...currentColors[index], [key]: value };
    setFormData({ ...formData, colors: currentColors });
  };
  const handleRemoveColor = (index: number) => {
    const currentColors = [...(formData.colors || [])];
    currentColors.splice(index, 1);
    setFormData({ ...formData, colors: currentColors });
  };

  const formatButton = 'p-1 rounded bg-gray-100 hover:bg-gray-200 text-gray-700';

  return (
    <>
      {gerCategorias && createPortal(<div className="relative z-[70]"><CategoriesModal onClose={() => setGerCategorias(false)} /></div>, document.body)}
      {gerTipos && <TypesModal onClose={() => setGerTipos(false)} />}
      <div className="space-y-1 col-span-2">
        <label className={labelClass}>Nome do Produto</label>
        <input required type="text" value={formData.name || ""} onChange={e => setFormData({ ...formData, name: e.target.value })} className={inputClass} />
      </div>

      <div className="space-y-1 col-span-2 md:col-span-1">
        <label className={`${labelClass} inline-flex items-center gap-1`}>Código / SKU <TermHelp nome="SKU" /></label>
        <input type="text" value={formData.sku || ""} onChange={e => setFormData({ ...formData, sku: e.target.value })} placeholder="Ex: CAN-001" className={inputClass} />
        <p className="text-[11px] text-gray-400">Gerado sozinho ao escolher a categoria (ex.: CAN-001). Pode trocar por outro código.</p>
      </div>

      <div className="space-y-1 col-span-2 md:col-span-1">
        <div className="flex items-center justify-between gap-2">
          <label className={labelClass}>Categoria</label>
          <span className="flex gap-3"><button type="button" onClick={() => setGerCategorias(true)} className="text-[11px] font-bold text-gray-500 hover:underline">Editar / excluir</button><button type="button" onClick={handleNewCategory} className="text-[11px] font-bold text-blue-600 hover:underline">+ Nova categoria</button></span>
        </div>
        <select value={formData.category || ""} onChange={e => handleCategoryChange(e.target.value)} className={inputClass}>
          <option value="">Selecione uma categoria...</option>
          {settings.categories?.map((cat, idx) => (
            <option key={idx} value={cat}>{cat}</option>
          ))}
        </select>
      </div>

      <div className="space-y-1 col-span-2 md:col-span-1">
        <div className="flex items-center justify-between gap-2">
          <label className={labelClass}>Tipo de produto</label>
          <span className="flex gap-3"><button type="button" onClick={() => setGerTipos(true)} className="text-[11px] font-bold text-gray-500 hover:underline">Editar / excluir</button><button type="button" onClick={handleNewType} className="text-[11px] font-bold text-blue-600 hover:underline">+ Novo tipo</button></span>
        </div>
        <select value={formData.productType || ""} onChange={e => setFormData({ ...formData, productType: e.target.value || undefined })} className={inputClass}>
          <option value="">Automático (pelo nome: {getProductType({ name: formData.name || '', category: formData.category || '' })})</option>
          {formData.productType && !productTypeOptions(settings.customProductTypes).includes(formData.productType) && <option value={formData.productType}>{formData.productType}</option>}
          {productTypeOptions(settings.customProductTypes).map(t => <option key={t} value={t}>{t}</option>)}
        </select>
      </div>

      {(() => {
        const pz = getPersonalization({ name: formData.name || '', personalizable: formData.personalizable, askPhoto: formData.askPhoto, askText: formData.askText, askMusic: formData.askMusic, personalizationNote: formData.personalizationNote });
        const setPz = (changes: Partial<Product>) => setFormData({ ...formData, personalizable: pz.enabled, askPhoto: pz.photo, askText: pz.text, askMusic: pz.music, ...changes });
        return (
          <div className="col-span-2 rounded-2xl border border-amber-200 bg-amber-50/60 p-4 space-y-3">
            <label className="flex items-center justify-between gap-3 cursor-pointer">
              <span>
                <span className="block text-sm font-black text-slate-900">Produto personalizável</span>
                <span className="block text-xs text-slate-500">O cliente envia foto, nome ou música ao comprar e ganha o selo "Personalizável".</span>
              </span>
              <input type="checkbox" checked={pz.enabled} onChange={e => setPz({ personalizable: e.target.checked })} className="w-5 h-5 accent-amber-500" />
            </label>
            {pz.enabled && (
              <>
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-slate-700">
                  <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={pz.photo} onChange={e => setPz({ askPhoto: e.target.checked })} className="w-4 h-4 accent-amber-500" /> Pedir foto / arquivo</label>
                  <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={pz.text} onChange={e => setPz({ askText: e.target.checked })} className="w-4 h-4 accent-amber-500" /> Pedir nome ou mensagem</label>
                  <label className="flex items-center gap-2 cursor-pointer"><input type="checkbox" checked={pz.music} onChange={e => setPz({ askMusic: e.target.checked })} className="w-4 h-4 accent-amber-500" /> Pedir link de música</label>
                </div>
                <div className="space-y-1">
                  <label className={labelClass}>Instruções para o cliente (opcional)</label>
                  <input type="text" placeholder="Ex: Use uma foto na vertical. O nome vai no campo 'Com amor, para o ...'" value={formData.personalizationNote || ''} onChange={e => setPz({ personalizationNote: e.target.value })} className={inputClass} />
                </div>
              </>
            )}
          </div>
        );
      })()}

      <div className="space-y-1 col-span-2">
        <label className={labelClass}>Observação do Produto (Opcional)</label>
        <input
          type="text"
          placeholder="Ex: O link de acesso será enviado após o pagamento"
          value={formData.observation || ''}
          onChange={e => setFormData({ ...formData, observation: e.target.value })}
          className={inputClass}
        />
      </div>

      <div className="space-y-1 col-span-2">
        <div className="flex justify-between items-end mb-1">
          <label className={labelClass}>Descrição</label>
          <div className="flex gap-1">
            <button type="button" onClick={() => insertFormatting('<strong>', '</strong>')} className={formatButton} title="Negrito"><Bold size={14} /></button>
            <button type="button" onClick={() => insertFormatting('<em>', '</em>')} className={formatButton} title="Itálico"><Italic size={14} /></button>
            <button type="button" onClick={() => insertFormatting('<p>', '</p>')} className={formatButton} title="Parágrafo"><AlignLeft size={14} /></button>
            <button type="button" onClick={() => insertFormatting('<br/>', '')} className="p-1 px-2 rounded bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold" title="Quebra de Linha">BR</button>
          </div>
        </div>
        <textarea
          ref={descriptionRef}
          rows={6}
          value={formData.description || ""}
          onChange={e => setFormData({ ...formData, description: e.target.value })}
          className={`${inputClass} resize-y`}
        />
      </div>

      <div className="col-span-2 space-y-3 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <label className={labelClass}>Tamanhos <span className="text-gray-400 lowercase">(opcional)</span></label>
          <button type="button" onClick={handleAddSize} className="flex items-center gap-1 text-[10px] uppercase font-bold text-[var(--color-primary)] hover:brightness-110">
            <PlusCircle size={14} /> Adicionar Tamanho
          </button>
        </div>

        {formData.sizes && formData.sizes.length > 0 && (
          <div className="space-y-2">
            {formData.sizes.map((size, index) => (
              <div key={index} className="flex items-center gap-3">
                <input
                  type="text"
                  value={size}
                  onChange={e => {
                    const extras = { ...(formData.sizeExtras || {}) };
                    if (extras[size] !== undefined) { extras[e.target.value] = extras[size]; delete extras[size]; }
                    setFormData(prev => ({ ...prev, sizeExtras: extras }));
                    handleUpdateSize(index, e.target.value);
                  }}
                  className="flex-1 bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none uppercase font-bold"
                  placeholder="Tamanho / metragem (ex: P, M, 2m)"
                />
                <input
                  type="number" min={0} step="0.01" title="Acréscimo no preço (R$)"
                  value={formData.sizeExtras?.[size] ?? ''}
                  onChange={e => setFormData(prev => ({ ...prev, sizeExtras: { ...(prev.sizeExtras || {}), [size]: Number(e.target.value) || 0 } }))}
                  className="w-24 bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm outline-none"
                  placeholder="+R$"
                />
                <button
                  type="button"
                  onClick={() => handleRemoveSize(index)}
                  className="p-2.5 text-gray-400 hover:text-red-500 bg-gray-50 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <Trash2 size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="col-span-2 space-y-3 pt-4 border-t border-gray-100">
        <div className="flex items-center justify-between">
          <label className={labelClass}>Variações / Cores <span className="text-gray-400 lowercase">(opcional)</span></label>
          <button type="button" onClick={handleAddColor} className="flex items-center gap-1 text-[10px] uppercase font-bold text-[var(--color-primary)] hover:brightness-110">
            <PlusCircle size={14} /> Adicionar Cor
          </button>
        </div>

        {formData.colors && formData.colors.length > 0 && (
          <div className="space-y-2">
            {formData.colors.map((color, index) => (
              <div key={index} className="flex items-center gap-3">
                <input
                  title="Cor (Hexadecimal)"
                  type="color"
                  value={color.hex.startsWith('linear-gradient') ? '#ffffff' : color.hex}
                  onChange={e => handleUpdateColor(index, 'hex', e.target.value)}
                  disabled={color.hex.startsWith('linear')}
                  className="w-10 h-10 rounded cursor-pointer bg-transparent border-none appearance-none p-0 shrink-0"
                />
                <input
                  type="text"
                  value={color.name}
                  onChange={e => handleUpdateColor(index, 'name', e.target.value)}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none"
                  placeholder="Nome da cor"
                />
                <input
                  type="number" min={0} step="0.01" title="Acréscimo no preço (R$)"
                  value={color.extra ?? ''}
                  onChange={e => handleUpdateColor(index, 'extra' as any, Number(e.target.value) || 0 as any)}
                  className="w-24 bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm outline-none shrink-0"
                  placeholder="+R$"
                />
                <button type="button" onClick={() => handleRemoveColor(index)} className="p-2 text-red-500 hover:text-red-600 transition-colors shrink-0">
                  <MinusCircle size={18} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="bg-white border border-gray-200 rounded-xl p-4 space-y-3">
        <p className="text-sm font-bold text-gray-900">Formas de pagamento</p>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={labelClass}>Parcelamento</label>
            <select
              value={formData.installments ?? ''}
              onChange={e => setFormData(prev => ({ ...prev, installments: e.target.value === '' ? undefined : Number(e.target.value) }))}
              className={inputClass}
            >
              <option value="">Padrão da loja ({settings.installments || 2}x)</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map(n => <option key={n} value={n}>{n}x sem juros</option>)}
            </select>
          </div>
          <div>
            <label className={labelClass}>Desconto PIX (%)</label>
            <input
              type="number" min={0} max={90} step="0.5"
              value={formData.pixDiscount === undefined ? '' : Math.round(formData.pixDiscount * 1000) / 10}
              onChange={e => setFormData(prev => ({ ...prev, pixDiscount: e.target.value === '' ? undefined : Math.min(0.9, Math.max(0, Number(e.target.value) / 100)) }))}
              className={inputClass}
              placeholder={`Padrão: ${Math.round((settings.pixDiscount ?? 0.10) * 100)}`}
            />
          </div>
        </div>
        <p className="text-xs text-gray-500">Deixe em branco para usar o padrão definido em Financeiro. Aparece na página do produto.</p>
      </div>
    </>
  );
}
