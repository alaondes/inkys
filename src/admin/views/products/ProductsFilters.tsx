import { Search, X, LayoutGrid, List } from 'lucide-react';

export type ViewMode = 'grid' | 'list';

interface CategoryFilterPillsProps {
  totalCount: number;
  categories: string[];
  counts: Record<string, number>;
  selected: string;
  onSelect: (category: string) => void;
}

/** Horizontal category pills ("Todos" + one per category, with counts). */
export function CategoryFilterPills({ totalCount, categories, counts, selected, onSelect }: CategoryFilterPillsProps) {
  return (
    <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none [scrollbar-width:none] -mx-4 px-4 lg:mx-0 lg:px-0">
      <button
        type="button"
        onClick={() => onSelect('Todos')}
        className={`px-4 py-2 rounded-2xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 border ${
          selected === 'Todos'
            ? 'bg-slate-900 text-white border-slate-900 shadow-xs'
            : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-100'
        }`}
      >
        Todos ({totalCount})
      </button>
      {categories.map(cat => (
        <button
          key={cat}
          type="button"
          onClick={() => onSelect(cat)}
          className={`px-4 py-2 rounded-2xl text-xs font-extrabold transition-all whitespace-nowrap shrink-0 border ${
            selected === cat
              ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
              : 'bg-white text-slate-600 border-slate-200/80 hover:bg-slate-100'
          }`}
        >
          {cat} ({counts[cat]})
        </button>
      ))}
    </div>
  );
}

interface SearchAndViewBarProps {
  search: string;
  onSearchChange: (value: string) => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
}

/** Search box plus the desktop-only grid/list toggle. */
export function SearchAndViewBar({ search, onSearchChange, viewMode, onViewModeChange }: SearchAndViewBarProps) {
  const toggleClass = (mode: ViewMode) =>
    `px-3 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${viewMode === mode ? 'bg-blue-50 text-blue-600 shadow-xs' : 'text-slate-500 hover:text-slate-700 hover:bg-slate-50'}`;

  return (
    <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
      <div className="bg-white border border-slate-200/80 px-4 py-2.5 rounded-2xl flex items-center gap-3 w-full sm:max-w-md shadow-2xs focus-within:border-blue-500 focus-within:ring-2 focus-within:ring-blue-500/10 transition-all">
        <Search className="text-slate-400" size={18} />
        <input
          type="text"
          placeholder="Buscar nome, SKU ou categoria"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          className="bg-transparent border-none outline-none text-slate-900 text-sm lg:text-xs font-semibold lg:font-normal w-full placeholder-slate-400"
        />
        {search && (
          <button type="button" onClick={() => onSearchChange('')} className="text-slate-400 hover:text-slate-600">
            <X size={14} />
          </button>
        )}
      </div>

      <div className="hidden lg:flex items-center gap-1 bg-white p-1.5 rounded-2xl border border-slate-200/80 shadow-2xs">
        <button type="button" onClick={() => onViewModeChange('grid')} className={toggleClass('grid')} title="Visualização em Grid">
          <LayoutGrid size={16} /> <span className="hidden sm:inline">Grid</span>
        </button>
        <button type="button" onClick={() => onViewModeChange('list')} className={toggleClass('list')} title="Visualização em Lista">
          <List size={16} /> <span className="hidden sm:inline">Lista</span>
        </button>
      </div>
    </div>
  );
}

interface UnsavedOrderAlertProps {
  isSaving: boolean;
  onDiscard: () => void;
  onSave: () => void;
}

/** Shown when the product order (or SKUs from the SKU manager) changed locally. */
export function UnsavedOrderAlert({ isSaving, onDiscard, onSave }: UnsavedOrderAlertProps) {
  return (
    <div className="bg-amber-50 border border-amber-200 text-amber-900 px-5 py-3.5 rounded-2xl flex flex-col sm:flex-row items-center justify-between gap-3 shadow-xs animate-in fade-in duration-200">
      <div className="flex items-center gap-2.5 text-xs font-bold">
        <span className="flex h-2 w-2 relative shrink-0">
          <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
          <span className="relative inline-flex rounded-full h-2 w-2 bg-amber-500"></span>
        </span>
        <span>A ordenação dos produtos foi alterada. Clique em salvar para atualizar no site.</span>
      </div>
      <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
        <button
          type="button"
          onClick={onDiscard}
          disabled={isSaving}
          className="flex-1 sm:flex-none text-xs font-bold text-slate-600 hover:text-slate-900 px-4 py-2 rounded-xl bg-white border border-slate-200 transition-all cursor-pointer"
        >
          Descartar
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={isSaving}
          className="flex-1 sm:flex-none text-xs font-black text-white bg-emerald-600 hover:bg-emerald-700 px-5 py-2 rounded-xl shadow-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer"
        >
          {isSaving ? 'Salvando...' : 'Salvar Ordem'}
        </button>
      </div>
    </div>
  );
}
