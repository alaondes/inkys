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
        <div className="flex flex-wrap gap-x-6 gap-y-1 border-b border-slate-200" role="tablist">
          {visiveis.map(t => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={t.id === ativa.id}
              onClick={() => setParams({ aba: t.id }, { replace: true })}
              className={`-mb-px px-1 pb-2.5 pt-1 text-sm font-bold border-b-2 transition-colors ${
                t.id === ativa.id
                  ? 'text-slate-900 border-slate-900'
                  : 'text-slate-500 border-transparent hover:text-slate-800 hover:border-slate-300'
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
