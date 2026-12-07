import { Plus, Barcode, Tags, Image as ImageIcon, Wrench, Boxes } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

interface ProductsHeaderProps {
  productCount: number;
  bannerCount: number;
  showBanners: boolean;
  onToggleBanners: () => void;
  onOpenSkus: () => void;
  onOpenCategories: () => void;
  onNewProduct: () => void;
}

export function ProductsHeader({ productCount, bannerCount, showBanners, onToggleBanners, onOpenSkus, onOpenCategories, onNewProduct }: ProductsHeaderProps) {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-3 md:gap-4 lg:bg-white lg:border lg:border-slate-200/80 lg:p-6 lg:rounded-3xl lg:shadow-2xs">
      <div className="hidden lg:block">
        <div className="flex items-center gap-2.5 mb-1">
          <h2 className="text-xl font-black text-slate-900 tracking-tight">Catálogo de Produtos</h2>
          <span className="bg-blue-50 text-blue-700 text-xs font-black px-2.5 py-0.5 rounded-full border border-blue-100">
            {productCount} {productCount === 1 ? 'item' : 'itens'}
          </span>
        </div>
        <p className="text-slate-500 text-xs">
          Gerencie seu catálogo, precificação DRE, categorias e banners de destaque em um único lugar.
        </p>
      </div>

      <button
        type="button"
        onClick={onNewProduct}
        className="lg:hidden w-full justify-center px-4 py-3 rounded-2xl font-black text-xs uppercase tracking-wider bg-blue-600 text-white flex items-center gap-2 shadow-sm active:scale-[0.98]"
      >
        <Plus size={16} /> Novo Produto
      </button>

      <div className="flex items-center gap-2 lg:flex-wrap w-full md:w-auto overflow-x-auto [scrollbar-width:none] -mx-4 px-4 lg:mx-0 lg:px-0 [&>*]:shrink-0">
        <button
          type="button"
          onClick={onToggleBanners}
          className={`px-3.5 py-2.5 rounded-2xl font-bold text-xs flex items-center gap-2 transition-all border ${
            showBanners
              ? 'bg-amber-500 text-white border-amber-600 shadow-xs'
              : 'bg-slate-100/80 text-slate-700 border-slate-200/80 hover:bg-slate-200/80'
          }`}
        >
          <ImageIcon size={15} />
          Banners ({bannerCount})
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/calculators')}
          className="px-3.5 py-2.5 rounded-2xl font-bold text-xs bg-slate-100/80 text-slate-700 border border-slate-200/80 hover:bg-slate-200/80 flex items-center gap-2 transition-all"
        >
          <Wrench size={15} /> Mão de Obra
        </button>

        <button
          type="button"
          onClick={() => navigate('/admin/kits')}
          className="px-3.5 py-2.5 rounded-2xl font-bold text-xs bg-slate-100/80 text-slate-700 border border-slate-200/80 hover:bg-slate-200/80 flex items-center gap-2 transition-all"
        >
          <Boxes size={15} /> Novo Kit
        </button>

        <button
          type="button"
          onClick={onOpenSkus}
          className="px-3.5 py-2.5 rounded-2xl font-bold text-xs bg-slate-100/80 text-slate-700 border border-slate-200/80 hover:bg-slate-200/80 flex items-center gap-2 transition-all"
        >
          <Barcode size={15} /> SKUs
        </button>

        <button
          type="button"
          onClick={onOpenCategories}
          className="px-3.5 py-2.5 rounded-2xl font-bold text-xs bg-amber-400 text-slate-900 hover:bg-amber-300 flex items-center gap-2 transition-all shadow-xs"
        >
          <Tags size={15} /> Categorias
        </button>

        <button
          type="button"
          onClick={onNewProduct}
          className="hidden lg:flex px-4 py-2.5 rounded-2xl font-black text-xs uppercase tracking-wider bg-blue-600 text-white hover:bg-blue-500 items-center gap-2 transition-all shadow-sm active:scale-[0.98]"
        >
          <Plus size={16} /> Novo Produto
        </button>
      </div>
    </div>
  );
}
