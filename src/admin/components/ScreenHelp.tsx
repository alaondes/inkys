import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { HelpCircle, X } from 'lucide-react';
import { ajudaDaTela } from '../helpCatalog';

/** Botão "?" flutuante: abre uma explicação curta da tela em que a pessoa está. */
export function ScreenHelp() {
  const { pathname } = useLocation();
  const [aberto, setAberto] = useState(false);
  const tela = ajudaDaTela(pathname);

  // No celular, o botão "?" fica no topo da tela e avisa por este evento.
  useEffect(() => {
    const abrir = () => setAberto(true);
    window.addEventListener('open-screen-help', abrir);
    return () => window.removeEventListener('open-screen-help', abrir);
  }, []);
  useEffect(() => { setAberto(false); }, [pathname]);

  // Na própria tela de Ajuda o botão não faz sentido.
  if (pathname.startsWith('/admin/help') || pathname.startsWith('/admin/feedback')) return null;

  return (
    <div>
      {aberto && (
        <>
          <div className="fixed inset-0 z-[60]" onClick={() => setAberto(false)} />
          <div className="fixed bottom-0 inset-x-0 lg:inset-x-auto lg:bottom-40 lg:right-6 z-[70] lg:w-80 max-h-[70vh] overflow-y-auto bg-white border border-slate-200 rounded-t-3xl lg:rounded-3xl shadow-2xl p-5 pb-8 lg:pb-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between gap-3 mb-2">
              <div>
                <p className="text-[10px] font-black uppercase tracking-wider text-slate-400">Ajuda desta tela</p>
                <h3 className="text-base font-black text-slate-900 leading-tight">{tela?.titulo || 'Painel'}</h3>
              </div>
              <button type="button" onClick={() => setAberto(false)} className="text-slate-400 hover:text-slate-900 p-1" aria-label="Fechar"><X size={18} /></button>
            </div>
            <p className="text-sm text-slate-600 leading-relaxed">{tela?.oQueE || 'Use o menu ao lado para escolher o que fazer.'}</p>
            {tela && tela.passos.length > 0 && (
              <ol className="mt-3 space-y-1.5 text-sm text-slate-600">
                {tela.passos.map((p, i) => (
                  <li key={i} className="flex gap-2"><b className="text-slate-400">{i + 1}.</b><span>{p}</span></li>
                ))}
              </ol>
            )}
            <Link to="/admin/help" onClick={() => setAberto(false)} className="mt-4 block text-center text-xs font-bold uppercase tracking-wider text-blue-600 hover:underline">
              Ver ajuda completa e dicionário
            </Link>
          </div>
        </>
      )}
      <button
        type="button"
        onClick={() => setAberto(v => !v)}
        aria-label="Ajuda desta tela"
        title="Ajuda desta tela"
        className="hidden lg:flex fixed bottom-24 right-6 z-30 w-12 h-12 rounded-full bg-white border border-slate-200 shadow-lg flex items-center justify-center text-slate-700 hover:bg-slate-50 active:scale-95 transition"
      >
        <HelpCircle size={22} />
      </button>
    </div>
  );
}
