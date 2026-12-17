import { useState } from 'react';
import { createPortal } from 'react-dom';
import { CategoriesModal } from './CategoriesModal';
import { X, Tags } from 'lucide-react';
import { toast } from 'react-hot-toast';
import type { Product } from '../../../data/products';
import { useProducts } from '../../../context/ProductContext';
import { useSettings } from '../../../context/SettingsContext';
import { getProductType, productTypeOptions } from '../../../utils/productType';
import { TypesModal } from './TypesModal';
import { generateNextSku } from './utils';

const campo = 'w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none';
const rotulo = 'text-[10px] uppercase tracking-wider font-bold text-gray-500';

/** Edita só Código/SKU, Categoria e Tipo de um produto, direto no catálogo. */
export function QuickOrganizeModal({ product, onClose, onSaved }: { product: Product; onClose: () => void; onSaved: (p: Product) => void }) {
  const { products, updateProduct } = useProducts();
  const { settings, updateSettings } = useSettings();
  const [sku, setSku] = useState(product.sku || '');
  const [category, setCategory] = useState(product.category || '');
  const [type, setType] = useState(product.productType || '');
  const [saving, setSaving] = useState(false);
  const [gerCategorias, setGerCategorias] = useState(false);

  const [gerTipos, setGerTipos] = useState(false);

  const categorias = settings.categories || [];
  const tipos = productTypeOptions(settings.customProductTypes);

  const mudarCategoria = (nova: string) => {
    // Só troca o código sozinho se ele estiver vazio ou ainda for o automático da categoria antiga.
    const skuAutoAntigo = generateNextSku(category, settings, products);
    if (!sku || sku === skuAutoAntigo) setSku(generateNextSku(nova, settings, products));
    setCategory(nova);
  };

  const novaCategoria = () => {
    const nome = (window.prompt('Nome da nova categoria:') || '').trim();
    if (!nome) return;
    const existente = categorias.find(c => c.toLowerCase() === nome.toLowerCase());
    if (!existente) updateSettings({ categories: [...categorias, nome] });
    mudarCategoria(existente || nome);
  };

  const novoTipo = () => {
    const nome = (window.prompt('Nome do novo tipo de produto:') || '').trim();
    if (!nome) return;
    const existente = tipos.find(t => t.toLowerCase() === nome.toLowerCase());
    if (!existente) updateSettings({ customProductTypes: [...(settings.customProductTypes || []), nome] });
    setType(existente || nome);
  };

  const salvar = async () => {
    const skuFinal = sku.trim();
    if (skuFinal && products.some(p => p.id !== product.id && (p.sku || '').trim().toLowerCase() === skuFinal.toLowerCase())) {
      toast.error('Já existe outro produto com este código.');
      return;
    }
    setSaving(true);
    try {
      const atualizado: Product = { ...product, sku: skuFinal, category, productType: type };
      await updateProduct(atualizado);
      onSaved(atualizado);
      toast.success('Produto atualizado.');
      onClose();
    } catch {
      toast.error('Não foi possível salvar.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={onClose}>
      <div className="bg-white w-full max-w-md rounded-2xl p-6 border border-gray-200 shadow-xl space-y-4" onClick={e => e.stopPropagation()}>
        <div className="flex justify-between items-start gap-3 pb-3 border-b border-gray-100">
          <div className="min-w-0">
            <h3 className="text-lg font-bold flex items-center gap-2"><Tags size={20} /> Código, categoria e tipo</h3>
            <p className="text-xs text-gray-500 truncate mt-0.5">{product.name}</p>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900"><X size={22} /></button>
        </div>

        <div className="space-y-1">
          <label className={rotulo}>Código / SKU</label>
          <input value={sku} onChange={e => setSku(e.target.value)} placeholder="Ex: CAN-001" className={campo} />
          <p className="text-[11px] text-gray-400">Gerado sozinho ao trocar a categoria (se você não tiver mudado o código à mão). Pode escrever o seu.</p>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className={rotulo}>Categoria</label>
            <span className="flex gap-3">
              <button type="button" onClick={() => setGerCategorias(true)} className="text-[11px] font-bold text-gray-500 hover:underline">Editar / excluir</button>
              <button type="button" onClick={novaCategoria} className="text-[11px] font-bold text-blue-600 hover:underline">+ Nova categoria</button>
            </span>
          </div>
          <select value={category} onChange={e => mudarCategoria(e.target.value)} className={campo}>
            <option value="">Selecione uma categoria...</option>
            {category && !categorias.includes(category) && <option value={category}>{category}</option>}
            {categorias.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between">
            <label className={rotulo}>Tipo de produto</label>
            <span className="flex gap-3">
              <button type="button" onClick={() => setGerTipos(true)} className="text-[11px] font-bold text-gray-500 hover:underline">Editar / excluir</button>
              <button type="button" onClick={novoTipo} className="text-[11px] font-bold text-blue-600 hover:underline">+ Novo tipo</button>
            </span>
          </div>
          <select value={type} onChange={e => setType(e.target.value)} className={campo}>
            <option value="">Automático (pelo nome: {getProductType({ name: product.name, category })})</option>
            {type && !tipos.includes(type) && <option value={type}>{type}</option>}
            {tipos.map(t => <option key={t} value={t}>{t}</option>)}
          </select>
        </div>

        <div className="flex gap-2 pt-2">
          <button onClick={onClose} className="flex-1 py-3 rounded-xl border border-gray-200 text-sm font-bold text-gray-600 hover:bg-gray-50">Cancelar</button>
          <button onClick={salvar} disabled={saving} className="flex-1 py-3 rounded-xl bg-slate-900 text-white text-sm font-black uppercase tracking-wider hover:bg-slate-700 disabled:opacity-60">{saving ? 'Salvando...' : 'Salvar'}</button>
        </div>
        {gerCategorias && createPortal(<div className="relative z-[70]"><CategoriesModal onClose={() => setGerCategorias(false)} /></div>, document.body)}
        {gerTipos && <TypesModal onClose={() => setGerTipos(false)} />}
      </div>
    </div>
  );
}
