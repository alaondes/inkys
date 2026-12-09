import React, { useState } from 'react';
import { toast } from 'react-hot-toast';
import { Product } from '../../data/products';
import { SkuPatternManager } from '../components/SkuPatternManager';
import { useProducts } from '../../context/ProductContext';
import { useSettings } from '../../context/SettingsContext';
import { ProductsHeader } from './products/ProductsHeader';
import { ProductBannersPanel, useProductBanners } from './products/ProductBannersPanel';
import { CategoryFilterPills, SearchAndViewBar, UnsavedOrderAlert, ViewMode } from './products/ProductsFilters';
import { ProductGrid, ProductListActions, ProductMobileList, ProductTable } from './products/ProductLists';
import { ProductFormModal } from './products/form/ProductFormModal';
import { CategoriesModal } from './products/CategoriesModal';
import { ProfitBreakdownModal } from './products/ProfitBreakdownModal';
import { computeRulesBasedPrice, formatBRL, withErrorDetails } from './products/utils';
import { getProductType } from '../../utils/productType';

export function Products() {
  const { products, setProducts, updateProduct, deleteProduct } = useProducts();
  const { settings } = useSettings();
  const banners = useProductBanners();

  const [search, setSearch] = useState('');
  const [showBanners, setShowBanners] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('Todos');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('Todos');
  const [onlyHidden, setOnlyHidden] = useState(false);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [initialCategory, setInitialCategory] = useState('');
  const [isCategoriesModalOpen, setIsCategoriesModalOpen] = useState(false);
  const [isSkuModalOpen, setIsSkuModalOpen] = useState(false);
  const [profitModalProduct, setProfitModalProduct] = useState<Product | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Local copy of the catalog, so reordering / SKU changes can be reviewed before saving
  const [localProducts, setLocalProducts] = useState<Product[]>([]);
  const [hasUnsavedOrder, setHasUnsavedOrder] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  React.useEffect(() => {
    if (!hasUnsavedOrder) {
      setLocalProducts(products);
    }
  }, [products, hasUnsavedOrder]);

  const handleSaveOrder = async () => {
    setIsSavingOrder(true);
    try {
      await setProducts(localProducts);
      setHasUnsavedOrder(false);
    } catch {
      // keeps the alert visible so the user can retry
    } finally {
      setIsSavingOrder(false);
    }
  };

  const handleDiscardOrder = () => {
    setLocalProducts(products);
    setHasUnsavedOrder(false);
  };

  const filteredProducts = localProducts.filter(p => {
    const term = search.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term) ||
      (p.sku || '').toLowerCase().includes(term);
    const matchesCategory = selectedCategoryFilter === 'Todos' || (p.category || 'Sem Categoria') === selectedCategoryFilter;
    const matchesType = selectedTypeFilter === 'Todos' || getProductType(p) === selectedTypeFilter;
    const matchesHidden = !onlyHidden || !!p.hidden;
    return matchesSearch && matchesCategory && matchesType && matchesHidden;
  });
  const hiddenCount = localProducts.filter(p => p.hidden).length;

  const typesWithCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    localProducts.forEach(p => { const t = getProductType(p); counts[t] = (counts[t] || 0) + 1; });
    return counts;
  }, [localProducts]);

  const categoriesWithCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    localProducts.forEach(p => {
      const cat = p.category || 'Sem Categoria';
      counts[cat] = (counts[cat] || 0) + 1;
    });
    return counts;
  }, [localProducts]);

  const handleOpenModal = (product?: Product, category?: string) => {
    setEditingProduct(product || null);
    setInitialCategory(product ? '' : (category || ''));
    setIsModalOpen(true);
  };

  const handleDeleteConfirmed = async (id: string) => {
    const loadToast = toast.loading('Excluindo produto...');
    try {
      await deleteProduct(id);
      setLocalProducts(prev => prev.filter(p => p.id !== id));
      toast.success('Produto excluído com sucesso!', { id: loadToast });
      setConfirmDeleteId(null);
    } catch (err: any) {
      console.error(err);
      toast.error(withErrorDetails('Erro ao excluir o produto.', err), { id: loadToast });
    }
  };

  const handleRecalculateSingleProductPrice = async (product: Product) => {
    if (!product.costPrice || product.costPrice <= 0) {
      toast.error("Este produto não possui preço de custo cadastrado.");
      return;
    }

    const loadToast = toast.loading(`Recalculando preço para: ${product.name}...`);
    try {
      const updatedProduct = { ...product, price: computeRulesBasedPrice(product, settings) };
      await updateProduct(updatedProduct);
      setLocalProducts(prev => prev.map(p => p.id === product.id ? updatedProduct : p));
      toast.success(`Preço recalculado com sucesso: R$ ${formatBRL(updatedProduct.price)}`, { id: loadToast });
    } catch (err) {
      console.error(err);
      toast.error('Erro ao recalcular o preço deste produto.', { id: loadToast });
    }
  };

  // Oculta ou mostra o produto na loja com um clique (grava na hora, sem abrir o cadastro).
  const handleToggleHidden = async (product: Product) => {
    const updated = { ...product, hidden: !product.hidden };
    setLocalProducts(prev => prev.map(p => p.id === product.id ? updated : p));
    try {
      await updateProduct(updated);
      toast.success(updated.hidden ? `"${product.name}" ocultado da loja.` : `"${product.name}" visível na loja.`);
    } catch (err) {
      console.error(err);
      setLocalProducts(prev => prev.map(p => p.id === product.id ? product : p));
      toast.error('Não foi possível alterar a visibilidade do produto.');
    }
  };

  const listActions: ProductListActions = {
    onEdit: (product) => handleOpenModal(product),
    onShowProfit: setProfitModalProduct,
    onRecalculatePrice: handleRecalculateSingleProductPrice,
    onToggleHidden: handleToggleHidden,
    confirmDeleteId,
    onAskDelete: setConfirmDeleteId,
    onConfirmDelete: handleDeleteConfirmed,
  };

  return (
    <div className="space-y-4 lg:space-y-6">
      <ProductsHeader
        productCount={localProducts.length}
        bannerCount={banners.localBanners.length}
        showBanners={showBanners}
        onToggleBanners={() => setShowBanners(!showBanners)}
        onOpenSkus={() => setIsSkuModalOpen(true)}
        onOpenCategories={() => setIsCategoriesModalOpen(true)}
        onNewProduct={() => handleOpenModal()}
      />

      {showBanners && <ProductBannersPanel {...banners} />}

      <div>
        <p className="text-[10px] uppercase tracking-wider font-black text-slate-400 mb-1.5 ml-1">Por tipo de produto</p>
        <CategoryFilterPills
          totalCount={localProducts.length}
          categories={Object.keys(typesWithCounts).sort()}
          counts={typesWithCounts}
          selected={selectedTypeFilter}
          onSelect={setSelectedTypeFilter}
        />
      </div>

      <p className="text-[10px] uppercase tracking-wider font-black text-slate-400 -mb-2 ml-1">Por tema</p>
      <CategoryFilterPills
        totalCount={localProducts.length}
        categories={Object.keys(categoriesWithCounts).sort()}
        counts={categoriesWithCounts}
        selected={selectedCategoryFilter}
        onSelect={setSelectedCategoryFilter}
      />

      <SearchAndViewBar search={search} onSearchChange={setSearch} viewMode={viewMode} onViewModeChange={setViewMode} />

      {hiddenCount > 0 && (
        <button
          type="button"
          onClick={() => setOnlyHidden(v => !v)}
          className={`text-xs font-bold px-3 py-1.5 rounded-full border transition-colors ${onlyHidden ? 'bg-slate-800 text-white border-slate-800' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
        >
          {onlyHidden ? `Mostrando só ocultos (${hiddenCount}) — clique para ver todos` : `Ver só os ocultos (${hiddenCount})`}
        </button>
      )}

      {hasUnsavedOrder && (
        <UnsavedOrderAlert isSaving={isSavingOrder} onDiscard={handleDiscardOrder} onSave={handleSaveOrder} />
      )}

      <ProductMobileList products={filteredProducts} onEdit={listActions.onEdit} onShowProfit={listActions.onShowProfit} onToggleHidden={listActions.onToggleHidden} />

      <div className="hidden lg:block">
        {viewMode === 'grid'
          ? <ProductGrid products={filteredProducts} {...listActions} />
          : <ProductTable products={filteredProducts} {...listActions} />}
      </div>

      {isModalOpen && (
        <ProductFormModal
          editingProduct={editingProduct}
          initialCategory={initialCategory}
          localProducts={localProducts}
          setLocalProducts={setLocalProducts}
          onClose={() => setIsModalOpen(false)}
        />
      )}

      {isSkuModalOpen && (
        <SkuPatternManager
          onClose={() => setIsSkuModalOpen(false)}
          products={localProducts}
          onProductsUpdated={(updated) => {
            setLocalProducts(updated);
            setHasUnsavedOrder(true);
          }}
        />
      )}

      {isCategoriesModalOpen && <CategoriesModal onClose={() => setIsCategoriesModalOpen(false)} />}

      {profitModalProduct && (
        <ProfitBreakdownModal product={profitModalProduct} onClose={() => setProfitModalProduct(null)} />
      )}
    </div>
  );
}
