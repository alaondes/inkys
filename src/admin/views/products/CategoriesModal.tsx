import React from 'react';
import { Plus, Edit2, Trash2, X, ChevronUp, ChevronDown, Tags, CheckCircle, Check } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { confirmDialog } from '../../../lib/confirmDialog';
import { useProducts } from '../../../context/ProductContext';
import { useSettings } from '../../../context/SettingsContext';

type CategoryGroups = Record<string, string[]>;

/** Copy of the groups with `cat` removed everywhere; groups left empty are dropped. */
const withoutCategory = (groups: CategoryGroups, cat: string): CategoryGroups => {
  const newGroups = { ...groups };
  Object.keys(newGroups).forEach(g => {
    newGroups[g] = newGroups[g].filter(c => c !== cat);
    if (newGroups[g].length === 0) {
      delete newGroups[g];
    }
  });
  return newGroups;
};

/** Create, rename, reorder, delete and group product categories. */
export function CategoriesModal({ onClose }: { onClose: () => void }) {
  const { products, updateProduct } = useProducts();
  const { settings, updateSettings } = useSettings();
  const groupInputRef = React.useRef<HTMLInputElement>(null);
  const categoryInputRef = React.useRef<HTMLInputElement>(null);

  const [editingIdx, setEditingIdx] = React.useState<number | null>(null);
  const [draftName, setDraftName] = React.useState('');

  const categories = settings.categories || [];
  const categoryGroups: CategoryGroups = settings.categoryGroups || {};

  const addGroup = (input: HTMLInputElement | null) => {
    const val = input?.value.trim();
    if (input && val) {
      const newGroups = { ...categoryGroups };
      if (!newGroups[val]) newGroups[val] = [];
      updateSettings({ categoryGroups: newGroups });
      toast.success(`Grupo "${val}" criado!`);
      input.value = '';
    }
  };

  const addCategory = (input: HTMLInputElement | null) => {
    const val = input?.value.trim();
    if (input && val && !settings.categories?.includes(val)) {
      updateSettings({ categories: [...categories, val] });
      input.value = '';
    }
  };

  const moveCategory = (idx: number, delta: -1 | 1) => {
    const target = idx + delta;
    if (target < 0 || target >= categories.length) return;
    const cats = [...categories];
    [cats[idx], cats[target]] = [cats[target], cats[idx]];
    updateSettings({ categories: cats });
  };

  const startRename = (idx: number, cat: string) => {
    setEditingIdx(idx);
    setDraftName(cat);
  };

  const cancelRename = () => setEditingIdx(null);

  const renameCategory = (idx: number, cat: string) => {
    const newCat = draftName.trim();
    if (!newCat || newCat === cat) {
      cancelRename();
      return;
    }
    if (settings.categories?.includes(newCat)) {
      toast.error('Esta categoria já existe!');
      return;
    }
    const cats = [...categories];
    cats[idx] = newCat;
    cancelRename();

    // Update group reference if it exists
    const newGroups = { ...categoryGroups };
    let groupChanged = false;
    Object.keys(newGroups).forEach(g => {
      if (newGroups[g].includes(cat)) {
        newGroups[g] = newGroups[g].map(c => c === cat ? newCat : c);
        groupChanged = true;
      }
    });

    updateSettings({
      categories: cats,
      ...(groupChanged ? { categoryGroups: newGroups } : {})
    });

    products.forEach(p => {
      if (p.category === cat) {
        updateProduct({ ...p, category: newCat });
      }
    });
    toast.success('Categoria atualizada com sucesso!');
  };

  const deleteCategory = async (cat: string) => {
    if (await confirmDialog(`Tem certeza de que deseja excluir a categoria "${cat}"?`)) {
      updateSettings({
        categories: settings.categories?.filter(c => c !== cat),
        categoryGroups: withoutCategory(categoryGroups, cat)
      });
    }
  };

  const assignGroup = (cat: string, group: string) => {
    const newGroups = withoutCategory(categoryGroups, cat);
    if (group) {
      if (!newGroups[group]) newGroups[group] = [];
      newGroups[group].push(cat);
    }
    updateSettings({ categoryGroups: newGroups });
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl p-6 relative border border-gray-200 shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center mb-6 pb-4 border-b border-gray-100 shrink-0">
          <h3 className="text-xl font-bold uppercase tracking-wider flex items-center gap-3">
            <Tags size={24} className="text-[var(--color-primary)]" /> Categorias
          </h3>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-900"><X size={24} /></button>
        </div>

        <div className="flex-1 overflow-y-auto pr-2 space-y-4">
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                ref={groupInputRef}
                type="text"
                placeholder="Novo grupo..."
                className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none"
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addGroup(e.currentTarget);
                  }
                }}
              />
              <button
                onClick={() => addGroup(groupInputRef.current)}
                className="bg-blue-600 hover:bg-blue-500 text-white p-2 rounded-lg hover:brightness-110"
                title="Adicionar Novo Grupo"
              >
                <Plus size={20} />
              </button>
            </div>

            <div className="flex gap-2">
              <input
                ref={categoryInputRef}
                type="text"
                placeholder="Nova categoria..."
                className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none"
                onKeyDown={e => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addCategory(e.currentTarget);
                  }
                }}
              />
              <button
                onClick={() => addCategory(categoryInputRef.current)}
                className="bg-blue-600 text-white p-2 rounded-lg hover:bg-blue-500"
              >
                <Plus size={20} />
              </button>
            </div>
          </div>

          <div className="space-y-2 mt-4">
            {settings.categories?.map((cat, idx) => {
              const isFirst = idx === 0;
              const isLast = idx === categories.length - 1;
              return (
                <div key={idx} className="flex flex-col bg-gray-50 p-3 rounded-lg border border-gray-100 gap-2 hover:border-gray-200 transition-all">
                  <div className="flex justify-between items-center gap-2">
                    {editingIdx === idx ? (
                      <input
                        autoFocus
                        value={draftName}
                        onChange={e => setDraftName(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') { e.preventDefault(); renameCategory(idx, cat); }
                          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancelRename(); }
                        }}
                        className="flex-1 min-w-0 bg-white border border-blue-300 rounded p-1 text-sm outline-none focus:border-blue-500"
                      />
                    ) : (
                      <span className="text-sm font-medium text-gray-900 flex-1 truncate">{cat}</span>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isFirst}
                        onClick={() => moveCategory(idx, -1)}
                        className={`p-1.5 rounded-md hover:bg-gray-200 text-gray-600 transition-all ${isFirst ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer hover:text-gray-900'}`}
                        title="Mover para cima"
                      >
                        <ChevronUp size={16} />
                      </button>

                      <button
                        type="button"
                        disabled={isLast}
                        onClick={() => moveCategory(idx, 1)}
                        className={`p-1.5 rounded-md hover:bg-gray-200 text-gray-600 transition-all ${isLast ? 'opacity-20 cursor-not-allowed' : 'cursor-pointer hover:text-gray-900'}`}
                        title="Mover para baixo"
                      >
                        <ChevronDown size={16} />
                      </button>
                      <div className="w-px h-4 bg-gray-200 mx-1"></div>
                      {editingIdx === idx ? (
                        <>
                          <button
                            type="button"
                            onClick={() => renameCategory(idx, cat)}
                            className="text-emerald-600 hover:text-emerald-800 hover:bg-emerald-50 p-1.5 rounded-md transition-all cursor-pointer"
                            title="Salvar nome"
                          >
                            <Check size={16} />
                          </button>
                          <button
                            type="button"
                            onClick={cancelRename}
                            className="text-gray-500 hover:text-gray-800 hover:bg-gray-100 p-1.5 rounded-md transition-all cursor-pointer"
                            title="Cancelar"
                          >
                            <X size={16} />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startRename(idx, cat)}
                          className="text-blue-500 hover:text-blue-700 hover:bg-blue-50 p-1.5 rounded-md transition-all cursor-pointer"
                          title="Editar categoria"
                        >
                          <Edit2 size={16} />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => deleteCategory(cat)}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-md transition-all cursor-pointer"
                        title="Excluir categoria"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>

                  {/* Group Assignment */}
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] uppercase font-bold text-gray-500 w-12 shrink-0">Grupo:</span>
                    <select
                      className="flex-1 bg-white border border-gray-200 rounded p-1 text-xs outline-none focus:border-gray-300"
                      value={Object.entries(categoryGroups).find(([_, cats]) => cats.includes(cat))?.[0] || ""}
                      onChange={(e) => assignGroup(cat, e.target.value)}
                    >
                      <option value="">Nenhum (Solto no Menu)</option>
                      {Object.keys(categoryGroups).map(g => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </div>
                </div>
              );
            })}
            {(!settings.categories || settings.categories.length === 0) && (
              <p className="text-sm text-gray-500 text-center py-4">Nenhuma categoria cadastrada.</p>
            )}
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-gray-100 shrink-0">
          <button
            onClick={onClose}
            className="w-full bg-blue-600 hover:bg-blue-500 text-white p-3 rounded-xl font-bold uppercase tracking-wider text-sm hover:brightness-110 transition-all flex items-center justify-center gap-2 shadow-sm"
          >
            <CheckCircle size={18} /> Concluir
          </button>
        </div>
      </div>
    </div>
  );
}
