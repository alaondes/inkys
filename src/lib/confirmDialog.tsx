import { createRoot } from 'react-dom/client';

/**
 * Janela de confirmação do painel (substitui o window.confirm do navegador).
 * Uso: if (!(await confirmDialog('Deseja excluir?'))) return;
 */
export function confirmDialog(message: string, confirmLabel = 'Confirmar', cancelLabel = 'Cancelar'): Promise<boolean> {
  return new Promise((resolve) => {
    const host = document.createElement('div');
    document.body.appendChild(host);
    const root = createRoot(host);

    const close = (result: boolean) => {
      document.removeEventListener('keydown', onKey);
      root.unmount();
      host.remove();
      resolve(result);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(false);
      if (e.key === 'Enter') close(true);
    };
    document.addEventListener('keydown', onKey);

    root.render(
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/40 p-4"
        onClick={() => close(false)}
      >
        <div
          role="alertdialog"
          aria-modal="true"
          className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <p className="whitespace-pre-line text-sm text-slate-700">{message}</p>
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => close(false)}
              className="rounded-lg px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-100"
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => close(true)}
              className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700"
            >
              {confirmLabel}
            </button>
          </div>
        </div>
      </div>
    );
  });
}
