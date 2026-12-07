import React from 'react';
import { X } from 'lucide-react';

/** Janela simples (sobe de baixo no celular, centralizada no computador). */
export function Modal({ title, onClose, children, footer }: { title: string; onClose: () => void; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-[60] bg-slate-900/50 flex items-end sm:items-center justify-center" onClick={onClose}>
      <div className="bg-white w-full sm:max-w-lg rounded-t-3xl sm:rounded-3xl max-h-[92dvh] flex flex-col" onClick={e => e.stopPropagation()}>
        <div className="flex items-center justify-between px-5 pt-4 pb-2 shrink-0">
          <h3 className="text-lg font-black text-slate-900">{title}</h3>
          <button onClick={onClose} className="p-2 rounded-xl hover:bg-slate-100" aria-label="Fechar"><X size={20} /></button>
        </div>
        <div className="px-5 py-2 overflow-y-auto space-y-3">{children}</div>
        {footer && <div className="px-5 py-4 flex gap-2 justify-end shrink-0 border-t border-slate-100">{footer}</div>}
      </div>
    </div>
  );
}

export const inputCls = 'w-full border border-slate-200 rounded-xl px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-slate-300';
export const btnPrimary = 'px-4 py-2.5 rounded-xl font-bold text-sm bg-[var(--color-primary)] text-white hover:brightness-110 disabled:opacity-50 flex items-center justify-center gap-2';
export const btnGhost = 'px-4 py-2.5 rounded-xl font-bold text-sm border border-slate-200 text-slate-700 hover:bg-slate-50';

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-xs font-bold text-slate-600 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
    </label>
  );
}
