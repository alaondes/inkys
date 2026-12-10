import { convertGoogleDriveUrl, smallImageUrl } from '../lib/urlUtils';
import React, { useState, useRef } from 'react';
import { useSettings } from '../context/SettingsContext';
import { Image as ImageIcon, Paintbrush, ArrowLeft, Upload, X, Loader2, Download, FileText, ChevronRight, ShoppingCart, Share2, Music, Quote, Palette, Type, Check } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { MockupPreview } from './MockupPreview';

const getProductPlaceholderIcon = (name: string) => {
  const lower = name.toLowerCase();
  if (lower.includes('caneca') || lower.includes('copo') || lower.includes('xícara')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-cyan-50 border border-cyan-100 flex items-center justify-center text-cyan-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M17 8h2a2 2 0 012 2v6a2 2 0 01-2 2h-2v4l-4-4H9a1.9 1.9 0 01-2-2V4h10v4z" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Caneca</span>
      </div>
    );
  }
  if (lower.includes('camiseta') || lower.includes('camisa') || lower.includes('vestuário') || lower.includes('moletom')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-amber-50 border border-amber-100 flex items-center justify-center text-amber-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l-2 5L9 9l11 4-5 2zm0 0l5 5M7.188 2.239l.777 2.897M5.136 7.965l-2.898-.777M13.95 4.05l-2.122 2.122m-5.657 5.656l-2.12 2.122" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Camiseta</span>
      </div>
    );
  }
  if (lower.includes('mousepad') || lower.includes('mouse')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-purple-50 border border-purple-100 flex items-center justify-center text-purple-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <rect x="3" y="3" width="18" height="18" rx="4" />
            <path d="M12 3v18M12 12h9" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Mousepad</span>
      </div>
    );
  }
  if (lower.includes('almofada') || lower.includes('travesseiro')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-rose-50 border border-rose-100 flex items-center justify-center text-rose-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4 4h16v16H4zm0 8h16M12 4v16" strokeDasharray="2 2" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Almofada</span>
      </div>
    );
  }
  if (lower.includes('azulejo') || lower.includes('quadro') || lower.includes('placa')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <rect x="3" y="3" width="18" height="18" rx="2" />
            <path d="M3 9h18M3 15h18M9 3v18M15 3v18" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Azulejo</span>
      </div>
    );
  }
  if (lower.includes('garrafa') || lower.includes('squeeze') || lower.includes('copo térmico') || lower.includes('copo termico')) {
    return (
      <div className="flex flex-col items-center justify-center gap-1.5">
        <div className="w-12 h-12 rounded-full bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 shadow-xs">
          <svg className="w-6 h-6" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
            <path d="M8.5 2h7M10 2v3M14 2v3M9 5h6v4H9z" />
            <rect x="8" y="9" width="8" height="13" rx="2" />
          </svg>
        </div>
        <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Squeeze</span>
      </div>
    );
  }

  return (
    <div className="flex flex-col items-center justify-center gap-1.5">
      <div className="w-12 h-12 rounded-full bg-slate-50 border border-slate-100 flex items-center justify-center text-slate-600 shadow-xs">
        <Paintbrush className="w-5 h-5 text-slate-500" />
      </div>
      <span className="text-[10px] text-gray-400 font-extrabold uppercase tracking-wider">Produto</span>
    </div>
  );
};

const COLOR_CHIPS: { name: string; hex: string }[] = [
  { name: 'Preto', hex: '#111827' }, { name: 'Branco', hex: '#ffffff' }, { name: 'Vermelho', hex: '#dc2626' },
  { name: 'Rosa', hex: '#ec4899' }, { name: 'Azul', hex: '#2563eb' }, { name: 'Verde', hex: '#16a34a' },
  { name: 'Amarelo', hex: '#facc15' }, { name: 'Roxo', hex: '#7c3aed' }, { name: 'Laranja', hex: '#f97316' }, { name: 'Dourado', hex: '#ca8a04' }
];

/** Miniatura do produto: se a imagem quebrar, mostra o ícone em vez do texto de erro. */
function ProductThumb({ name, image, className }: { name: string; image?: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  if (!image || failed) return <div className={`flex items-center justify-center ${className || ''}`}>{getProductPlaceholderIcon(name)}</div>;
  return (
    <img
      src={convertGoogleDriveUrl(smallImageUrl(image) || image)}
      alt={name}
      className={`object-cover ${className || ''}`}
      referrerPolicy="no-referrer"
      loading="lazy"
      onError={() => setFailed(true)}
    />
  );
}

const MAX_PHOTO_MB = 10;
const MAX_READY_ART_MB = 25;

/** Lê "204 x 97 mm" (ou 20,4 x 9,7 cm) e devolve a medida em milímetros. */
function parseArtSize(text?: string): { w: number; h: number } | null {
  if (!text) return null;
  const m = text.replace(',', '.').match(/(d+(?:.d+)?)s*[x×]s*(d+(?:.d+)?)s*(mm|cm)?/i);
  if (!m) return null;
  const k = (m[3] || 'mm').toLowerCase() === 'cm' ? 10 : 1;
  const w = parseFloat(m[1]) * k, h = parseFloat(m[2]) * k;
  return w > 0 && h > 0 ? { w, h } : null;
}

/** Reduz a arte pronta mantendo qualidade alta e abaixo de ~700 KB (limite do banco de dados). */
async function prepareReadyArt(file: File): Promise<string> {
  const { resizeImage } = await import('../utils/image');
  for (const [max, q] of [[2400, 0.88], [2000, 0.82], [1600, 0.78], [1200, 0.72]] as [number, number][]) {
    const out = await resizeImage(file, max, max, q);
    if (out.length <= 700_000) return out;
  }
  return resizeImage(file, 1000, 1000, 0.65);
}

export function CustomProductPage({ onBack, onAddToCart }: { onBack: () => void, onAddToCart?: (product: any, color?: string, customData?: any, quantity?: number) => void }) {
  const { settings } = useSettings();
  const customProducts = settings.customProducts && settings.customProducts.length > 0
    ? settings.customProducts
    : [{ name: 'Caneca', image: 'https://images.unsplash.com/photo-1514228742587-6b1558fcca3d?auto=format&fit=crop&q=80&w=400' }];

  const [productType, setProductType] = useState(customProducts[0].name);
  const [phrase, setPhrase] = useState('');
  const [personName, setPersonName] = useState('');
  const [music, setMusic] = useState('');
  const [colors, setColors] = useState<string[]>([]);
  const [description, setDescription] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [formError, setFormError] = useState('');
  const [mode, setMode] = useState<'create' | 'ready'>('create');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [artWarning, setArtWarning] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const selectedProduct = customProducts.find(p => p.name === productType) || customProducts[0];
  const guideText = (selectedProduct.guideText || settings.customPageGuideText || '').replace(/\n{3,}/g, '\n\n').trim();
  const guideImage = selectedProduct.guideImage || settings.customPageGuideImage;
  const allowReady = selectedProduct.allowReadyArt !== false;
  const readyMode = allowReady && mode === 'ready';
  const artSizeMm = parseArtSize(selectedProduct.artSize);
  const unitPrice = selectedProduct.price || 0;
  const artFee = readyMode ? 0 : Math.max(0, settings.customArtFee ?? 10);
  const totalPrice = unitPrice * quantity + artFee;
  const pixDiscount = settings.pixDiscount || 0;
  const discountAmount = totalPrice * pixDiscount;
  const totalPixPrice = totalPrice - discountAmount;
  const money = (v: number) => `R$ ${v.toFixed(2).replace('.', ',')}`;
  const isMug = /caneca|copo|xícara/i.test(productType);

  const filledCount = readyMode
    ? [imageFile].filter(Boolean).length
    : [imageFile, phrase.trim(), personName.trim(), music.trim(), colors.length, description.trim()].filter(Boolean).length;

  /** Compara a imagem enviada com a medida pedida no painel e avisa (sem bloquear). */
  const checkArt = (file: File) => {
    setArtWarning('');
    if (!artSizeMm) return;
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const ratioImg = img.width / img.height, ratioArt = artSizeMm.w / artSizeMm.h;
      const msgs: string[] = [];
      if (Math.abs(ratioImg - ratioArt) / ratioArt > 0.08) {
        msgs.push(`A proporção da imagem (${img.width}x${img.height} px) é diferente da medida pedida (${selectedProduct.artSize}). Ela pode ser cortada ou esticada.`);
      }
      const neededPx = Math.round((artSizeMm.w / 25.4) * 150);
      if (img.width < neededPx * 0.7) {
        msgs.push(`A imagem tem pouca resolução para esse tamanho (ideal: cerca de ${neededPx} px de largura). A impressão pode ficar sem nitidez.`);
      }
      setArtWarning(msgs.join(' '));
    };
    img.onerror = () => URL.revokeObjectURL(url);
    img.src = url;
  };

  const pickPhoto = (file?: File | null) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) { toast.error('Envie uma imagem (JPG, PNG ou WebP). Para PDF ou AI, mande pelo WhatsApp.'); return; }
    const limitMb = readyMode ? MAX_READY_ART_MB : MAX_PHOTO_MB;
    if (file.size > limitMb * 1024 * 1024) { toast.error(`O arquivo passa de ${limitMb} MB. Envie um menor.`); return; }
    if (readyMode) checkArt(file); else setArtWarning('');
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setImageFile(file);
    setPhotoPreview(URL.createObjectURL(file));
    setFormError('');
  };

  const removePhoto = () => {
    if (photoPreview) URL.revokeObjectURL(photoPreview);
    setImageFile(null);
    setArtWarning('');
    setPhotoPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleColor = (name: string) => setColors(prev => prev.includes(name) ? prev.filter(c => c !== name) : [...prev, name].slice(0, 4));

  const handleAddToCart = async () => {
    if (readyMode && !imageFile) {
      setFormError('Envie o arquivo da sua arte pronta para continuar.');
      toast.error('Falta enviar a arte pronta.');
      document.getElementById('personalizar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (filledCount === 0) {
      setFormError('Conte pelo menos uma coisa: envie uma foto, escreva uma frase, cole uma música ou descreva a ideia.');
      toast.error('Falta contar a sua ideia.');
      document.getElementById('personalizar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    if (!readyMode && music.trim() && !/^https?:\/\//i.test(music.trim())) {
      setFormError('O link da música precisa começar com http:// ou https:// (copie do Spotify ou do YouTube).');
      document.getElementById('campo-musica')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setFormError('');
    setIsUploading(true);
    let imageUrl = '';
    if (imageFile) {
      try {
        const { resizeImage } = await import('../utils/image');
        imageUrl = readyMode ? await prepareReadyArt(imageFile) : await resizeImage(imageFile, 1000, 1000);
      } catch (error) {
        console.error('Error processing image:', error);
        setIsUploading(false);
        toast.error('Não consegui ler essa foto. Tente outra ou envie pelo WhatsApp.');
        return;
      }
    }
    setIsUploading(false);

    const lines: string[] = [];
    if (readyMode) {
      lines.push('ARTE PRONTA enviada pelo cliente' + (selectedProduct.artSize ? ` (medida pedida: ${selectedProduct.artSize})` : ''));
      if (artWarning) lines.push(`Atenção: ${artWarning}`);
      if (description.trim()) lines.push(`Observações: ${description.trim()}`);
    } else {
      if (phrase.trim()) lines.push(`Frase: ${phrase.trim()}`);
      if (personName.trim()) lines.push(`Nome/data: ${personName.trim()}`);
      if (colors.length) lines.push(`Cores: ${colors.join(', ')}`);
      if (description.trim()) lines.push(`Ideia/observações: ${description.trim()}`);
    }

    if (onAddToCart) {
      const customProductObj = {
        id: `custom-${productType.toLowerCase().replace(/\s+/g, '-')}`,
        name: `${productType} Personalizado`,
        price: unitPrice,
        image: selectedProduct.image,
        description: 'Produto Personalizado sob demanda',
        category: 'Personalizados',
        stock: 9999
      };
      onAddToCart(customProductObj, undefined, {
        text: lines.join('\n') || undefined,
        music: readyMode ? undefined : (music.trim() || undefined),
        image: imageUrl || undefined
      }, quantity);
      if (artFee > 0) {
        // Taxa cobrada uma vez por arte, em linha separada do carrinho.
        onAddToCart({
          id: 'custom-art-fee',
          name: 'Criação de arte pela equipe Inkys',
          price: artFee,
          image: selectedProduct.image,
          description: 'Taxa de criação da arte',
          category: 'Personalizados',
          stock: 9999
        }, undefined, { text: `Arte para: ${productType} personalizado` }, 1);
      }
      toast.success(`${quantity}x ${productType} personalizado adicionado ao carrinho!`);
      setPhrase(''); setPersonName(''); setMusic(''); setColors([]); setDescription(''); setQuantity(1); setMode('create');
      removePhoto();
    }
  };

  const goToStep = (n: 1 | 2 | 3) => {
    setStep(n);
    setFormError('');
    setTimeout(() => document.getElementById('passos')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 30);
  };
  const goNext = () => goToStep(step === 1 ? (allowReady ? 2 : 3) : 3);
  const goBack = () => goToStep(step === 3 ? (allowReady ? 2 : 1) : 1);
  const feeLabel = (settings.customArtFee ?? 10) > 0 ? `+ ${money(settings.customArtFee ?? 10)} por arte` : 'Sem taxa';

  const handleShare = async () => {
    const shareUrl = window.location.href;
    const shareText = `Olha o que eu achei na loja Inkys: ${productType}! Crie o seu item personalizado.`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Inkys - Personalizados', text: shareText, url: shareUrl });
      } catch (err) {
        if (err instanceof Error && err.name !== 'AbortError') {
          navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
          toast.success('Link copiado para a área de transferência!');
        }
      }
    } else {
      navigator.clipboard.writeText(`${shareText} ${shareUrl}`);
      toast.success('Link copiado para a área de transferência!');
    }
  };

  const inputCls = 'w-full bg-white border border-gray-200 focus:border-amber-400 focus:ring-4 focus:ring-amber-100 rounded-2xl px-4 py-3 text-sm text-gray-800 outline-none transition-all placeholder:text-gray-400';
  const labelCls = 'flex items-center gap-1.5 text-xs font-extrabold text-gray-700 mb-1.5';
  const hintCls = 'text-[11px] text-gray-400 mt-1.5';

  return (
    <div className="min-h-screen bg-[#FDFDFD] font-sans pb-32 lg:pb-24" id="configurator-top">
      <div className="bg-white border-b border-gray-100 sticky top-0 z-40">
        <div className="max-w-[1200px] mx-auto px-4 py-3 flex items-center justify-between gap-4">
          <button onClick={onBack} className="flex items-center gap-2 text-sm font-bold text-gray-500 hover:text-gray-900 transition-colors bg-gray-50 hover:bg-gray-100 px-4 py-2 rounded-full cursor-pointer">
            <ArrowLeft size={16} /> Voltar para a loja
          </button>
          <button onClick={handleShare} className="flex items-center gap-2 text-sm font-bold text-amber-800 hover:text-amber-900 transition-colors bg-amber-50 hover:bg-amber-100 px-4 py-2 rounded-full cursor-pointer">
            <Share2 size={16} /> Compartilhar
          </button>
        </div>
      </div>

      {/* Topo na cor da marca */}
      <div className="relative w-full max-w-[1200px] mx-auto mt-4 md:mt-6 rounded-3xl overflow-hidden px-6 py-6 md:py-10 text-center bg-gradient-to-br from-yellow-300 via-amber-300 to-yellow-200 shadow-sm">
        <div className="relative z-10 max-w-2xl mx-auto space-y-3">
          <div className="w-11 h-11 rounded-2xl bg-white/60 backdrop-blur flex items-center justify-center mx-auto border border-white/70">
            <Paintbrush className="text-amber-900" size={22} />
          </div>
          <h1 className="text-2xl md:text-4xl font-black tracking-tight leading-tight text-slate-900">
            {settings.customPageTitle || 'Seu produto, do seu jeito!'}
          </h1>
          <p className="text-slate-800/90 text-sm md:text-base font-medium max-w-xl mx-auto leading-relaxed">
            {settings.customPageDescription && !/Faça um orçamento/i.test(settings.customPageDescription)
              ? settings.customPageDescription
              : 'Escolha o produto, conte a sua ideia e envie foto, frase ou música. A nossa equipe cria a arte e você aprova antes de imprimir.'}
          </p>
        </div>
      </div>

      <div id="passos" className="max-w-[1200px] mx-auto px-4 mt-5 md:mt-6 scroll-mt-16">
        <ol className="flex items-center gap-2 mb-5" aria-label="Etapas do pedido">
          {([[1, 'Produto'], [2, 'Arte'], [3, 'Detalhes']] as const).map(([n, label]) => {
            const done = step > n, on = step === n;
            return (
              <li key={n} className="flex-1">
                <button type="button" onClick={() => { if (n < step) goToStep(n as 1 | 2 | 3); }} disabled={n >= step}
                  className="w-full text-left disabled:cursor-default" aria-current={on ? 'step' : undefined}>
                  <span className={`block h-1.5 rounded-full transition-all ${done || on ? 'bg-amber-400' : 'bg-gray-200'}`} />
                  <span className={`mt-1.5 flex items-center gap-1.5 text-[11px] md:text-xs font-extrabold ${on ? 'text-gray-900' : done ? 'text-amber-700' : 'text-gray-400'}`}>
                    <span className={`w-4 h-4 rounded-full text-[10px] flex items-center justify-center ${done ? 'bg-amber-400 text-slate-900' : on ? 'bg-slate-900 text-white' : 'bg-gray-200 text-gray-500'}`}>{done ? <Check size={10} strokeWidth={4} /> : n}</span>
                    {label}
                  </span>
                </button>
              </li>
            );
          })}
        </ol>
        <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
          <div className="flex-1 max-w-3xl space-y-5">

            {step > 1 && (
              <div className="flex items-center gap-3 bg-white border border-gray-100 rounded-2xl p-3 shadow-sm">
                <ProductThumb name={productType} image={selectedProduct.image} className="w-12 h-12 rounded-xl border border-gray-100 bg-white overflow-hidden shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-extrabold text-gray-900 truncate">{productType} personalizado</p>
                  <p className="text-[11px] text-gray-500 truncate">
                    {step === 3 && allowReady ? (readyMode ? 'Arte pronta (sem taxa)' : 'Nossa equipe cria a arte') : (unitPrice > 0 ? money(unitPrice) : 'Preço a combinar')}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 shrink-0">{step === 3 && allowReady && <button type="button" onClick={() => goToStep(2)} className="text-xs font-bold text-amber-700 hover:underline">Trocar arte</button>}
                <button type="button" onClick={() => goToStep(1)} className="text-xs font-bold text-amber-700 hover:underline">Trocar produto</button></div>
              </div>
            )}

            {/* 1. Produto */}
            {step === 1 && <section className="bg-white border border-gray-100 rounded-3xl p-5 md:p-6 space-y-4 shadow-sm">
              <div className="border-b border-gray-50 pb-3">
                <h2 className="text-lg font-black text-gray-900">O que você quer personalizar?</h2>
                <p className="text-xs text-gray-500 mt-0.5">Toque no produto. Você vê o preço de cada um.</p>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {customProducts.map((p) => {
                  const active = productType === p.name;
                  return (
                    <button
                      type="button"
                      key={p.name}
                      onClick={() => { setProductType(p.name); setMode('create'); }}
                      aria-pressed={active}
                      className={`relative flex flex-col items-center justify-between p-3 md:p-4 rounded-2xl border-2 transition-all text-center ${active ? 'border-amber-400 bg-amber-50/60 shadow-md' : 'border-gray-100 hover:border-gray-300 hover:bg-gray-50'}`}
                    >
                      {active && (
                        <span className="absolute top-2 right-2 w-5 h-5 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center shadow-sm"><Check size={12} strokeWidth={3.5} /></span>
                      )}
                      <ProductThumb name={p.name} image={p.image} className="w-20 h-20 rounded-xl mb-2 border border-gray-100 bg-white overflow-hidden" />
                      <span className={`font-bold text-sm ${active ? 'text-gray-900' : 'text-gray-600'}`}>{p.name}</span>
                      {p.price !== undefined && p.price > 0 && (
                        <span className="text-[11px] text-gray-500 mt-0.5 font-medium">a partir de {money(p.price)}</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>}

            {/* Passo 2: como será a arte */}
            {step === 2 && allowReady && <section className="bg-white border border-gray-100 rounded-3xl p-5 md:p-6 space-y-4 shadow-sm">
              <div className="border-b border-gray-50 pb-3">
                <h2 className="text-lg font-black text-gray-900">Como será a arte?</h2>
                <p className="text-xs text-gray-500 mt-0.5">Escolha uma opção. Você pode trocar depois.</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {([
                  ['create', Paintbrush, 'Vocês criam para mim', 'Você manda foto, frase, música e cores. A equipe monta e você aprova antes de imprimir.', feeLabel, 'bg-amber-100 text-amber-900'],
                  ['ready', Upload, 'Já tenho a arte pronta', 'Você envia o arquivo final e nós só imprimimos no produto.', 'Sem taxa de criação', 'bg-emerald-100 text-emerald-800']
                ] as const).map(([key, Icon, title, sub, tag, tagCls]) => (
                  <button type="button" key={key} onClick={() => { setMode(key); setFormError(''); setArtWarning(''); if (imageFile) removePhoto(); }}
                    aria-pressed={mode === key}
                    className={`relative text-left p-5 rounded-2xl border-2 transition-all flex flex-col gap-2 ${mode === key ? 'border-amber-400 bg-amber-50/60 shadow-md' : 'border-gray-100 hover:border-gray-300'}`}>
                    {mode === key && <span className="absolute top-3 right-3 w-5 h-5 rounded-full bg-amber-400 text-slate-900 flex items-center justify-center"><Check size={12} strokeWidth={3.5} /></span>}
                    <span className="w-11 h-11 rounded-2xl bg-white border border-gray-100 flex items-center justify-center text-amber-600"><Icon size={22} /></span>
                    <span className="block font-extrabold text-base text-gray-900">{title}</span>
                    <span className="block text-xs text-gray-500 leading-relaxed">{sub}</span>
                    <span className={`self-start text-[11px] font-extrabold px-2.5 py-1 rounded-full ${tagCls}`}>{tag}</span>
                  </button>
                ))}
              </div>
            </section>}

            {/* Passo 3: detalhes */}
            {step === 3 && <section id="personalizar" className="bg-white border border-gray-100 rounded-3xl p-5 md:p-6 space-y-6 shadow-sm scroll-mt-20">
              <div className="border-b border-gray-50 pb-3">
                <h2 className="text-lg font-black text-gray-900">{readyMode ? 'Envie a sua arte' : 'Conte como você quer'}</h2>
                <p className="text-xs text-gray-500 mt-0.5">{readyMode ? 'Envie o arquivo final e confira as medidas.' : 'Preencha só o que quiser. Nossa equipe monta a arte e você aprova antes de imprimir.'}</p>
              </div>

              {readyMode && (selectedProduct.artSize || selectedProduct.artFormat) && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 text-sm">
                  <p className="font-extrabold text-emerald-900 mb-1">Como enviar a sua arte para {productType}</p>
                  <ul className="text-xs text-emerald-900/90 space-y-1">
                    {selectedProduct.artSize && <li>📐 <b>Medida:</b> {selectedProduct.artSize}</li>}
                    {selectedProduct.artFormat && <li>📄 <b>Formato:</b> {selectedProduct.artFormat}</li>}
                  </ul>
                  <p className="text-[11px] text-emerald-800/80 mt-2">Arquivos PDF, AI, CDR ou PSD? Finalize o pedido e envie para a gente pelo WhatsApp.</p>
                </div>
              )}

              {/* Foto */}
              <div>
                <span className={labelCls}><ImageIcon size={14} className="text-amber-600" /> {readyMode ? 'Arquivo da arte pronta' : 'Foto ou logo'}</span>
                <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={(e) => pickPhoto(e.target.files?.[0])} />
                {!imageFile ? (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => { e.preventDefault(); pickPhoto(e.dataTransfer.files?.[0]); }}
                    className="w-full flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-gray-200 hover:border-amber-400 hover:bg-amber-50/40 rounded-2xl p-6 text-gray-500 transition-all"
                  >
                    <Upload size={24} className="text-amber-500" />
                    <span className="font-bold text-sm text-gray-700">{readyMode ? 'Toque para enviar a sua arte' : 'Toque para enviar a sua foto'}</span>
                    <span className="text-[11px] text-gray-400">JPG, PNG ou WebP até {readyMode ? MAX_READY_ART_MB : MAX_PHOTO_MB} MB. Quanto maior a qualidade, melhor a impressão.</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-3 bg-amber-50/50 border border-amber-100 rounded-2xl p-3">
                    {photoPreview && <img src={photoPreview} alt="Sua foto" className="w-20 h-20 rounded-xl object-cover border border-amber-100 bg-white shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold text-gray-800 truncate">{imageFile.name}</p>
                      <p className="text-xs text-gray-400">{(imageFile.size / 1024 / 1024).toFixed(2)} MB</p>
                      <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs font-bold text-amber-700 hover:underline mt-1">Trocar foto</button>
                    </div>
                    <button type="button" onClick={removePhoto} aria-label="Remover foto" className="text-gray-400 hover:text-red-500 p-2 hover:bg-red-50 rounded-xl transition-all"><X size={18} /></button>
                  </div>
                )}
              </div>

              {readyMode && artWarning && (
                <p role="alert" className="text-xs text-amber-900 font-semibold bg-amber-50 border border-amber-200 rounded-xl px-4 py-3">⚠️ {artWarning} Você pode continuar mesmo assim, mas confira antes.</p>
              )}

              {/* Prévia no produto: só para quem já tem a arte pronta */}
              {readyMode && photoPreview && <MockupPreview produto={productType} arteUrl={photoPreview} />}

              {!readyMode && <>
              {/* Frase */}
              <div>
                <label htmlFor="campo-frase" className={labelCls}><Quote size={14} className="text-amber-600" /> Frase ou texto</label>
                <textarea
                  id="campo-frase" rows={2} maxLength={140} value={phrase} onChange={(e) => setPhrase(e.target.value)}
                  placeholder="Ex.: Pai, você é o meu herói!"
                  className={`${inputCls} resize-none`}
                />
                <p className={`${hintCls} text-right`}>{phrase.length}/140</p>
              </div>

              {/* Nome */}
              <div>
                <label htmlFor="campo-nome" className={labelCls}><Type size={14} className="text-amber-600" /> Nome ou data</label>
                <input id="campo-nome" type="text" maxLength={60} value={personName} onChange={(e) => setPersonName(e.target.value)} placeholder="Ex.: João · 12/08/2026" className={inputCls} />
              </div>

              {/* Música */}
              <div id="campo-musica">
                <label htmlFor="campo-musica-input" className={labelCls}><Music size={14} className="text-amber-600" /> Música <span className="font-medium text-gray-400">(opcional)</span></label>
                <input id="campo-musica-input" type="url" inputMode="url" value={music} onChange={(e) => setMusic(e.target.value)} placeholder="Cole o link do Spotify ou do YouTube" className={inputCls} />
                <p className={hintCls}>{isMug ? 'Podemos gerar um código que toca a música ao ser escaneado com o celular.' : 'Usamos o link para criar a arte com a sua música.'}</p>
              </div>

              {/* Cores */}
              <div>
                <span className={labelCls}><Palette size={14} className="text-amber-600" /> Cores e tema <span className="font-medium text-gray-400">(até 4)</span></span>
                <div className="flex flex-wrap gap-2">
                  {COLOR_CHIPS.map(c => {
                    const on = colors.includes(c.name);
                    return (
                      <button type="button" key={c.name} onClick={() => toggleColor(c.name)} aria-pressed={on}
                        className={`flex items-center gap-1.5 pl-2 pr-3 py-1.5 rounded-full border text-xs font-bold transition-all ${on ? 'border-amber-400 bg-amber-50 text-gray-900' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
                        <span className="w-4 h-4 rounded-full border border-gray-300" style={{ background: c.hex }} />
                        {c.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              </>}

              {/* Ideia livre */}
              <div>
                <label htmlFor="campo-ideia" className={labelCls}>{readyMode ? 'Observações' : 'Conte a sua ideia'} <span className="font-medium text-gray-400">(opcional)</span></label>
                <textarea
                  id="campo-ideia" rows={3} value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Ex.: Quero a foto no centro, com moldura dourada e a frase embaixo. Presente de Dia dos Pais."
                  className={`${inputCls} resize-y`}
                />
              </div>

              {formError && <p role="alert" className="text-sm text-red-600 font-semibold bg-red-50 border border-red-100 rounded-xl px-4 py-3">{formError}</p>}

              {(guideText || guideImage || selectedProduct.templateFile) && (
                <details className="group bg-amber-50/50 border border-amber-100 rounded-2xl">
                  <summary className="cursor-pointer list-none flex items-center justify-between gap-3 px-4 py-3 text-sm font-bold text-gray-800">
                    <span className="flex items-center gap-2"><FileText size={16} className="text-amber-600" /> Dicas, medidas e moldes</span>
                    <ChevronRight size={16} className="text-gray-400 transition-transform group-open:rotate-90" />
                  </summary>
                  <div className="px-4 pb-4 space-y-3">
                    {selectedProduct.templateFile && (
                      <a href={selectedProduct.templateFile} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 bg-slate-900 text-white hover:bg-slate-800 px-4 py-2.5 rounded-xl text-xs font-bold transition-all">
                        <Download size={16} /> Baixar molde de arte
                      </a>
                    )}
                    {guideText && <p className="text-xs text-gray-700 whitespace-pre-line leading-relaxed">{guideText}</p>}
                    {guideImage && <img src={convertGoogleDriveUrl(guideImage)} alt="Guia de medidas" className="w-full max-h-56 object-contain rounded-xl border border-amber-100 bg-white" referrerPolicy="no-referrer" />}
                  </div>
                </details>
              )}
            </section>}

            {step < 3 && (
              <div className="hidden lg:flex items-center justify-between">
                {step > 1 ? <button type="button" onClick={goBack} className="text-sm font-bold text-gray-500 hover:text-gray-900 flex items-center gap-1.5"><ArrowLeft size={16} /> Voltar</button> : <span />}
                <button type="button" onClick={goNext} className="bg-amber-400 hover:bg-amber-300 text-slate-900 rounded-2xl px-8 py-3.5 font-black text-sm flex items-center gap-2 shadow-sm">Continuar <ChevronRight size={18} /></button>
              </div>
            )}
            {step === 3 && (
              <div className="hidden lg:block">
                <button type="button" onClick={goBack} className="text-sm font-bold text-gray-500 hover:text-gray-900 flex items-center gap-1.5"><ArrowLeft size={16} /> Voltar</button>
              </div>
            )}
          </div>

          {/* Resumo */}
          <aside className={`w-full lg:w-[330px] xl:w-[360px] flex-shrink-0 ${step < 3 ? 'hidden lg:block' : ''}`}>
            <div className="lg:sticky lg:top-24 space-y-5">
              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 flex flex-col items-center text-center">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-800 bg-amber-100 px-3 py-1 rounded-full mb-4">Seu pedido</span>
                <div className="relative w-full aspect-square max-w-[180px] rounded-2xl overflow-hidden border border-gray-100 bg-gray-50 mb-3">
                  <ProductThumb name={productType} image={selectedProduct.image} className="w-full h-full" />
                  {photoPreview && <img src={photoPreview} alt="" className="absolute bottom-2 right-2 w-14 h-14 rounded-xl object-cover border-2 border-white shadow-md" />}
                </div>
                <h3 className="font-extrabold text-gray-800 text-lg leading-tight">{productType} personalizado</h3>
                <ul className="mt-3 w-full text-left text-xs text-gray-600 space-y-1.5">
                  {[
                    [!!imageFile, readyMode ? 'Arte pronta enviada' : 'Foto enviada'], [!readyMode && !!phrase.trim(), 'Frase escrita'], [!readyMode && !!personName.trim(), 'Nome ou data'],
                    [!readyMode && !!music.trim(), 'Música escolhida'], [!readyMode && colors.length > 0, `Cores: ${colors.join(', ')}`], [!!description.trim(), readyMode ? 'Observações' : 'Ideia descrita']
                  ].filter(([on]) => on).map(([, label], i) => (
                    <li key={i} className="flex items-center gap-2"><Check size={13} className="text-emerald-500 shrink-0" strokeWidth={3} /> <span className="truncate">{label as string}</span></li>
                  ))}
                  {filledCount === 0 && <li className="text-gray-400 italic">Nada preenchido ainda</li>}
                </ul>
              </div>

              <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="p-5 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">Quantidade</span>
                    <div className="flex border border-gray-200 rounded-xl overflow-hidden bg-white h-9 shadow-sm w-32">
                      <button type="button" aria-label="Diminuir" onClick={() => setQuantity(Math.max(1, quantity - 1))} className="w-10 text-gray-500 hover:bg-gray-100">-</button>
                      <input type="number" min={1} value={quantity} onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value) || 1))} className="w-full bg-transparent text-center font-bold text-gray-800 outline-none appearance-none border-x border-gray-100" />
                      <button type="button" aria-label="Aumentar" onClick={() => setQuantity(quantity + 1)} className="w-10 text-gray-500 hover:bg-gray-100">+</button>
                    </div>
                  </div>
                  {unitPrice > 0 ? (
                    <div className="space-y-1.5 text-sm">
                      <div className="flex justify-between text-gray-600"><span>Preço unitário</span><span>{money(unitPrice)}</span></div>
                      {artFee > 0 && <div className="flex justify-between text-gray-600"><span>Criação da arte (1x)</span><span>{money(artFee)}</span></div>}
                      {readyMode && <div className="flex justify-between text-emerald-600"><span>Criação da arte</span><span>Grátis</span></div>}
                      {pixDiscount > 0 && <div className="flex justify-between text-emerald-600"><span>Desconto PIX ({(pixDiscount * 100).toFixed(0)}%)</span><span>- {money(discountAmount)}</span></div>}
                      <div className="flex justify-between items-end pt-2 border-t border-dashed border-gray-200">
                        <span className="font-bold text-gray-800">Total</span>
                        <span className="text-right">
                          <span className="block text-2xl font-black text-gray-900 leading-none">{money(totalPrice)}</span>
                          {pixDiscount > 0 && <span className="block text-xs text-emerald-600 font-bold mt-1">ou {money(totalPixPrice)} no PIX</span>}
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center py-3 bg-gray-50 rounded-xl text-gray-500 text-xs font-medium">Preço combinado depois da arte pronta</div>
                  )}
                </div>
                <div className="hidden lg:block p-5 pt-0">
                  {step === 3 ? (
                    <button onClick={handleAddToCart} disabled={isUploading} className="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 rounded-2xl p-4 font-black text-base active:scale-[0.99] transition-all flex items-center justify-center gap-2.5 shadow-md disabled:opacity-60">
                      {isUploading ? <><Loader2 className="animate-spin" size={20} /> Adicionando...</> : <><ShoppingCart size={20} /> Adicionar ao carrinho</>}
                    </button>
                  ) : (
                    <button onClick={goNext} className="w-full bg-amber-400 hover:bg-amber-300 text-slate-900 rounded-2xl p-4 font-black text-base flex items-center justify-center gap-2">Continuar <ChevronRight size={20} /></button>
                  )}
                  <p className="text-[11px] text-center text-gray-400 mt-3 leading-relaxed">Você aprova a arte antes da produção. Pode continuar comprando e fechar tudo de uma vez no carrinho.</p>
                </div>
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Barra fixa no celular */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-gray-200 px-4 py-3 flex items-center gap-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
        <div className="min-w-0">
          <span className="block text-[11px] text-gray-500 font-bold">{quantity}x {productType}</span>
          <span className="block text-lg font-black text-gray-900 leading-tight">{unitPrice > 0 ? money(step < 3 ? unitPrice * quantity : totalPrice) : 'A combinar'}</span>
        </div>
        {step > 1 && <button type="button" onClick={goBack} aria-label="Voltar" className="ml-auto w-11 h-11 rounded-2xl border border-gray-200 text-gray-600 flex items-center justify-center shrink-0"><ArrowLeft size={18} /></button>}
        {step === 3 ? (
          <button onClick={handleAddToCart} disabled={isUploading} className={`${step > 1 ? '' : 'ml-auto '}bg-amber-400 text-slate-900 rounded-2xl px-5 py-3.5 font-black text-sm flex items-center gap-2 active:scale-[0.98] disabled:opacity-60`}>
            {isUploading ? <Loader2 className="animate-spin" size={18} /> : <ShoppingCart size={18} />} Adicionar
          </button>
        ) : (
          <button onClick={goNext} className={`${step > 1 ? '' : 'ml-auto '}bg-amber-400 text-slate-900 rounded-2xl px-6 py-3.5 font-black text-sm flex items-center gap-2 active:scale-[0.98]`}>
            Continuar <ChevronRight size={18} />
          </button>
        )}
      </div>
    </div>
  );
}
