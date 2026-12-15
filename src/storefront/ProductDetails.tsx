import { convertGoogleDriveUrl, smallImageUrl } from '../lib/urlUtils';
import { cotarFrete } from '../lib/frete';
import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Product, formatPrice } from '../data/products';
import { Star, ChevronLeft, ChevronRight, Share2, Heart, Video, MessageCircle } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useProducts } from '../context/ProductContext';
import { getPersonalization } from '../utils/productType';
import { ProductCarousel } from '../components/ProductCarousel';

interface ProductDetailsProps {
  product: Product;
  onBack: () => void;
  onAddToCart: (product: Product, selectedColor?: string, selectedSize?: string, customData?: { text?: string, music?: string, image?: string }) => void;
}


const formatDescription = (desc: string) => {
  if (!desc) return '';
  // Se já tiver HTML, renderiza direto
  if (desc.includes('<p>') || desc.includes('<br>')) return desc;
  
  // Formatação inteligente para textos longos (quebra de linha em marcadores)
  return desc
    .replace(/ ✨ /g, '<br/><br/><span class="inline-block">✨</span> ')
    .replace(/ • /g, '<br/><span class="inline-block mt-1">•</span> ')
    .replace(/(Especificações|Cuidados|Muito mais do que uma caneca|Por que escolher)/g, '<br/><br/><strong class="text-gray-900 text-xl block mb-2">$1</strong>');
};

const ProductBannerCarousel = ({ banners }: { banners: any[] }) => {

  const [currentIndex, setCurrentIndex] = useState(0); const navigate = useNavigate();

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentIndex((prev) => (prev + 1) % banners.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length]);

  if (!banners.length) return null;

  return (
    <div className="w-full mt-8 mb-4 max-w-[1200px] mx-auto px-4">
      <div className="relative w-full h-[150px] md:h-[250px] rounded-2xl overflow-hidden group shadow-sm">
        {banners.map((item, idx) => {
          const imgSrc = typeof item === 'string' ? item : item?.image;
          const link = typeof item === 'string' ? '' : item?.link;
          
          const imgEl = (
            <img               src={smallImageUrl(imgSrc, 1200)}
              alt={`Banner ${idx + 1}`}
              className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ${
                idx === currentIndex ? 'opacity-100' : 'opacity-0'
              }`}
            referrerPolicy="no-referrer" />
          );
          
          return (
            <div key={idx} className={`absolute inset-0 w-full h-full transition-opacity duration-1000 ${idx === currentIndex ? 'z-20 opacity-100 pointer-events-auto' : 'z-0 opacity-0 pointer-events-none'}`}>
              {imgEl}
              {link && (
                <a 
                  href={link} 
                  onClick={(e) => {
                    try {
                      const url = new URL(link, window.location.origin);
                      // Navigate inside SPA if it's same origin or the production domain
                      if (url.hostname === window.location.hostname || url.hostname.includes('inkys.com.br')) {
                        e.preventDefault();
                        if (url.search) {
                          // This is going to the storefront with category or view params
                          navigate('/' + url.search + url.hash);
                        } else {
                          navigate(url.pathname + url.search + url.hash);
                        }
                      }
                    } catch (err) {
                      if (link.startsWith('/') || link.startsWith('?')) {
                        e.preventDefault();
                        navigate(link.startsWith('?') ? '/' + link : link);
                      }
                    }
                  }}
                  target={link.startsWith('http') && !link.includes('inkys.com.br') && !link.includes(window.location.hostname) ? '_blank' : '_self'}
                  className="absolute inset-0 z-30 block w-full h-full cursor-pointer"
                  aria-label={`Banner ${idx + 1}`}
                />
              )}
            </div>
          );
        })}
        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex gap-2 z-30">
          {banners.map((_, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentIndex(idx)}
              className={`w-2.5 h-2.5 rounded-full transition-all ${
                idx === currentIndex ? 'bg-white w-8' : 'bg-white/50 hover:bg-white/80'
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};

export function ProductDetails({ product: baseProduct, onBack, onAddToCart }: ProductDetailsProps) {
  const { settings } = useSettings();
  const { products } = useProducts();
  // Título e descrição próprios da página do produto (aparecem na aba e ao compartilhar/Google).
  useEffect(() => {
    const prevTitle = document.title;
    const meta = document.querySelector('meta[name="description"]');
    const prevDesc = meta?.getAttribute('content') || '';
    document.title = `${baseProduct.name} | Inkys`;
    const plain = String(baseProduct.description || '').replace(/<[^>]+>/g, ' ').replace(/s+/g, ' ').trim().slice(0, 155);
    if (meta && plain) meta.setAttribute('content', plain);
    return () => {
      document.title = prevTitle;
      if (meta) meta.setAttribute('content', prevDesc);
    };
  }, [baseProduct.id, baseProduct.name]);

  const [selectedColor, setSelectedColor] = useState<string | undefined>(baseProduct.colors?.[0]?.name);
  const [selectedSize, setSelectedSize] = useState<string | undefined>(baseProduct.sizes?.[0]);
  // Cores e tamanhos podem somar um valor ao preço do produto.
  const variantExtra = (baseProduct.colors?.find(c => c.name === selectedColor)?.extra || 0) + ((selectedSize && baseProduct.sizeExtras?.[selectedSize]) || 0);
  const product: Product = variantExtra
    ? { ...baseProduct, price: baseProduct.price + variantExtra, compareAtPrice: baseProduct.compareAtPrice ? baseProduct.compareAtPrice + variantExtra : baseProduct.compareAtPrice }
    : baseProduct;
  const rawImages = Array.from(new Set([product.image, ...(product.gallery || [])].filter(Boolean)));
  const images = rawImages.length > 0 ? rawImages : ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=2070&auto=format&fit=crop'];
  
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  const nextImage = () => {
    setCurrentImageIndex((prev) => (prev + 1) % images.length);
  };

  const prevImage = () => {
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length);
  };

  // Só avaliações reais cadastradas no produto; sem padrão inventado.
  const rating = Number(product.rating) || 0;
  const reviews = Number(product.reviews) || 0;
  const pixDiscount = product.pixDiscount !== undefined ? product.pixDiscount : (settings.pixDiscount !== undefined ? settings.pixDiscount : 0.10);
  const pixPrice = product.price * (1 - pixDiscount);
  const installments = product.installments !== undefined ? product.installments : (settings.installments || 2);
  const installmentPrice = product.price / installments;

  
  const pz = getPersonalization(product);
  const isPersonalized = pz.enabled;
  const [sendLater, setSendLater] = useState(false);
  const [customText, setCustomText] = useState('');
  const [customMusic, setCustomMusic] = useState('');
  const [customImage, setCustomImage] = useState<string | null>(null);
  const [imageWarning, setImageWarning] = useState('');
  const [personalizationError, setPersonalizationError] = useState('');
  // Mobile: show a fixed buy bar while the main buy button is off screen.
  const buyButtonRef = useRef<HTMLButtonElement>(null);
  const [showStickyBuy, setShowStickyBuy] = useState(false);
  useEffect(() => {
    const el = buyButtonRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => setShowStickyBuy(!entry.isIntersecting), { threshold: 0 });
    observer.observe(el);
    return () => observer.disconnect();
  }, [product.id]);

  const lowerName = (product.name || '').toLowerCase();
  const needsPhoto = pz.photo;
  const needsMusic = pz.music;
  // Number only the steps that are shown (1, 2, 3 without gaps).
  const stepPhoto = 1;
  const stepMusic = needsPhoto ? 2 : 1;
  const stepText = 1 + (needsPhoto ? 1 : 0) + (needsMusic ? 1 : 0);
  void lowerName;

  // Mug print area is 204 x 97 mm; below ~1200 px wide the photo starts to look blurry.
  const MIN_PHOTO_WIDTH = 1200;

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setPersonalizationError('');
      setImageWarning('');
      if (!file.type.startsWith('image/')) {
        setPersonalizationError('Envie uma foto (JPG ou PNG).');
        return;
      }
      if (file.size > 15 * 1024 * 1024) {
        setPersonalizationError('A foto é muito grande (máximo 15 MB).');
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        const dataUrl = event.target?.result as string;
        setCustomImage(dataUrl);
        const img = new Image();
        img.onload = () => {
          if (Math.max(img.naturalWidth, img.naturalHeight) < MIN_PHOTO_WIDTH) {
            setImageWarning('Esta foto é pequena e pode ficar borrada na caneca. Se puder, envie a foto original (não use print nem foto recebida pelo WhatsApp).');
          }
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    }
  };

  const handleWhatsapp = () => {
    const message = encodeURIComponent(`Olá! Gostaria de tirar uma dúvida sobre o produto ${product.name}.`);
    const number = settings.whatsappNumber;
    window.open(`https://wa.me/${number}?text=${message}`, '_blank');
  };

  const [isWishlisted, setIsWishlisted] = useState(false);

  const isSoldOut = product.stock !== undefined && product.stock <= 0;

  const handleBuy = () => {
    if (isSoldOut) return;
    if (isPersonalized) {
      if (needsPhoto && !customImage && !sendLater) {
        setPersonalizationError('Falta enviar o arquivo: toque em "Escolher arquivo" ou marque que vai enviar pelo WhatsApp.');
        document.getElementById('custom-photo')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      if (needsMusic && !customMusic) {
        setPersonalizationError('Falta o link da música do Spotify.');
        document.getElementById('custom-music')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
      setPersonalizationError('');
    }
    onAddToCart(product, selectedColor, selectedSize, isPersonalized ? { text: [customText, sendLater && !customImage ? 'Cliente vai enviar o arquivo pelo WhatsApp' : ''].filter(Boolean).join('\n'), music: customMusic, image: customImage || undefined } : undefined);
  };

  const handleShare = async () => {
    const shareUrl = `${window.location.origin}/?view=product&id=${product.id}`;
    try {
      if (navigator.share) {
        await navigator.share({
          title: product.name,
          text: `Confira ${product.name} na ${settings.storeName}!`,
          url: shareUrl,
        });
      } else {
        await navigator.clipboard.writeText(shareUrl);
        alert('Link copiado para a área de transferência!');
      }
    } catch (error) {
      console.log('Error sharing', error);
    }
  };

  const handleWishlist = () => {
    setIsWishlisted(!isWishlisted);
  };

  const [cep, setCep] = useState('');
  const [shippingLoading, setShippingLoading] = useState(false);
  const [shippingOptions, setShippingOptions] = useState<{name: string, price: number, days: number}[] | null>(null);

  const calculateShipping = async () => {
    if (!cep || cep.replace(/\D/g, '').length !== 8) {
      alert("Por favor, insira um CEP válido com 8 dígitos.");
      return;
    }
    
    setShippingLoading(true);
    try {
      const reais = await cotarFrete(cep, [{ id: String(product.id), quantity: 1 }]);
      if (reais) {
        setShippingOptions(reais.map(o => ({ name: o.name.replace('Correios ', ''), price: o.price, days: o.days })));
        return;
      }
      // sem o serviço dos Correios: usa a tabela fixa da loja
      const response = await fetch(`https://viacep.com.br/ws/${cep.replace(/\D/g, '')}/json/`);
      const data = await response.json();
      
      let pacPrice = 15.90;
      let sedexPrice = 32.50;
      
      const hasFreeShipping = settings.freeShippingThreshold !== undefined && settings.freeShippingThreshold > 0 && product.price >= settings.freeShippingThreshold;

      if (hasFreeShipping) {
        pacPrice = 0;
      } else if (settings.fixedShippingRates && data.uf && settings.fixedShippingRates[data.uf]) {
        pacPrice = settings.fixedShippingRates[data.uf];
        sedexPrice = pacPrice + 16.60;
      } else {
        // default mock if no state matches or settings not defined
        sedexPrice = pacPrice + 12.60;
      }

      setShippingOptions([
        { name: 'PAC', price: pacPrice, days: 7 },
        { name: 'SEDEX', price: sedexPrice, days: 3 }
      ]);
    } catch (error) {
      alert("Erro ao calcular o frete. Tente novamente.");
    } finally {
      setShippingLoading(false);
    }
  };

  return (
    <div className="bg-white min-h-screen pb-20">
      <div className="max-w-[1200px] mx-auto px-4 py-6">
        {/* Breadcrumb */}
        <div className="flex items-center gap-2 text-sm text-gray-500 mb-8">
          <button onClick={onBack} className="hover:text-gray-900 transition-colors">Início</button>
          <span>›</span>
          <span className="text-gray-900">{product.category}</span>
        </div>

        <div className="flex flex-col md:flex-row gap-12 items-start">
          {/* Gallery */}
          <div className="w-full md:w-[60%] flex flex-col-reverse md:flex-row gap-4 md:sticky md:top-6">
            {/* Thumbnails list on the left (vertical on desktop, horizontal below on mobile) */}
            {images.length > 1 && (
              <div className="flex flex-row md:flex-col gap-3 overflow-auto max-h-[85px] md:max-h-[600px] w-full md:w-20 shrink-0 justify-start pb-2 md:pb-0 scrollbar-none">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`w-16 h-16 md:w-20 md:h-20 rounded-lg border-2 overflow-hidden bg-white flex items-center justify-center p-1 transition-all shrink-0 ${
                      idx === currentImageIndex 
                        ? 'border-gray-900 shadow-sm' 
                        : 'border-gray-200 hover:border-gray-400'
                    }`}
                  >
                    <img 
                      src={smallImageUrl(img)} 
                      alt={`Thumbnail ${idx + 1}`} 
                      className="w-full h-full object-cover mix-blend-multiply" 
                      referrerPolicy="no-referrer" onError={(e) => { e.currentTarget.src = 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?q=80&w=2070&auto=format&fit=crop' }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Main Image */}
            <div className="flex-1 aspect-square relative border border-amber-100 rounded-3xl overflow-hidden bg-gray-50 flex items-center justify-center">
                  {images.length > 1 && (
                   <>
                     <button 
                       onClick={prevImage}
                       className="absolute left-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 rounded-full shadow-sm transition-colors z-10"
                     >
                       <ChevronLeft size={24} />
                     </button>
                     <button 
                       onClick={nextImage}
                       className="absolute right-4 top-1/2 -translate-y-1/2 bg-white/80 hover:bg-white text-gray-800 p-2 rounded-full shadow-sm transition-colors z-10"
                     >
                       <ChevronRight size={24} />
                     </button>
                   </>
                 )}

                 <img src={smallImageUrl(images[currentImageIndex] || undefined, 1200)} alt={product.name} className="w-full h-full object-contain mix-blend-multiply" referrerPolicy="no-referrer" />
            </div>
          </div>
          
          {/* Info */}
          <div className="w-full md:w-[40%]">
            <div className="text-gray-500 text-sm mb-1">{settings.storeName || 'inkys'}</div>
            
            {product.stock !== undefined && product.stock > 0 && product.stock <= 5 && (
              <div className="bg-red-100 text-red-600 text-xs font-bold px-3 py-1 rounded-full inline-block mb-2 animate-pulse shadow-sm">
                Corra, restam apenas {product.stock} unidades!
              </div>
            )}
            
            <h1 className="text-2xl font-normal text-gray-800 mb-2">{product.name}</h1>
            
            {product.observation && (
              <div className="w-full mb-4 bg-amber-50/60 border border-amber-100 rounded-2xl py-3 px-4 text-sm text-gray-600 shadow-sm flex items-center gap-3">
                <div className="bg-gray-200/50 p-2 rounded-full shrink-0">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-gray-500">
                    <circle cx="12" cy="12" r="10"></circle>
                    <line x1="12" y1="16" x2="12" y2="12"></line>
                    <line x1="12" y1="8" x2="12.01" y2="8"></line>
                  </svg>
                </div>
                <span>{product.observation}</span>
              </div>
            )}
            
            <div className="flex items-center justify-between border-b border-gray-100 pb-4 mb-4">
               <span className="text-xs text-gray-500">Cód: {(product.id || '').padStart(4, '0')}</span>
               {reviews > 0 && rating > 0 && (
               <div className="flex items-center gap-1">
                 {[...Array(5)].map((_, i) => (
                   <Star key={i} size={14} className={i < rating ? "fill-yellow-400 text-yellow-400" : "fill-gray-200 text-gray-200"} />
                 ))}
                 <span className="text-xs text-yellow-500 font-medium ml-1">({reviews})</span>
               </div>
               )}
            </div>

            <div className="mb-6">
              {!!product.compareAtPrice && product.compareAtPrice > product.price && (
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="text-sm sm:text-base font-medium text-gray-400 line-through decoration-gray-400">
                    De {formatPrice(product.compareAtPrice)}
                  </span>
                  <span className="bg-red-600 text-white text-xs font-black px-2 py-0.5 rounded-full uppercase tracking-wider shadow-xs">
                    {Math.round((1 - product.price / product.compareAtPrice) * 100)}% OFF
                  </span>
                </div>
              )}

              <div className="text-3xl sm:text-4xl font-bold leading-none mb-1" style={{ color: settings.buyButtonColor }}>
                {formatPrice(pixPrice)} <span className="text-sm font-normal">no pix</span>
              </div>
              
              <div className="text-sm text-gray-500 mb-2">
                (com {Math.round(pixDiscount * 100)}% de desconto no PIX)
              </div>
              
              <div className="text-sm font-bold text-gray-700 mb-1">
                ou {formatPrice(product.price)} no cartão
              </div>
              
              {settings.paymentMethods?.credit && (
                <div className="text-sm text-gray-600">
                  até <span className="font-bold">{installments}x</span> de <span className="font-bold">{formatPrice(installmentPrice)}</span> sem juros
                </div>
              )}
            </div>
            
            {/* Variations (Colors) */}
            {product.sizes && product.sizes.length > 0 && (
              <div className="mb-6 border-b border-gray-100 pb-6">
                <h3 className="text-sm font-bold text-gray-700 mb-3">Tamanho: <span className="font-normal">{selectedSize}{selectedSize && baseProduct.sizeExtras?.[selectedSize] ? ` (+${formatPrice(baseProduct.sizeExtras[selectedSize])})` : ''}</span></h3>
                <div className="flex flex-wrap gap-2">
                  {product.sizes.map(size => (
                    <button
                      key={size}
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[3rem] h-10 px-3 rounded-md border-2 text-sm font-bold transition-all ${selectedSize === size ? 'border-[var(--color-primary)] text-[var(--color-primary)] bg-purple-50' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {product.colors && product.colors.length > 0 && (
              <div className="mb-6 border-b border-gray-100 pb-6">
                <h3 className="text-sm font-bold text-gray-700 mb-3">Cor: <span className="font-normal">{selectedColor}</span></h3>
                <div className="flex gap-3">
                  {product.colors.map(color => (
                    <button
                      key={color.name}
                      onClick={() => setSelectedColor(color.name)}
                      className={`w-10 h-10 rounded-full border-2 transition-all ${selectedColor === color.name ? 'border-[var(--color-primary)] shadow-md scale-110' : 'border-gray-200 hover:scale-105'}`}
                      style={{ backgroundColor: color.hex.startsWith('linear') ? '#ffffff' : color.hex }}
                      title={color.name}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Payment methods */}
            <div className="border border-amber-100 rounded-3xl p-4 sm:p-5 mb-6 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
               {settings.paymentMethods?.credit && (
                 <>
                   <div className="flex items-center justify-between mb-4 border-b border-gray-100 pb-2">
                     <div className="flex gap-1">
                        {/* Mock payment icons */}
                        <div className="w-8 h-5 bg-blue-600 rounded text-white text-[8px] flex items-center justify-center font-bold">VISA</div>
                        <div className="w-8 h-5 bg-orange-500 rounded text-white text-[8px] flex items-center justify-center font-bold">MASTER</div>
                     </div>
                     <button className="text-sm text-gray-600 flex items-center gap-1">Parcelas <span>v</span></button>
                   </div>
                   
                   <div className="space-y-2 text-sm text-gray-600 border-b border-gray-100 pb-4 mb-4">
                      <div className="flex justify-between">
                         <span><strong>1x</strong> de {formatPrice(product.price)} sem juros</span>
                      </div>
                      <div className="flex justify-between">
                         <span><strong>2x</strong> de {formatPrice(installmentPrice)} sem juros</span>
                      </div>
                   </div>
                 </>
               )}
               
               <div className="space-y-3">
                 {settings.paymentMethods?.pix !== false && (
                   <div className="flex justify-between items-center text-sm">
                     <div className="flex items-center gap-2">
                       <div className="w-4 h-4 bg-teal-400 rounded-sm"></div> <span className="text-gray-500">PIX</span>
                     </div>
                     <span className="font-bold">{formatPrice(pixPrice)}</span>
                   </div>
                 )}
                 {settings.paymentMethods?.boleto && (
                   <div className="flex justify-between items-center text-sm">
                     <div className="flex items-center gap-2">
                       <div className="w-4 h-3 bg-gray-800"></div> <span className="text-gray-500">Boleto</span>
                     </div>
                     <span className="font-bold">{formatPrice(product.price)}</span>
                   </div>
                 )}
               </div>
            </div>

            {/* Personalization Fields */}
            {isPersonalized && (
              <div className="mb-6 p-4 border border-purple-100 bg-purple-50 rounded-xl">
                 <h3 className="text-sm font-bold text-gray-800 mb-2">Personalize o seu produto</h3>
                 {pz.note && <p className="text-xs font-semibold text-purple-900 bg-white/70 border border-purple-100 rounded-lg p-2 mb-3">{pz.note}</p>}
                 <p className="text-xs text-gray-600 mb-4">
                   {needsPhoto && needsMusic
                     ? 'Envie sua foto e a música. Nossa equipe monta a arte e envia para você aprovar no WhatsApp antes de imprimir.'
                     : needsPhoto
                       ? 'Envie sua foto. Nossa equipe monta a arte e envia para você aprovar no WhatsApp antes de imprimir.'
                       : 'Escreva o nome ou a mensagem. Nossa equipe monta a arte e envia para você aprovar no WhatsApp antes de imprimir.'}
                 </p>

                 <div className="space-y-4">
                   {/* Image Upload */}
                   {needsPhoto ? (
                     <div>
                       <label htmlFor="custom-photo" className="block text-xs font-bold text-gray-700 mb-1">{stepPhoto}. Envie a foto ou o arquivo da arte</label>
                       <input
                         id="custom-photo"
                         type="file"
                         accept="image/jpeg,image/png,image/webp,image/heic,image/*"
                         onChange={handleImageUpload}
                         className="block w-full text-xs text-gray-500 file:mr-4 file:py-2 file:px-4 file:rounded-md file:border-0 file:text-xs file:font-semibold file:bg-purple-600 file:text-white hover:file:bg-purple-700 transition-colors"
                       />
                       <p className="text-[11px] text-gray-500 mt-1">Dica: use a foto original da câmera, bem iluminada. JPG ou PNG, até 15 MB.</p>
                       {customImage && (
                         <div className="mt-2 flex items-center gap-3">
                           <div className="relative w-20 h-20 rounded-md overflow-hidden border border-gray-200 bg-white">
                             <img src={convertGoogleDriveUrl(customImage)} alt="Foto enviada" className="w-full h-full object-cover" referrerPolicy="no-referrer" />
                           </div>
                           <span className="text-xs text-green-700 font-semibold">✓ Foto recebida</span>
                         </div>
                       )}
                       <label className="mt-2 flex items-start gap-2 text-xs text-gray-700 cursor-pointer">
                         <input type="checkbox" checked={sendLater} onChange={(e) => { setSendLater(e.target.checked); setPersonalizationError(''); }} className="mt-0.5 accent-purple-600" />
                         <span>Prefiro enviar o arquivo depois, pelo WhatsApp (PDF, AI, CDR ou foto grande)</span>
                       </label>
                       {imageWarning && (
                         <p role="alert" className="mt-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded p-2">⚠️ {imageWarning}</p>
                       )}
                     </div>
                   ) : null}

                   {/* Music Link */}
                   {needsMusic ? (
                     <div>
                       <label htmlFor="custom-music" className="block text-xs font-bold text-gray-700 mb-1">{stepMusic}. Link da Música no Spotify (obrigatório)</label>
                       <input
                         id="custom-music"
                         type="url"
                         placeholder="Ex: https://open.spotify.com/track/..."
                         value={customMusic}
                         onChange={(e) => setCustomMusic(e.target.value)}
                         className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                       />
                     </div>
                   ) : null}

                   {/* Custom Text */}
                   {pz.text && <div>
                     <label htmlFor="custom-text" className="block text-xs font-bold text-gray-700 mb-1">{stepText}. Mensagem ou Nome (opcional)</label>
                     <input
                       id="custom-text"
                       type="text"
                       placeholder="Máximo 50 caracteres"
                       maxLength={50}
                       value={customText}
                       onChange={(e) => setCustomText(e.target.value)}
                       className="w-full border border-gray-200 rounded-xl px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-300"
                     />
                   </div>}

                   <button type="button" onClick={() => { const m = encodeURIComponent(`Olá! Quero personalizar o produto ${product.name}. Posso enviar o arquivo por aqui?`); window.open(`https://wa.me/${(settings.whatsappNumber || '').replace(/\D/g, '')}?text=${m}`, '_blank'); }} className="inline-flex items-center gap-2 text-xs font-bold text-green-700 hover:underline">
                     <MessageCircle size={14} /> Falar com a gente no WhatsApp
                   </button>

                   {personalizationError && (
                     <p role="alert" className="text-xs text-red-700 bg-red-50 border border-red-200 rounded p-2 font-semibold">{personalizationError}</p>
                   )}
                 </div>
              </div>
            )}

            <div className="flex flex-col gap-3 w-full mb-6">
              <button
                ref={buyButtonRef}
                onClick={handleBuy}
                disabled={product.stock !== undefined && product.stock <= 0}
                className={`w-full text-white py-4 rounded-full font-bold text-xl shadow-md transition-all ${product.stock !== undefined && product.stock <= 0 ? 'opacity-50 cursor-not-allowed' : 'hover:brightness-110'}`}
                style={{ backgroundColor: product.stock !== undefined && product.stock <= 0 ? '#9CA3AF' : settings.buyButtonColor }}
              >
                {product.stock !== undefined && product.stock <= 0 ? 'Esgotado' : (isPersonalized ? 'Comprar e Personalizar' : 'Comprar')}
              </button>
            </div>
            
            <div className="flex gap-6 justify-center text-sm text-gray-500 border-b border-gray-100 pb-6 mb-6">
               <button onClick={handleShare} className="flex items-center gap-2 hover:text-gray-800 transition-colors">
                 <Share2 size={16}/> Compartilhar
               </button>
               <button onClick={handleWishlist} className={`flex items-center gap-2 transition-colors ${isWishlisted ? 'text-red-500 hover:text-red-600' : 'hover:text-gray-800'}`}>
                 <Heart size={16} className={isWishlisted ? 'fill-current' : ''} /> {isWishlisted ? 'Na lista de desejos' : 'Adicionar aos desejos'}
               </button>
            </div>

            {/* Calculate shipping */}
            <div>
               <label className="block text-sm text-gray-700 mb-2">Calcule o frete</label>
               <div className="flex gap-2 mb-4">
                 <input 
                   type="text" 
                   value={cep}
                   onChange={e => {
                     let value = e.target.value.replace(/\D/g, '');
                     if (value.length > 5) value = value.replace(/^(\d{5})(\d)/, '$1-$2');
                     setCep(value);
                   }}
                   maxLength={9}
                   placeholder="CEP" 
                   className="flex-1 border border-gray-300 rounded px-3 py-2 text-sm focus:outline-none focus:border-purple-400" 
                 />
                 <button 
                   onClick={calculateShipping}
                   disabled={shippingLoading}
                   className="border border-gray-300 rounded px-6 py-2 text-sm font-bold text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                 >
                   {shippingLoading ? 'Calculando...' : 'Calcular'}
                 </button>
               </div>
               
               {shippingOptions && (
                 <div className="border border-amber-100 rounded-2xl overflow-hidden">
                   {shippingOptions.map((option, idx) => (
                     <div key={idx} className={`flex justify-between items-center p-3 text-sm ${idx !== shippingOptions.length -1 ? 'border-b border-gray-100' : ''}`}>
                       <div>
                         <span className="font-bold block text-gray-800">{option.name}</span>
                         <span className="text-gray-500 text-xs">Até {option.days} dias úteis</span>
                       </div>
                       <span className="font-bold text-gray-900">{formatPrice(option.price)}</span>
                     </div>
                   ))}
                 </div>
               )}
            </div>
          </div>
        </div>
      </div>
      
      {/* Banner Carousel */}
      {settings?.productBanners && settings.productBanners.length > 0 && <ProductBannerCarousel banners={settings.productBanners} />}
      
      {/* Description */}
      {product.description && (
        <div className="py-16 bg-white border-t border-gray-100 mt-12 relative overflow-hidden">
           {/* Decorative background elements */}
           <div className="absolute top-0 left-0 w-full h-full overflow-hidden pointer-events-none">
             <div className="absolute -top-24 -right-24 w-96 h-96 bg-purple-50 rounded-full mix-blend-multiply filter blur-3xl opacity-50"></div>
             <div className="absolute top-1/2 -left-24 w-72 h-72 bg-pink-50 rounded-full mix-blend-multiply filter blur-3xl opacity-50"></div>
           </div>

           <div className="max-w-[1200px] mx-auto px-4 relative z-10">
              <div className="flex items-center justify-center gap-4 mb-10">
                <div className="w-16 h-[2px] bg-gradient-to-r from-transparent to-[#111827]/40"></div>
                <h2 className="text-3xl md:text-4xl font-bold text-[#111827] tracking-tight text-center">Descrição do Produto</h2>
                <div className="w-16 h-[2px] bg-gradient-to-l from-transparent to-[#111827]/40"></div>
              </div>

              <div className="bg-white/80 backdrop-blur-sm p-8 md:p-12 rounded-3xl shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-purple-100/50">
                <div 
                  className="text-left space-y-4 text-[16px] md:text-lg text-gray-700 leading-relaxed whitespace-pre-wrap font-medium"
                  dangerouslySetInnerHTML={{ __html: formatDescription(product.description) }}
                />
              </div>
           </div>
        </div>
      )}
      
      {/* Reviews (só aparece com avaliações reais) */}
      {reviews > 0 && rating > 0 && (
      <div className="py-16 bg-white">
         <div className="max-w-6xl mx-auto px-4 text-center">
            <h2 className="text-3xl font-bold text-[#111827] mb-8">Avaliações dos consumidores</h2>
            <div className="flex justify-center items-center gap-12">
               <div className="text-center">
                 <div className="text-6xl font-bold text-gray-900 leading-none">5<span className="text-3xl text-gray-500 font-normal">/5</span></div>
                 <div className="text-sm text-gray-400 mt-2 mb-2">Baseado em {reviews} avaliações</div>
                 <div className="flex justify-center">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} size={24} className="fill-yellow-400 text-yellow-400" />
                    ))}
                 </div>
               </div>
               
               <div className="flex-1 max-w-[300px]">
                 <div className="text-right text-sm font-bold mb-2">Nota geral</div>
                 {[...Array(5)].map((_, i) => {
                   const stars = 5 - i;
                   const count = stars === 5 ? reviews : 0;
                   return (
                     <div key={stars} className="flex items-center gap-2 mb-1 text-sm text-gray-500">
                       <span className="w-3">{stars}</span>
                       <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                         <div className="h-full bg-yellow-400" style={{ width: `${(count/reviews)*100}%` }}></div>
                       </div>
                       <span className="w-6 text-right">({count})</span>
                     </div>
                   );
                 })}
               </div>
            </div>
         </div>
      </div>
      )}

      {/* Related Products */}
      <div className="py-16 bg-gray-50 border-t border-gray-100">
         <div className="max-w-[1400px] mx-auto px-4">
            <h2 className="text-2xl font-bold text-gray-800 mb-8 text-center">Você também pode gostar</h2>
            <ProductCarousel 
              onAddToCart={onAddToCart} products={products.filter(p => p.id !== product.id && p.category === product.category).slice(0, 10)} 
            />
         </div>
      </div>

      {/* Mobile fixed buy bar: appears once the main buy button scrolls out of view */}
      {showStickyBuy && !isSoldOut && (
        <div className="md:hidden fixed bottom-0 inset-x-0 z-40 bg-white border-t border-gray-200 shadow-[0_-4px_12px_rgba(0,0,0,0.08)] px-4 py-3 flex items-center gap-3" style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}>
          <div className="flex flex-col leading-tight min-w-0">
            <span className="text-lg font-bold text-gray-900">{formatPrice(pixPrice)}</span>
            <span className="text-[11px] text-gray-500">no PIX · ou {formatPrice(product.price)}</span>
          </div>
          <button
            onClick={handleBuy}
            className="flex-1 text-white py-3 rounded font-bold text-base hover:brightness-110"
            style={{ backgroundColor: settings.buyButtonColor }}
          >
            {isPersonalized ? 'Comprar e Personalizar' : 'Comprar'}
          </button>
        </div>
      )}
    </div>
  );
}
