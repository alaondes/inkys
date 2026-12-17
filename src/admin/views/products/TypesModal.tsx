import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Edit2, Trash2, Check, Shapes } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { confirmDialog } from '../../../lib/confirmDialog';
import { useProducts } from '../../../context/ProductContext';
import { useSettings } from '../../../context/SettingsContext';
import { PRODUCT_TYPE_OPTIONS, getProductType, productTypeOptions } from '../../../utils/productType';

/** Criar, renomear e excluir os tipos de produto da loja (inclusive os que já vinham de fábrica). */
export function TypesModal({ onClose }: { onClose: () => void }) {
  const { products, updateProduct } = useProducts();
  const { settings, updateSettings } = useSettings();
  const [novo, setNovo] = useState('');
  const [editando, setEditando] = useState<string | null>(null);
  const [rascunho, setRascunho] = useState('');

  const personalizados = settings.customProductTypes || [];
  const removidos = settings.removedProductTypes || [];
  const todos = productTypeOptions(personalizados, removidos);
  const existe = (nome: string, ignorar?: string) => todos.some(t => t !== ignorar && t.toLowerCase() === nome.toLowerCase());
  const usados = (tipo: string) => products.filter(p => getProductType(p as any) === tipo);
  const deFabrica = (t: string) => PRODUCT_TYPE_OPTIONS.includes(t);

  const criar = () => {
    const nome = novo.trim();
    if (!nome) return;
    if (existe(nome)) { toast.error('Este tipo já existe.'); return; }
    // Se o nome é de um tipo de fábrica removido antes, ele volta a valer.
    if (removidos.includes(nome)) updateSettings({ removedProductTypes: removidos.filter(t => t !== nome) });
    else updateSettings({ customProductTypes: [...personalizados, nome] });
    setNovo('');
  };

  const renomear = async (antigo: string) => {
    const nome = rascunho.trim();
    if (!nome || nome === antigo) { setEditando(null); return; }
    if (existe(nome, antigo)) { toast.error('Este tipo já existe.'); return; }
    const afetados = usados(antigo); // calculado antes de mudar as listas
    const outras = personalizados.filter(t => t !== antigo);
    updateSettings(deFabrica(antigo)
      ? { removedProductTypes: [...removidos, antigo], customProductTypes: [...outras, nome] }
      : { customProductTypes: personalizados.map(t => (t === antigo ? nome : t)) });
    for (const p of afetados) await updateProduct({ ...p, productType: nome } as any);
    setEditando(null);
    toast.success('Tipo atualizado.');
  };

  const excluir = async (tipo: string) => {
    const afetados = usados(tipo);
    const aviso = afetados.length
      ? `Excluir o tipo "${tipo}"? ${afetados.length} produto(s) ficam sem tipo definido (voltam para "Outros").`
      : `Excluir o tipo "${tipo}"?`;
    if (!(await confirmDialog(aviso))) return;
    updateSettings(deFabrica(tipo)
      ? { removedProductTypes: [...removidos, tipo] }
      : { customProductTypes: personalizados.filter(t => t !== tipo) });
    // Fica registrado que o produto não tem tipo (assim ele não herda o tipo apagado).
    for (const p of afetados) await updateProduct({ ...p, productType: 'Outros' } as any);
    toast.success('Tipo excluído.');
  };

  return createPortal(
    <div className="fixed inset-0 bg-black/40 backdrop-blur-sm z-[70] flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-md rounded-2xl p-6 border border-gray-200 shadow-xl max-h-[90vh] flex flex-col">
        <div className="flex justify-between items-center mb-4 pb-4 border-b border-gray-100 shrink-0">
          <h3 className="text-xl font-bold uppercase tracking-wider flex items-center gap-3"><Shapes size={24} className="text-[var(--color-primary)]" /> Tipos de produto</h3>
          <button type="button" onClick={onClose} className="text-gray-400 hover:text-gray-900"><X size={24} /></button>
        </div>

        <div className="flex gap-2 mb-4 shrink-0">
          <input
            value={novo}
            onChange={e => setNovo(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); criar(); } }}
            placeholder="Novo tipo (ex.: Brincos, Vestidos)..."
            className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none"
          />
          <button type="button" onClick={criar} className="bg-blue-600 hover:bg-blue-500 text-white px-4 rounded-lg text-sm font-bold">Criar</button>
        </div>

        <div className="flex-1 overflow-y-auto space-y-2 pr-1">
          {todos.length === 0 && <p className="text-sm text-gray-500 text-center py-4">Nenhum tipo cadastrado. Crie o primeiro acima.</p>}
          {todos.map(t => (
            <div key={t} className="flex items-center gap-2 bg-gray-50 p-3 rounded-lg border border-gray-100">
              {editando === t ? (
                <input autoFocus value={rascunho} onChange={e => setRascunho(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); renomear(t); } if (e.key === 'Escape') setEditando(null); }} className="flex-1 min-w-0 bg-white border border-blue-300 rounded p-1 text-sm outline-none" />
              ) : (
                <span className="flex-1 min-w-0 truncate text-sm font-medium text-gray-900">{t} <span className="text-[11px] text-gray-400 font-normal">· {usados(t).length} produto(s)</span></span>
              )}
              {editando === t ? (
                <>
                  <button type="button" onClick={() => renomear(t)} className="text-emerald-600 hover:bg-emerald-50 p-1.5 rounded-md" title="Salvar nome"><Check size={16} /></button>
                  <button type="button" onClick={() => setEditando(null)} className="text-gray-500 hover:bg-gray-100 p-1.5 rounded-md" title="Cancelar"><X size={16} /></button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => { setEditando(t); setRascunho(t); }} className="text-blue-500 hover:bg-blue-50 p-1.5 rounded-md" title="Renomear"><Edit2 size={16} /></button>
                  <button type="button" onClick={() => excluir(t)} className="text-red-500 hover:bg-red-50 p-1.5 rounded-md" title="Excluir"><Trash2 size={16} /></button>
                </>
              )}
            </div>
          ))}
        </div>
        <button type="button" onClick={onClose} className="mt-4 w-full bg-blue-600 hover:bg-blue-500 text-white p-3 rounded-xl font-bold uppercase tracking-wider text-sm shrink-0">Concluir</button>
      </div>
    </div>,
    document.body
  );
}
