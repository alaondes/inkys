import React, { useState } from 'react';
import { Trash2, ChevronUp, ChevronDown, CheckCircle, Loader2, PlusCircle, Image as ImageIcon } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useSettings } from '../../../context/SettingsContext';
import { convertGoogleDriveUrl, smallImageUrl } from '../../../lib/urlUtils';
import { fallbackOnError, resizeImage } from './utils';

type Banner = any;

/** Local (unsaved) copy of the product-page banners, kept in sync with settings. */
export function useProductBanners() {
  const { settings, updateSettings } = useSettings();
  const [localBanners, setLocalBanners] = useState<Banner[]>([]);
  const [isSavingBanners, setIsSavingBanners] = useState(false);

  React.useEffect(() => {
    if (settings?.productBanners) {
      setLocalBanners(settings.productBanners);
    }
  }, [settings]);

  const hasUnsavedBanners = JSON.stringify(localBanners) !== JSON.stringify(settings?.productBanners || []);

  const saveBanners = async () => {
    setIsSavingBanners(true);
    const loadToast = toast.loading('Salvando banners...');
    try {
      await updateSettings({ productBanners: localBanners });
      toast.success('Banners salvos com sucesso!', { id: loadToast });
    } catch (err: any) {
      console.error(err);
      toast.error('Erro ao salvar os banners no banco de dados.', { id: loadToast });
    } finally {
      setIsSavingBanners(false);
    }
  };

  return { localBanners, setLocalBanners, isSavingBanners, hasUnsavedBanners, saveBanners };
}

type ProductBannersState = ReturnType<typeof useProductBanners>;

export function ProductBannersPanel({ localBanners, setLocalBanners, isSavingBanners, hasUnsavedBanners, saveBanners }: ProductBannersState) {
  const urlInputRef = React.useRef<HTMLInputElement>(null);

  const addBannerFromUrl = (input: HTMLInputElement | null) => {
    const val = input?.value.trim();
    if (input && val) {
      setLocalBanners(prev => [...prev, { image: convertGoogleDriveUrl(val), link: "" }]);
      input.value = '';
      toast.success('Banner adicionado! Clique em Salvar Banners.');
    }
  };

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length > 0) {
      const loadToast = toast.loading('Processando imagens...');
      Promise.all(files.map(f => resizeImage(f, 1200, 800))).then(results => {
        setLocalBanners([...localBanners, ...results.map(r => ({ image: r, link: "" }))]);
        toast.success('Banners adicionados localmente! Clique em salvar para confirmar.', { id: loadToast });
      }).catch(() => {
        toast.error('Erro ao processar imagens', { id: loadToast });
      });
    }
    e.target.value = '';
  };

  const moveBanner = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= localBanners.length) return;
    const newBanners = [...localBanners];
    [newBanners[index], newBanners[target]] = [newBanners[target], newBanners[index]];
    setLocalBanners(newBanners);
  };

  const removeBanner = (index: number) => {
    const newBanners = [...localBanners];
    newBanners.splice(index, 1);
    setLocalBanners(newBanners);
    toast.success('Banner removido localmente!');
  };

  const updateBannerLink = (index: number, image: string, link: string) => {
    const newBanners = [...localBanners];
    newBanners[index] = { image, link };
    setLocalBanners(newBanners);
  };

  return (
    <div className="bg-white border border-amber-200/80 rounded-3xl p-6 shadow-xs animate-in fade-in duration-300 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-amber-100">
        <div>
          <h3 className="text-base font-black text-slate-900 uppercase tracking-wider mb-1 flex items-center gap-2">
            <ImageIcon className="text-amber-500" size={18} />
            Banners de Destaque dos Produtos
          </h3>
          <p className="text-slate-500 text-xs">Estes banners aparecerão em carrossel na página de detalhes de todos os produtos do catálogo.</p>
        </div>
        <button
          type="button"
          disabled={isSavingBanners || !hasUnsavedBanners}
          onClick={saveBanners}
          className={`w-full sm:w-auto px-5 py-2.5 rounded-2xl text-xs font-extrabold uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 shadow-xs ${
            hasUnsavedBanners
              ? 'bg-amber-500 text-white hover:bg-amber-600 animate-pulse'
              : 'bg-slate-100 text-slate-400 cursor-not-allowed'
          }`}
        >
          {isSavingBanners ? (
            <>
              <Loader2 size={14} className="animate-spin" />
              Salvando...
            </>
          ) : (
            <>
              <CheckCircle size={14} />
              Salvar Banners
            </>
          )}
        </button>
      </div>

      <div>
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-6">
          <div className="sm:col-span-3">
            <label className="flex items-center justify-center gap-2 bg-slate-900 text-white w-full py-2.5 rounded-2xl text-xs font-bold cursor-pointer hover:bg-slate-800 transition-all shadow-xs min-h-[44px]">
              <PlusCircle size={16} />
              Fazer Upload
              <input type="file" className="hidden" multiple accept="image/*" onChange={handleUpload} />
            </label>
          </div>
          <div className="sm:col-span-9 flex flex-col sm:flex-row gap-2">
            <input
              ref={urlInputRef}
              type="text"
              placeholder="Ou colar URL da imagem..."
              className="flex-1 bg-slate-50 border border-slate-200/80 rounded-2xl px-4 py-2.5 text-xs focus:border-amber-500 focus:bg-white outline-none transition-all min-h-[44px]"
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addBannerFromUrl(e.currentTarget);
                }
              }}
            />
            <button
              type="button"
              onClick={() => addBannerFromUrl(urlInputRef.current)}
              className="w-full sm:w-auto px-5 py-2.5 bg-amber-500 text-white font-black text-xs uppercase tracking-wider rounded-2xl hover:bg-amber-600 transition-all shadow-xs min-h-[44px]"
            >
              Adicionar
            </button>
          </div>
        </div>

        {(localBanners && localBanners.length > 0) ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {localBanners.map((item: any, index: number) => {
              const img = typeof item === 'string' ? item : item.image;
              const link = typeof item === 'string' ? '' : (item.link || '');
              return (
                <div key={index} className="flex flex-col gap-3 p-3.5 border border-slate-200/60 rounded-2xl bg-slate-50/50 relative group">
                  <div className="relative w-full h-28 rounded-xl overflow-hidden bg-slate-100 border border-slate-200/60">
                    <img
                      src={smallImageUrl(img)}
                      alt={`Banner Produto ${index + 1}`}
                      className="w-full h-full object-cover"
                      referrerPolicy="no-referrer" onError={fallbackOnError}
                    />
                    <button
                      type="button"
                      onClick={() => removeBanner(index)}
                      className="absolute top-2 right-2 bg-rose-600 hover:bg-rose-700 text-white p-1.5 rounded-lg transition-colors shadow-md"
                      title="Remover banner"
                    >
                      <Trash2 size={14} />
                    </button>
                    <span className="absolute top-2 left-2 bg-slate-900/80 backdrop-blur-sm text-white px-2 py-0.5 rounded-md text-[10px] font-black uppercase">
                      #{index + 1}
                    </span>

                    {/* Controles de Ordem */}
                    <div className="absolute bottom-2 left-2 flex gap-1 bg-black/60 backdrop-blur-sm p-1 rounded-lg">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveBanner(index, -1)}
                        className="text-white p-1 rounded hover:bg-white/20 disabled:opacity-30 transition-colors"
                      >
                        <ChevronUp size={14} />
                      </button>
                      <button
                        type="button"
                        disabled={index === localBanners.length - 1}
                        onClick={() => moveBanner(index, 1)}
                        className="text-white p-1 rounded hover:bg-white/20 disabled:opacity-30 transition-colors"
                      >
                        <ChevronDown size={14} />
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Link do banner (opcional)..."
                    value={link}
                    onChange={(e) => updateBannerLink(index, img, e.target.value)}
                    className="w-full bg-white border border-slate-200/80 rounded-xl px-3 py-1.5 text-xs focus:border-amber-500 outline-none"
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-8 bg-slate-50 border border-dashed border-slate-200 rounded-2xl text-slate-400 text-xs">
            Nenhum banner cadastrado. Adicione URLs de imagem ou faça upload.
          </div>
        )}
      </div>
    </div>
  );
}
