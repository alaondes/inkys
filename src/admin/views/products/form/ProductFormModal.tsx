import React, { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'react-hot-toast';
import type { Product } from '../../../../data/products';
import { useProducts } from '../../../../context/ProductContext';
import { useSettings } from '../../../../context/SettingsContext';
import { generateNextSku, withErrorDetails } from '../utils';
import { GeneralTab } from './GeneralTab';
import { PricingTab } from './PricingTab';
import { StockTab } from './StockTab';
import type { ProductFormData } from './types';

type FormTab = 'geral' | 'precificacao' | 'estoque';

const TABS: { id: FormTab; label: string }[] = [
  { id: 'geral', label: '📋 Cadastro Geral' },
  { id: 'precificacao', label: '💰 Precificação & Custos' },
  { id: 'estoque', label: '📦 Estoque & Vitrine' },
];

const EMPTY_PRODUCT: ProductFormData = {
  name: '', category: '', sku: '', description: '', price: 0, costPrice: undefined, packagingCost: undefined, compareAtPrice: undefined, image: '', colors: []
};

/**
 * Puts the effective selling price in `price` and the higher "de" price in
 * `compareAtPrice`, whichever field the user typed them in.
 */
const normalizePrices = (price: number, compareAt: number | undefined) => {
  if (compareAt !== undefined && compareAt > 0 && price > 0) {
    if (compareAt < price) return { price: compareAt, compareAtPrice: price };
    if (compareAt === price) return { price, compareAtPrice: undefined };
  }
  return { price, compareAtPrice: compareAt };
};

interface ProductFormModalProps {
  /** Product being edited, or null to create one. */
  editingProduct: Product | null;
  /** Product to copy into a brand-new one. */
  duplicateFrom?: Product | null;
  /** Category preselected for a new product. */
  initialCategory: string;
  localProducts: Product[];
  setLocalProducts: React.Dispatch<React.SetStateAction<Product[]>>;
  onClose: () => void;
}

export function ProductFormModal({ editingProduct, duplicateFrom, initialCategory, localProducts, setLocalProducts, onClose }: ProductFormModalProps) {
  const { setProducts, addProduct, updateProduct } = useProducts();
  const { settings, updateSettings } = useSettings();
  // Filled once, when the modal opens. Settings updates arriving while it is open
  // (e.g. from Firestore) must not overwrite what the user is typing.
  const [formData, setFormData] = useState<ProductFormData>(() => {
    if (editingProduct) {
      const pkgId = (editingProduct as any).selectedPackagingId || (editingProduct.packagingCost === 0 ? 'none' : 'default');
      return {
        ...editingProduct,
        selectedPackagingId: pkgId,
        colors: editingProduct.colors ? [...editingProduct.colors] : []
      };
    }
    if (duplicateFrom) {
      const { id: _id, order: _order, ...rest } = duplicateFrom as any;
      return {
        ...rest,
        name: `${duplicateFrom.name} (cópia)`,
        sku: generateNextSku(duplicateFrom.category || '', settings, localProducts),
        selectedPackagingId: rest.selectedPackagingId || (duplicateFrom.packagingCost === 0 ? 'none' : 'default'),
        colors: duplicateFrom.colors ? [...duplicateFrom.colors] : []
      } as ProductFormData;
    }
    return {
      ...EMPTY_PRODUCT,
      category: initialCategory,
      sku: generateNextSku(initialCategory, settings, localProducts),
      selectedPackagingId: 'default',
      packagingCost: settings?.pricingRules?.defaultPackagingCost ?? 2.00
    };
  });
  const [activeTab, setActiveTab] = useState<FormTab>('geral');

  /** If the saved SKU is the one the category's SKU pattern generated, advance the pattern. */
  const bumpSkuPatternIfUsed = (product: Product) => {
    const pattern = settings.skuPatterns?.find(p => p.category === product.category);
    if (!pattern) return;
    const generatedSku = `${pattern.prefix}${String(pattern.nextNumber).padStart(3, '0')}`;
    if (product.sku === generatedSku) {
      const newPatterns = settings.skuPatterns!.map(p =>
        p.id === pattern.id ? { ...p, nextNumber: p.nextNumber + 1 } : p
      );
      Promise.resolve(updateSettings({ skuPatterns: newPatterns })).catch(console.error);
    }
  };

  const saveExisting = async (current: Product, finalFormData: ProductFormData, loadToast: string) => {
    const updatedProduct = { ...current, ...finalFormData } as Product;
    let productsToUpdate = [updatedProduct];

    // If the SKU prefix changed, rename the prefix of the other products in the category too
    const oldMatch = current.sku?.match(/^(.+?)(\d+)$/);
    const newMatch = updatedProduct.sku?.match(/^(.+?)(\d+)$/);
    if (oldMatch && newMatch && oldMatch[1] !== newMatch[1]) {
      const oldPrefix = oldMatch[1];
      const newPrefix = newMatch[1];
      const categoryProductsToUpdate = localProducts
        .filter(p => p.id !== updatedProduct.id && p.category === updatedProduct.category && p.sku?.startsWith(oldPrefix))
        .map(p => ({ ...p, sku: p.sku!.replace(oldPrefix, newPrefix) }));
      if (categoryProductsToUpdate.length > 0) {
        productsToUpdate = [updatedProduct, ...categoryProductsToUpdate];
      }
    }

    if (productsToUpdate.length === 1) {
      await updateProduct(updatedProduct);
      setLocalProducts(prev => prev.map(p => p.id === updatedProduct.id ? updatedProduct : p));
      toast.success('Produto atualizado com sucesso!', { id: loadToast });
    } else {
      // Bulk update
      const newLocal = localProducts.map(p => productsToUpdate.find(pu => pu.id === p.id) || p);
      setLocalProducts(newLocal);
      await setProducts(newLocal); // saves all and their orders
      toast.success(`Produto e ${productsToUpdate.length - 1} SKUs atualizados!`, { id: loadToast });
    }

    bumpSkuPatternIfUsed(updatedProduct);
  };

  const saveNew = async (finalFormData: ProductFormData, loadToast: string) => {
    const newProduct = { ...finalFormData, id: Date.now().toString() } as Product;
    await addProduct(newProduct);
    setLocalProducts(prev => [...prev, newProduct]);
    toast.success('Produto criado com sucesso!', { id: loadToast });
    bumpSkuPatternIfUsed(newProduct);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();

    // Auto-fallback main image to first gallery image if main image is empty/not set
    const mainImage = formData.image || (formData.gallery && formData.gallery[0]) || '';
    const finalFormData = { ...formData, ...normalizePrices(formData.price || 0, formData.compareAtPrice), image: mainImage };

    const loadToast = toast.loading(editingProduct ? 'Salvando alterações...' : 'Criando produto...');
    try {
      if (editingProduct) {
        await saveExisting(editingProduct, finalFormData, loadToast);
      } else {
        await saveNew(finalFormData, loadToast);
      }
      onClose();
    } catch (err: any) {
      console.error(err);
      toast.error(withErrorDetails('Erro ao salvar o produto no banco de dados.', err), { id: loadToast });
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div className="bg-white w-full max-w-xl rounded-t-3xl sm:rounded-2xl p-5 sm:p-6 relative border border-gray-200 shadow-xl max-h-[92dvh] sm:max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center mb-6 shrink-0 pb-2 border-b border-gray-100">
          <h3 className="text-xl font-bold uppercase tracking-wider text-gray-900">{editingProduct ? 'Editar Produto' : duplicateFrom ? 'Duplicar Produto' : 'Novo Produto'}</h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900"><X size={24} /></button>
        </div>

        <form onSubmit={handleSave} className="flex-1 flex flex-col min-h-0 text-gray-900">
          <div className="flex-1 overflow-y-auto pr-1 space-y-4 pb-4">
            {/* Tabs Selector */}
            <div className="flex border-b border-gray-100 mb-4 pb-1 overflow-x-auto shrink-0 gap-1">
              {TABS.map(tab => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all border ${
                    activeTab === tab.id
                      ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                      : 'bg-gray-50 text-gray-500 border-gray-200 hover:text-gray-800'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Tab Content */}
            <div className="grid grid-cols-2 gap-4">
              {activeTab === 'geral' && <GeneralTab formData={formData} setFormData={setFormData} products={localProducts} />}
              {activeTab === 'precificacao' && <PricingTab formData={formData} setFormData={setFormData} />}
              {activeTab === 'estoque' && <StockTab formData={formData} setFormData={setFormData} />}
            </div>
          </div>

          <div className="pt-4 grid grid-cols-2 gap-3 border-t border-gray-100 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="w-full px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider text-gray-500 hover:text-gray-900 bg-gray-50 hover:bg-gray-100 transition-all text-center border border-gray-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="w-full px-4 py-2.5 rounded-xl font-bold text-xs sm:text-sm uppercase tracking-wider bg-blue-600 text-white hover:bg-blue-500 transition-all shadow-sm text-center"
            >
              Salvar Produto
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
