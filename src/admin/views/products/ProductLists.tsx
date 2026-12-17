import { Edit2, Trash2, PieChart, RefreshCw, Eye, EyeOff, Copy, Tags, ShoppingCart } from 'lucide-react';
import { formatPrice, Product } from '../../../data/products';
import { useSettings } from '../../../context/SettingsContext';
import { calculateActualProductProfitability } from '../../../lib/pricingUtils';
import { smallImageUrl } from '../../../lib/urlUtils';
import { fallbackOnError, productThumb } from './utils';
import { getProductType } from '../../../utils/productType';

export interface ProductListActions {
  onEdit: (product: Product) => void;
  onShowProfit: (product: Product) => void;
  onRecalculatePrice: (product: Product) => void;
  onToggleHidden: (product: Product) => void;
  onDuplicate: (product: Product) => void;
  onOrganize: (product: Product) => void;
  onSell: (product: Product) => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
  confirmDeleteId: string | null;
  onAskDelete: (id: string) => void;
  onConfirmDelete: (id: string) => void;
}

interface ProductListProps extends ProductListActions {
  products: Product[];
}

function useProfitability() {
  const { settings } = useSettings();
  return (product: Product) =>
    calculateActualProductProfitability(product.price, product.costPrice || 0, settings?.pricingRules, product.packagingCost);
}

const profitBadgeColor = (netProfit: number) =>
  netProfit >= 0 ? 'bg-emerald-50 text-emerald-700' : 'bg-rose-50 text-rose-700';

/** Phone: compact list, tap a product to edit it. */
export function ProductMobileList({ products, onEdit, onShowProfit, onToggleHidden }: Pick<ProductListProps, 'products' | 'onEdit' | 'onShowProfit' | 'onToggleHidden'>) {
  const profitOf = useProfitability();
  return (
    <div className="lg:hidden space-y-2">
      {products.map((product) => {
        const prof = profitOf(product);
        return (
          <div key={product.id} className={`bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-3 flex items-center gap-3 ${product.hidden ? 'opacity-60' : ''}`}>
            <button type="button" onClick={() => onEdit(product)} className="flex-1 min-w-0 flex items-center gap-3 text-left active:opacity-70">
              <span className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/60 shrink-0">
                <img
                  src={smallImageUrl(productThumb(product))}
                  alt={product.name}
                  loading="lazy"
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer" onError={fallbackOnError}
                />
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-900 line-clamp-2 leading-snug">{product.name}{product.hidden && <span className="ml-1.5 align-middle text-[9px] font-black uppercase bg-slate-800 text-white px-1.5 py-0.5 rounded-full">Oculto</span>}</span>
                <span className="block text-[11px] text-slate-500 font-medium truncate mt-0.5">{product.category || 'Sem categoria'}{product.sku ? ` · ${product.sku}` : ''}</span>
                <span className="flex items-center gap-1.5 mt-1.5">
                  <span className="text-sm font-black text-slate-900">{formatPrice(product.price)}</span>
                  <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${profitBadgeColor(prof.netProfit)}`}>
                    +R$ {prof.netProfit.toFixed(0)}
                  </span>
                  {product.stock !== undefined && (
                    <span className={`text-[10px] font-black px-1.5 py-0.5 rounded-full ${product.stock > 0 ? 'bg-slate-100 text-slate-600' : 'bg-rose-100 text-rose-700'}`}>
                      {product.stock > 0 ? `${product.stock} un.` : 'Esgotado'}
                    </span>
                  )}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => onToggleHidden(product)}
              className={`w-10 h-10 shrink-0 flex items-center justify-center rounded-2xl ${product.hidden ? 'bg-slate-800 text-white' : 'bg-slate-100 text-slate-600'}`}
              aria-label={product.hidden ? 'Mostrar na loja' : 'Ocultar da loja'}
            >
              {product.hidden ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
            <button
              type="button"
              onClick={() => onShowProfit(product)}
              className="w-10 h-10 shrink-0 flex items-center justify-center bg-blue-50 text-blue-600 rounded-2xl"
              aria-label="Ver lucro (DRE)"
            >
              <PieChart size={16} />
            </button>
          </div>
        );
      })}
      {products.length === 0 && (
        <p className="bg-white rounded-3xl border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] p-8 text-center text-slate-400 text-sm">Nenhum produto encontrado.</p>
      )}
    </div>
  );
}

/** Desktop: clean cards grid. */
export function ProductGrid({ products, onEdit, onShowProfit, onRecalculatePrice, onToggleHidden, onDuplicate, onOrganize, onSell, selectedIds, onToggleSelect, confirmDeleteId, onAskDelete, onConfirmDelete }: ProductListProps) {
  const profitOf = useProfitability();
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      {products.map((product) => {
        const prof = profitOf(product);
        return (
          <div key={product.id} className={`bg-white border border-slate-200/80 rounded-3xl p-4 shadow-2xs hover:shadow-md transition-all flex flex-col justify-between relative group ${product.hidden ? 'opacity-60' : ''}`}>
            <div>
              <div className="relative aspect-square rounded-2xl overflow-hidden bg-slate-100 border border-slate-200/60 mb-3">
                <img
                  src={smallImageUrl(productThumb(product))}
                  alt={product.name}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  referrerPolicy="no-referrer" onError={fallbackOnError}
                />
                <span className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-sm text-white px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase">
                  {product.category}
                </span>
                <label className="absolute bottom-2 right-2 w-7 h-7 rounded-lg bg-white/90 border border-slate-300 flex items-center justify-center cursor-pointer shadow-xs" title="Selecionar para editar em lote">
                  <input type="checkbox" className="w-4 h-4 accent-blue-600" checked={selectedIds.has(product.id)} onChange={() => onToggleSelect(product.id)} />
                </label>
                {product.hidden && (
                  <span className="absolute bottom-2 left-2 bg-slate-800 text-white px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase flex items-center gap-1"><EyeOff size={11} /> Oculto na loja</span>
                )}
                {product.stock !== undefined && (
                  <span className={`absolute top-2 right-2 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    product.stock > 0 ? 'bg-emerald-500 text-white shadow-xs' : 'bg-rose-500 text-white shadow-xs'
                  }`}>
                    {product.stock > 0 ? `${product.stock} un.` : 'Esgotado'}
                  </span>
                )}
              </div>

              <div className="space-y-1">
                <button type="button" onClick={() => onOrganize(product)} title="Editar código, categoria e tipo" className="text-[10px] text-slate-400 font-mono bg-slate-100 hover:bg-slate-200 px-1.5 py-0.2 rounded">{product.sku || 'Sem código'}</button>
                <span className="ml-1.5 text-[10px] text-slate-500 font-bold">{getProductType(product)}</span>
                <h4 className="font-extrabold text-slate-900 text-sm line-clamp-2 leading-snug">{product.name}</h4>
                <div className="flex items-center justify-between pt-2">
                  <span className="text-base font-black text-slate-900">{formatPrice(product.price)}</span>
                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${profitBadgeColor(prof.netProfit)}`}>
                    +R$ {prof.netProfit.toFixed(0)} ({prof.marginPct.toFixed(0)}%)
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-4 mt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onEdit(product)}
                className="flex-1 py-2 bg-slate-100 hover:bg-slate-200/80 text-slate-700 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5"
              >
                <Edit2 size={13} /> Editar
              </button>
              <button
                type="button"
                onClick={() => onToggleHidden(product)}
                className={`p-2 rounded-xl transition-all ${product.hidden ? 'bg-slate-800 text-white hover:bg-slate-700' : 'bg-slate-100 text-slate-600 hover:bg-slate-200'}`}
                title={product.hidden ? 'Mostrar na loja' : 'Ocultar da loja'}
              >
                {product.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
              <button
                type="button"
                onClick={() => onDuplicate(product)}
                className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl transition-all"
                title="Duplicar produto"
              >
                <Copy size={15} />
              </button>
              <button
                type="button"
                onClick={() => onSell(product)}
                className="p-2 bg-slate-900 text-white hover:bg-slate-700 rounded-xl transition-all"
                title="Vender: abre o PDV com este produto"
              >
                <ShoppingCart size={15} />
              </button>
              <button
                type="button"
                onClick={() => onOrganize(product)}
                className="p-2 bg-slate-100 text-slate-600 hover:bg-slate-200 rounded-xl transition-all"
                title="Código, categoria e tipo"
              >
                <Tags size={15} />
              </button>
              <button
                type="button"
                onClick={() => onShowProfit(product)}
                className="p-2 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-xl transition-all"
                title="Ver DRE"
              >
                <PieChart size={15} />
              </button>
              <button
                type="button"
                onClick={() => onRecalculatePrice(product)}
                className="p-2 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-xl transition-all"
                title="Recalcular Preço Sugerido"
              >
                <RefreshCw size={15} />
              </button>
              {confirmDeleteId === product.id ? (
                <button type="button" onClick={() => onConfirmDelete(product.id)} className="px-3 py-2 bg-rose-600 text-white rounded-xl text-xs font-black uppercase">Sim</button>
              ) : (
                <button type="button" onClick={() => onAskDelete(product.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all" title="Excluir">
                  <Trash2 size={15} />
                </button>
              )}
            </div>
          </div>
        );
      })}

      {products.length === 0 && (
        <div className="col-span-full py-12 text-center text-slate-400 text-sm bg-white border border-slate-200/80 rounded-3xl">
          Nenhum produto encontrado.
        </div>
      )}
    </div>
  );
}

/** Desktop: table view. */
export function ProductTable({ products, onEdit, onShowProfit, onRecalculatePrice, onToggleHidden, onDuplicate, onOrganize, onSell, selectedIds, onToggleSelect, confirmDeleteId, onAskDelete, onConfirmDelete }: ProductListProps) {
  const profitOf = useProfitability();
  return (
    <div className="bg-white rounded-3xl border border-slate-200/80 shadow-2xs overflow-hidden overflow-x-auto">
      <table className="w-full text-left border-collapse min-w-[800px]">
        <thead>
          <tr className="border-b border-slate-200 bg-slate-50 text-[10px] font-black uppercase text-slate-500 tracking-wider">
            <th className="p-4">Produto</th>
            <th className="p-4">SKU</th>
            <th className="p-4">Categoria</th>
            <th className="p-4">Preço</th>
            <th className="p-4">Lucro</th>
            <th className="p-4">Estoque</th>
            <th className="p-4 text-right">Ações</th>
          </tr>
        </thead>
        <tbody className="text-sm">
          {products.map((product) => {
            const prof = profitOf(product);
            return (
              <tr key={product.id} className={`border-b border-slate-100 hover:bg-slate-50/50 transition-colors ${product.hidden ? 'opacity-60' : ''}`}>
                <td className="p-4">
                  <div className="flex items-center gap-3">
                    <input type="checkbox" className="w-4 h-4 accent-blue-600 shrink-0" checked={selectedIds.has(product.id)} onChange={() => onToggleSelect(product.id)} title="Selecionar para editar em lote" />
                    <div className="w-10 h-10 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
                      <img
                        src={smallImageUrl(productThumb(product))}
                        alt={product.name}
                        className="w-full h-full object-cover"
                        referrerPolicy="no-referrer"
                      />
                    </div>
                    <span className="font-extrabold text-slate-900 line-clamp-1">{product.name}</span>
                    {product.hidden && <span className="text-[9px] font-black uppercase bg-slate-800 text-white px-1.5 py-0.5 rounded-full shrink-0">Oculto</span>}
                  </div>
                </td>
                <td className="p-4">
                  {product.sku ? <span className="text-[10px] text-slate-500 font-mono bg-slate-100 px-2 py-1 rounded border border-slate-200">{product.sku}</span> : <span className="text-[10px] text-slate-400">S/ SKU</span>}
                </td>
                <td className="p-4">
                  <span className="text-[10px] font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded-full">{product.category || 'Sem categoria'}</span>
                </td>
                <td className="p-4 font-black text-slate-900">
                  {formatPrice(product.price)}
                </td>
                <td className="p-4">
                  <span className={`text-[10px] font-black px-2 py-1 rounded-full ${profitBadgeColor(prof.netProfit)}`}>
                    +R$ {prof.netProfit.toFixed(0)}
                  </span>
                </td>
                <td className="p-4">
                  {product.stock !== undefined ? (
                    <span className={`text-[10px] font-black uppercase px-2 py-1 rounded-full ${product.stock > 0 ? 'bg-emerald-100 text-emerald-700' : 'bg-rose-100 text-rose-700'}`}>
                      {product.stock > 0 ? `${product.stock} un.` : 'Esgotado'}
                    </span>
                  ) : <span className="text-slate-400">-</span>}
                </td>
                <td className="p-4 text-right">
                  <div className="flex justify-end gap-1">
                    <button onClick={() => onToggleHidden(product)} className={`p-2 rounded-xl transition-colors ${product.hidden ? 'text-white bg-slate-800 hover:bg-slate-700' : 'text-slate-500 hover:bg-slate-100'}`} title={product.hidden ? 'Mostrar na loja' : 'Ocultar da loja'}>
                      {product.hidden ? <EyeOff size={15} /> : <Eye size={15} />}
                    </button>
                    <button onClick={() => onDuplicate(product)} className="p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors" title="Duplicar produto">
                      <Copy size={15} />
                    </button>
                    <button onClick={() => onSell(product)} className="p-2 text-slate-900 hover:bg-slate-100 rounded-xl transition-colors" title="Vender: abre o PDV com este produto">
                      <ShoppingCart size={15} />
                    </button>
                    <button onClick={() => onOrganize(product)} className="p-2 text-slate-500 hover:bg-slate-100 rounded-xl transition-colors" title="Código, categoria e tipo">
                      <Tags size={15} />
                    </button>
                    <button onClick={() => onShowProfit(product)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-xl transition-colors" title="Ver DRE">
                      <PieChart size={15} />
                    </button>
                    <button onClick={() => onRecalculatePrice(product)} className="p-2 text-emerald-600 hover:bg-emerald-50 rounded-xl transition-colors" title="Recalcular Preço Sugerido">
                      <RefreshCw size={15} />
                    </button>
                    <button onClick={() => onEdit(product)} className="p-2 text-slate-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-colors" title="Editar">
                      <Edit2 size={15} />
                    </button>
                    {confirmDeleteId === product.id ? (
                      <button type="button" onClick={() => onConfirmDelete(product.id)} className="px-2 py-1 bg-rose-600 text-white rounded-md text-[10px] font-black uppercase">Sim</button>
                    ) : (
                      <button type="button" onClick={() => onAskDelete(product.id)} className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl transition-all" title="Excluir">
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {products.length === 0 && (
        <div className="p-8 text-center text-slate-400 text-sm font-medium">Nenhum produto encontrado.</div>
      )}
    </div>
  );
}
