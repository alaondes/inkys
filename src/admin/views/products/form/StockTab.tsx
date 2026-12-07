import React, { useState } from 'react';
import { X, PlusCircle } from 'lucide-react';
import { convertGoogleDriveUrl, smallImageUrl } from '../../../../lib/urlUtils';
import { fallbackOnError, resizeImage } from '../utils';
import { ProductFormTabProps, inputClass, labelClass } from './types';

const uploadButtonClass = 'text-[10px] uppercase font-bold bg-blue-600 hover:bg-blue-500 text-white px-3 py-2 rounded-lg hover:brightness-110 cursor-pointer flex items-center gap-1 transition-all';
const urlInputClass = 'flex-1 bg-gray-50 border border-gray-200 rounded-lg p-2 text-sm focus:border-[var(--color-primary)] outline-none';

/** "Estoque & Vitrine": stock, rating, visibility, main image and gallery. */
export function StockTab({ formData, setFormData }: ProductFormTabProps) {
  const [draggedGalleryIndex, setDraggedGalleryIndex] = useState<number | null>(null);
  const galleryUrlRef = React.useRef<HTMLInputElement>(null);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>, target: 'main' | 'gallery') => {
    const files = Array.from(e.target.files || []) as File[];
    if (files.length > 0) {
      if (target === 'gallery') {
        Promise.all(files.map(file => resizeImage(file, 800, 800))).then(results => {
          setFormData(prev => {
            const newGallery = [...(prev.gallery || []), ...results];
            // If there's no main image currently set, automatically use the first uploaded gallery image
            const image = prev.image || newGallery[0] || '';
            return { ...prev, gallery: newGallery, image };
          });
        });
      } else {
        resizeImage(files[0], 800, 800).then(result => {
          setFormData(prev => ({ ...prev, image: result }));
        });
      }
    }
    // Reset input so the same file(s) can be selected again
    e.target.value = '';
  };

  const addGalleryUrls = (input: HTMLInputElement | null) => {
    const val = input?.value;
    if (!input || !val) return;
    const urls = val.split(/\s+/).filter(u => u.trim() !== '');
    setFormData(prev => {
      const newGallery = [...(prev.gallery || []), ...urls.map(convertGoogleDriveUrl)];
      let newImage = prev.image;
      if (!newImage && newGallery.length > 0) {
        newImage = newGallery.shift() || '';
      }
      return { ...prev, gallery: newGallery, image: newImage };
    });
    input.value = '';
  };

  const handleRemoveGalleryImage = (index: number) => {
    setFormData(prev => {
      const newGallery = [...(prev.gallery || [])];
      newGallery.splice(index, 1);
      return { ...prev, gallery: newGallery };
    });
  };

  const handleUseAsCover = (index: number, img: string) => {
    setFormData(prev => {
      const newGallery = [...(prev.gallery || [])];
      const oldImage = prev.image;
      newGallery.splice(index, 1);
      if (oldImage) {
        newGallery.splice(index, 0, oldImage);
      }
      return { ...prev, image: img, gallery: newGallery };
    });
  };

  const handleGalleryDrop = (targetIndex: number) => {
    if (draggedGalleryIndex === null || draggedGalleryIndex === targetIndex) return;
    setFormData(prev => {
      const newGallery = [...(prev.gallery || [])];
      const draggedItem = newGallery[draggedGalleryIndex];
      newGallery.splice(draggedGalleryIndex, 1);
      newGallery.splice(targetIndex, 0, draggedItem);
      return { ...prev, gallery: newGallery };
    });
    setDraggedGalleryIndex(null);
  };

  return (
    <>
      <div className="space-y-1">
        <label className={labelClass}>Quantidade em Estoque</label>
        <input
          type="number"
          min="0"
          value={formData.stock !== undefined ? formData.stock : ''}
          onChange={e => {
            const val = parseInt(e.target.value);
            setFormData({ ...formData, stock: isNaN(val) ? undefined : val });
          }}
          placeholder="Sem limite (ilimitado)"
          className={inputClass}
        />
      </div>

      <div className="space-y-1">
        <label className={labelClass}>Avaliação (Estrelas)</label>
        <input
          type="number"
          min="0"
          max="5"
          step="0.5"
          value={formData.rating || ''}
          onChange={e => {
            const val = parseFloat(e.target.value);
            setFormData({ ...formData, rating: isNaN(val) ? undefined : val });
          }}
          placeholder="Ex: 5"
          className={inputClass}
        />
      </div>

      <div className="space-y-1">
        <label className={labelClass}>Qtd. Avaliações</label>
        <input
          type="number"
          min="0"
          value={formData.reviews || ''}
          onChange={e => {
            const val = parseInt(e.target.value);
            setFormData({ ...formData, reviews: isNaN(val) ? undefined : val });
          }}
          placeholder="Ex: 15"
          className={inputClass}
        />
      </div>

      <div className="space-y-1 col-span-2 flex items-center justify-between bg-gray-50 p-4 rounded-xl border border-gray-200">
        <div>
          <label className="text-[12px] uppercase font-bold text-gray-900 block">Ocultar Produto</label>
          <span className="text-[10px] text-gray-500">Produtos ocultos não aparecem na loja para os clientes.</span>
        </div>
        <label className="relative inline-flex items-center cursor-pointer">
          <input
            type="checkbox"
            className="sr-only peer"
            checked={!!formData.hidden}
            onChange={e => setFormData({ ...formData, hidden: e.target.checked })}
          />
          <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
        </label>
      </div>

      {/* Imagem principal */}
      <div className="space-y-2 col-span-2">
        <div className="flex justify-between items-center">
          <label className={labelClass}>Imagem Principal (Destaque)</label>
          <label className={uploadButtonClass}>
            <PlusCircle size={14} /> Selecionar imagem principal
            <input type="file" accept="image/*" className="hidden" onChange={e => handleImageUpload(e, 'main')} />
          </label>
        </div>
        <div className="flex gap-2 mb-2">
          <input
            type="text"
            placeholder="Adicionar por URL da imagem principal..."
            value={formData.image || ''}
            onChange={e => setFormData({ ...formData, image: convertGoogleDriveUrl(e.target.value) })}
            className={urlInputClass}
          />
        </div>
        {formData.image && (
          <div className="relative group w-20 h-20 rounded border border-gray-200 overflow-hidden bg-white flex items-center justify-center">
            <img
              src={smallImageUrl(formData.image)}
              alt="Principal"
              className="w-full h-full object-contain"
              referrerPolicy="no-referrer" onError={fallbackOnError}
            />
            <button
              type="button"
              onClick={() => setFormData({ ...formData, image: '' })}
              className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
            >
              <X size={16} />
            </button>
          </div>
        )}
      </div>

      {/* Galeria */}
      <div className="space-y-2 col-span-2">
        <div className="flex justify-between items-center">
          <label className={labelClass}>Galeria de Imagens (Carrossel)</label>
          <label className={uploadButtonClass}>
            <PlusCircle size={14} /> Buscar múltiplas imagens
            <input type="file" multiple accept="image/*" className="hidden" onChange={e => handleImageUpload(e, 'gallery')} />
          </label>
        </div>
        <div className="flex gap-2 mb-2">
          <input
            ref={galleryUrlRef}
            type="text"
            placeholder="Adicionar por URL da imagem..."
            className={urlInputClass}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                addGalleryUrls(e.currentTarget);
              }
            }}
          />
          <button
            type="button"
            onClick={() => addGalleryUrls(galleryUrlRef.current)}
            className="px-3 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200 text-sm font-medium transition-colors whitespace-nowrap"
          >
            Adicionar
          </button>
        </div>
        {formData.gallery && formData.gallery.length > 0 && (
          <div className="flex flex-wrap gap-3">
            {formData.gallery.map((img, index) => (
              <div
                key={index}
                className={`relative group w-20 h-20 rounded-lg border overflow-hidden cursor-move transition-all ${draggedGalleryIndex === index ? 'opacity-50 scale-95' : ''} border-gray-200`}
                draggable
                onDragStart={() => setDraggedGalleryIndex(index)}
                onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'move'; }}
                onDrop={(e) => { e.preventDefault(); handleGalleryDrop(index); }}
                onDragEnd={() => setDraggedGalleryIndex(null)}
              >
                <img
                  src={smallImageUrl(img || undefined)}
                  alt={`Galeria ${index}`}
                  className="w-full h-full object-contain pointer-events-none"
                  referrerPolicy="no-referrer" onError={fallbackOnError}
                />
                <button
                  type="button"
                  onClick={() => handleRemoveGalleryImage(index)}
                  className="absolute top-0 right-0 p-1 bg-red-600 text-white rounded-bl-lg opacity-0 group-hover:opacity-100 transition-opacity shadow-sm z-10"
                  title="Remover"
                >
                  <X size={12} />
                </button>
                <button
                  type="button"
                  onClick={() => handleUseAsCover(index, img)}
                  className="absolute bottom-0 inset-x-0 bg-blue-600/95 text-white text-[9px] uppercase font-black py-1 text-center opacity-0 group-hover:opacity-100 transition-opacity z-10"
                >
                  Usar como Capa
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </>
  );
}
