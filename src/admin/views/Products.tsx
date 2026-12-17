import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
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
import { QuickOrganizeModal } from './products/QuickOrganizeModal';
import { ProfitBreakdownModal } from './products/ProfitBreakdownModal';
import { computeRulesBasedPrice, formatBRL, withErrorDetails } from './products/utils';
import { getProductType } from '../../utils/productType';
import { Modal, Field, inputCls, btnPrimary, btnGhost } from '../components/Modal';

export function Products() {
  const { products, setProducts, updateProduct, deleteProduct } = useProducts();
  const { settings } = useSettings();
  const banners = useProductBanners();
  const navigate = useNavigate();
  const [organizeProduct, setOrganizeProduct] = useState<Product | null>(null);

  const [search, setSearch] = useState('');
  const [showBanners, setShowBanners] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [selectedCategoryFilter, setSelectedCategoryFilter] = useState<string>('Todos');
  const [selectedTypeFilter, setSelectedTypeFilter] = useState<string>('Todos');
  const [onlyHidden, setOnlyHidden] = useState(false);
  const [onlyDup, setOnlyDup] = useState(false);
  const [duplicateFrom, setDuplicateFrom] = useState<Product | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [bulk, setBulk] = useState<null | { kind: 'category' | 'price' | 'cost'; value: string }>(null);
  const [bulkBusy, setBulkBusy] = useState(false);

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

  const dupNames = React.useMemo(() => {
    const seen: Record<string, number> = {};
    localProducts.forEach(p => { const k = p.name.trim().toLowerCase(); seen[k] = (seen[k] || 0) + 1; });
    return new Set(Object.keys(seen).filter(k => seen[k] > 1));
  }, [localProducts]);
  const dupCount = localProducts.filter(p => dupNames.has(p.name.trim().toLowerCase())).length;

  const filteredProducts = localProducts.filter(p => {
    const term = search.toLowerCase();
    const matchesSearch =
      p.name.toLowerCase().includes(term) ||
      (p.category || '').toLowerCase().includes(term) ||
      (p.sku || '').toLowerCase().includes(term);
    const matchesCategory = selectedCategoryFilter === 'Todos' || (p.category || 'Sem Categoria') === selectedCategoryFilter;
    const matchesType = selectedTypeFilter === 'Todos' || getProductType(p) === selectedTypeFilter;
    const matchesHidden = !onlyHidden || !!p.hidden;
    const matchesDup = !onlyDup || dupNames.has(p.name.trim().toLowerCase());
    return matchesSearch && matchesCategory && matchesType && matchesHidden && matchesDup;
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
    setDuplicateFrom(null);
    setEditingProduct(product || null);
    setInitialCategory(product ? '' : (category || ''));
    setIsModalOpen(true);
  };

  const handleDuplicate = (product: Product) => {
    setEditingProduct(null);
    setInitialCategory('');
    setDuplicateFrom(product);
    setIsModalOpen(true);
  };

  const toggleSelect = (id: string) => setSelectedIds(prev => {
    const n = new Set(prev);
    if (n.has(id)) n.delete(id); else n.add(id);
    return n;
  });

  // Aplica a mesma mudança a todos os produtos marcados.
  const applyBulk = async (change: (p: Product) => Product, okMsg: string) => {
    const targets = localProducts.filter(p => selectedIds.has(p.id));
    if (!targets.length) return;
    setBulkBusy(true);
    const loadToast = toast.loading(`Atualizando ${targets.length} produto(s)...`);
    let done = 0;
    try {
      for (const p of targets) {
        const upd = change(p);
        await updateProduct(upd);
        setLocalProducts(prev => prev.map(x => x.id === p.id ? upd : x));
        done++;
      }
      toast.success(`${okMsg} (${done} produto(s)).`, { id: loadToast });
      setSelectedIds(new Set());
      setBulk(null);
    } catch (err: any) {
      toast.error(withErrorDetails(`Parou após ${done} de ${targets.length} produtos.`, err), { id: loadToast });
    } finally {
      setBulkBusy(false);
    }
  };

  const submitBulk = () => {
    if (!bulk) return;
    if (bulk.kind === 'category') {
      const cat = bulk.value.trim();
      if (!cat) return toast.error('Escolha a categoria.');
      applyBulk(p => ({ ...p, category: cat }), `Categoria alterada para "${cat}"`);
    } else if (bulk.kind === 'cost') {
      const costPrice = Number(bulk.value.replace(',', '.'));
      if (!(costPrice > 0)) return toast.error('Informe um custo maior que zero.');
      applyBulk(p => ({ ...p, costPrice }), `Custo ajustado para R$ ${formatBRL(costPrice)}`);
    } else {
      const price = Number(bulk.value.replace(',', '.'));
      if (!(price > 0)) return toast.error('Informe um preço maior que zero.');
      applyBulk(p => ({ ...p, price }), `Preço ajustado para R$ ${formatBRL(price)}`);
    }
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
    onDuplicate: handleDuplicate,
    onOrganize: setOrganizeProduct,
    onSell: (product) => navigate('/admin/pos', { state: { addProduct: product } }),
    selectedIds,
    onToggleSelect: toggleSelect,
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

      {Object.keys(typesWithCounts).length > 1 && <div>
        <p className="text-[10px] uppercase tracking-wider font-black text-slate-400 mb-1.5 ml-1">Por tipo de produto</p>
        <CategoryFilterPills
          totalCount={localProducts.length}
          categories={Object.keys(typesWithCounts).sort()}
          counts={typesWithCounts}
          selected={selectedTypeFilter}
          onSelect={setSelectedTypeFilter}
        />
      </div>}

      <p className="text-[10px] uppercase tracking-wider font-black text-slate-400 -mb-2 ml-1">Por categoria / tema</p>
      <CategoryFilterPills
        totalCount={localProducts.length}
        categories={Object.keys(categoriesWithCounts).sort()}
        counts={categoriesWithCounts}
        selected={selectedCategoryFilter}
        onSelect={setSelectedCategoryFilter}
      />

      <SearchAndViewBar search={search} onSearchChange={setSearch} viewMode={viewMode} onViewModeChange={setViewMode} />

      {dupCount > 0 && (
        <button
          type="button"
          onClick={() => setOnlyDup(v => !v)}
          className={`text-xs font-bold px-3 py-1.5 rounded-full border transition-colors mr-2 ${onlyDup ? 'bg-amber-500 text-white border-amber-600' : 'bg-white text-amber-700 border-amber-200 hover:bg-amber-50'}`}
        >
          {onlyDup ? `Mostrando só nomes repetidos (${dupCount}) — clique para ver todos` : `⚠ ${dupCount} produtos com nome repetido — ver quais`}
        </button>
      )}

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

      {selectedIds.size > 0 && (
        <div className="sticky top-2 z-20 bg-slate-900 text-white rounded-2xl px-4 py-3 flex flex-wrap items-center gap-2 shadow-xl">
          <span className="text-sm font-bold mr-auto">{selectedIds.size} selecionado(s)</span>
          <button type="button" className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => setSelectedIds(new Set(filteredProducts.map(p => p.id)))}>Selecionar os {filteredProducts.length} da lista</button>
          <button type="button" className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => setBulk({ kind: 'category', value: '' })}>Mudar categoria</button>
          <button type="button" className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => setBulk({ kind: 'price', value: '' })}>Definir preço</button>
          <button type="button" className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => setBulk({ kind: 'cost', value: '' })}>Definir custo</button>
          <button type="button" disabled={bulkBusy} className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => applyBulk(p => ({ ...p, hidden: true }), 'Produtos ocultados da loja')}>Ocultar</button>
          <button type="button" disabled={bulkBusy} className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold" onClick={() => applyBulk(p => ({ ...p, hidden: false }), 'Produtos visíveis na loja')}>Mostrar</button>
          <button type="button" className="px-3 py-1.5 rounded-xl bg-amber-400 text-slate-900 text-xs font-black" onClick={() => setSelectedIds(new Set())}>Limpar</button>
        </div>
      )}

      <ProductMobileList products={filteredProducts} onEdit={listActions.onEdit} onShowProfit={listActions.onShowProfit} onToggleHidden={listActions.onToggleHidden} />

      <div className="hidden lg:block">
        {viewMode === 'grid'
          ? <ProductGrid products={filteredProducts} {...listActions} />
          : <ProductTable products={filteredProducts} {...listActions} />}
      </div>

      {bulk && (
        <Modal title={bulk.kind === 'category' ? `Mudar categoria de ${selectedIds.size} produto(s)` : `Definir ${bulk.kind === 'cost' ? 'custo' : 'preço'} de ${selectedIds.size} produto(s)`} onClose={() => setBulk(null)}
          footer={<><button className={btnGhost} onClick={() => setBulk(null)}>Cancelar</button><button className={btnPrimary} disabled={bulkBusy} onClick={submitBulk}>Aplicar</button></>}>
          {bulk.kind === 'category' ? (
            <Field label="Nova categoria / tema">
              <select className={inputCls} value={bulk.value} onChange={e => setBulk({ ...bulk, value: e.target.value })}>
                <option value="">Selecione...</option>
                {Object.keys(categoriesWithCounts).sort().map(c => <option key={c} value={c}>{c}</option>)}
              </select>
            </Field>
          ) : (
            <Field label={bulk.kind === 'cost' ? 'Novo preço de custo (R$)' : 'Novo preço de venda (R$)'} hint={bulk.kind === 'cost' ? 'O mesmo custo será aplicado a todos os selecionados. O preço de venda não muda.' : 'O mesmo preço será aplicado a todos os selecionados.'}>
              <input type="number" min={0} step="0.01" className={inputCls} value={bulk.value} onChange={e => setBulk({ ...bulk, value: e.target.value })} autoFocus />
            </Field>
          )}
        </Modal>
      )}

      {isModalOpen && (
        <ProductFormModal
          key={duplicateFrom ? 'dup-' + duplicateFrom.id : editingProduct ? editingProduct.id : 'new'}
          editingProduct={editingProduct}
          duplicateFrom={duplicateFrom}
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

      {organizeProduct && <QuickOrganizeModal product={organizeProduct} onClose={() => setOrganizeProduct(null)} onSaved={(u) => setLocalProducts(prev => prev.map(p => p.id === u.id ? u : p))} />}
    </div>
  );
}
