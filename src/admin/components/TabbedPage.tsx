import React from 'react';
import { useSearchParams } from 'react-router-dom';

export interface TabDef {
  id: string;
  label: string;
  /** false esconde a aba (ex.: o usuário não tem permissão para ela). */
  show?: boolean;
  render: () => React.ReactNode;
}

/**
 * Junta telas que já existem em uma só entrada do menu, com abas no topo.
 * A aba escolhida fica no endereço (?aba=...), então dá para voltar, atualizar e compartilhar o link.
 */
export function TabbedPage({ tabs }: { tabs: TabDef[] }) {
  const [params, setParams] = useSearchParams();
  const visiveis = tabs.filter(t => t.show !== false);
  const ativa = visiveis.find(t => t.id === params.get('aba')) || visiveis[0];
  if (!ativa) return null;

  return (
    <div className="space-y-4">
      {visiveis.length > 1 && (
        <div className="flex flex-wrap gap-2" role="tablist">
          {visiveis.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === ativa.id}
              onClick={() => setParams({ aba: t.id }, { replace: true })}
              className={`px-4 py-2 rounded-full text-sm font-bold border transition-colors ${
                t.id === ativa.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}
      <div key={ativa.id}>{ativa.render()}</div>
    </div>
  );
}
