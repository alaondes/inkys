import React from 'react';
import { MODELOS, Modelo } from './arte';

export function EscolherModelo({ modelo, mudar, travado }: { modelo: Modelo; mudar: (m: Modelo) => void; travado?: boolean }) {
  return (
    <div className="space-y-1.5">
      <span className="block text-xs text-slate-500">Modelo da arte</span>
      <div className="flex flex-wrap gap-2">
        {MODELOS.map(m => (
          <button key={m.id} type="button" onClick={() => mudar(m.id)} disabled={travado} aria-pressed={modelo === m.id}
            className={`text-xs font-black px-3 py-2 rounded-xl border-2 ${modelo === m.id ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-slate-200 text-slate-600'}`}>
            {m.nome}
          </button>
        ))}
      </div>
    </div>
  );
}
