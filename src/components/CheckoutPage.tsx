import React, { useState, useEffect, useRef } from 'react';
import { couponProblem, couponDiscount } from '../lib/coupon';
import { CartItem } from '../storefront/Storefront';
import { CheckoutData } from '../utils/whatsapp';
import { maskCEP, validateEmail, validateCPF } from '../utils/validation';
import { ResumoCarrinho } from './checkout/ResumoCarrinho';
import { DadosCliente } from './checkout/DadosCliente';
import { OpcoesPagamento } from './checkout/OpcoesPagamento';
import toast from 'react-hot-toast';
import { cotarFrete } from '../lib/frete';

interface CheckoutPageProps {
  cart: CartItem[];
  updateItemFile: (cartItemId: string, file: File | undefined) => void;
  updateQuantity: (cartItemId: string, delta: number) => void;
  removeFromCart: (cartItemId: string) => void;
  clearCart: () => void;
  onComplete: (data: CheckoutData) => Promise<void>;
  onBack: () => void;
}

export function CheckoutPage({ 
  cart, 
  updateItemFile, 
  updateQuantity,
  removeFromCart,
  clearCart,
  onComplete, 
  onBack 
}: CheckoutPageProps) {
  const fileInputRefs = useRef<{ [key: string]: HTMLInputElement | null }>({});
  
  const [formData, setFormData] = useState({
    email: '',
    nome: '',
    cpf: '',
    celular: '',
    cep: '',
    rua: '',
    numero: '',
    complemento: '',
    bairro: '',
    cidade: '',
    estado: ''
  });
  
  const [birthDate, setBirthDate] = useState('');
  
  const [errors, setErrors] = useState<{[key: string]: boolean}>({});
  
  const [paymentMethod, setPaymentMethod] = useState('pix');
  const [agreed, setAgreed] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [cepLoading, setCepLoading] = useState(false);
  const [calculatingShipping, setCalculatingShipping] = useState(false);
  const [shippingOptions, setShippingOptions] = useState<any[]>([]);
  const [selectedShipping, setSelectedShipping] = useState<any>(null);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // O frete dos Correios depende do que está no carrinho: se mudar item ou quantidade, cota de novo
  const assinaturaCarrinho = cart.map(c => `${c.id}x${c.quantity}`).join(',');
  const freteCotadoPara = useRef('');
  useEffect(() => {
    const cepLimpo = formData.cep.replace(/\D/g, '');
    if (!freteCotadoPara.current || freteCotadoPara.current === assinaturaCarrinho) return;
    if (cepLimpo.length !== 8 || cart.length === 0) return;
    let cancelado = false;
    setCalculatingShipping(true);
    cotarFrete(cepLimpo, cart.map(c => ({ id: String(c.id), quantity: c.quantity }))).then(reais => {
      if (cancelado) return;
      if (reais) {
        freteCotadoPara.current = assinaturaCarrinho;
        setShippingOptions(reais);
        // mantém PAC/SEDEX escolhido, só com o preço novo
        setSelectedShipping((atual: any) => reais.find(o => o.id === atual?.id) || reais[0]);
        toast('Frete atualizado para os itens do carrinho.', { icon: '🚚' });
      }
      setCalculatingShipping(false);
    });
    return () => { cancelado = true; };
  }, [assinaturaCarrinho]);

  const handleCepChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const rawValue = e.target.value;
    const masked = maskCEP(rawValue);
    
    setFormData(prev => ({ ...prev, cep: masked }));
    if (errors.cep) setErrors(prev => ({ ...prev, cep: false }));

    if (masked.length === 9) {
      const cepClean = masked.replace('-', '');
      setCepLoading(true);
      
      try {
        const response = await fetch(`https://viacep.com.br/ws/${cepClean}/json/`);
        const data = await response.json();
        
        if (!data.erro) {
          setFormData(prev => ({
            ...prev,
            rua: data.logradouro || '',
            bairro: data.bairro || '',
            cidade: data.localidade || '',
            estado: data.uf || ''
          }));
          
          setCalculatingShipping(true);
          // Primeiro tenta o frete real dos Correios; se falhar, usa a tabela fixa abaixo
          setTimeout(async () => {
            try {
              const reais = await cotarFrete(cepClean, cart.map(c => ({ id: String(c.id), quantity: c.quantity })));
              if (reais) {
                freteCotadoPara.current = assinaturaCarrinho;
                setShippingOptions(reais);
                setSelectedShipping(reais[0]);
                setCalculatingShipping(false);
                return;
              }
              const shipJson: any = await fetch('/api/store?a=shipping').then(r => r.json()).catch(() => ({}));
              let options = [
                { id: 'pac', name: 'Correios PAC', days: 7, price: 15.90 },
                { id: 'sedex', name: 'Correios Sedex', days: 3, price: 29.90 }
              ];
              if (shipJson?.shipping) {
                const s = shipJson.shipping;
                if (s.options && Array.isArray(s.options)) {
                  options = s.options.map((opt: any, idx: number) => ({
                    id: `custom-${idx}`,
                    name: opt.name || 'Frete',
                    days: opt.days || 5,
                    price: opt.price || 0
                  }));
                }
              }
              setShippingOptions(options);
              if (options.length > 0) {
                setSelectedShipping(options[0]);
              }
            } catch (err) {
               console.error("Error fetching shipping:", err);
            }
            setCalculatingShipping(false);
          }, 1000);
          
        } else {
          setErrors(prev => ({ ...prev, cep: true }));
          toast.error('CEP não encontrado');
        }
      } catch (err) {
        console.error('Erro ao buscar CEP:', err);
        toast.error('Não foi possível verificar o CEP');
      } finally {
        setCepLoading(false);
      }
    } else {
      setShippingOptions([]);
      setSelectedShipping(null);
    }
  };

  const cartTotal = cart.reduce((acc, item) => acc + item.price * item.quantity, 0);

  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<any>(null);

  const handleApplyCoupon = async () => {
    if (!couponCode.trim()) return;
    try {
      const resp = await fetch('/api/store?a=coupon&code=' + encodeURIComponent(couponCode.trim()));
      const cj: any = await resp.json().catch(() => ({}));
      if (!cj.coupon) {
        toast.error('Cupom inválido ou não encontrado.');
        return;
      }

      const c = cj.coupon;
      const problem = couponProblem(c, cartTotal);
      if (problem) {
        toast.error(problem);
        return;
      }

      setAppliedCoupon(c);
      toast.success('Cupom aplicado com sucesso!');
    } catch (e) {
      toast.error('Erro ao verificar cupom.');
    }
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
    setCouponCode('');
  };

  if (cart.length === 0) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <h2 className="text-2xl font-bold text-gray-800 mb-4">Seu carrinho está vazio</h2>
        <button 
          onClick={onBack}
          className="bg-[var(--color-primary)] text-white px-8 py-3 rounded-md font-bold hover:brightness-90 transition-all shadow-lg"
        >
          Continuar Comprando
        </button>
      </div>
    );
  }

  const cartTotalWithDiscount = appliedCoupon
    ? Math.max(0, cartTotal - couponDiscount(appliedCoupon, cartTotal))
    : cartTotal;

  // Same rule as the order saved in Storefront.tsx: 10% off on PIX, after the coupon, before shipping.
  const pixDiscount = paymentMethod === 'pix' ? cartTotalWithDiscount * 0.10 : 0;
  const shippingPrice = selectedShipping?.price || 0;
  const finalTotal = cartTotalWithDiscount - pixDiscount + shippingPrice;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    const newErrors: {[key: string]: boolean} = {};
    if (!validateEmail(formData.email)) newErrors.email = true;
    
    if (formData.celular.replace(/\D/g, '').length < 10) newErrors.celular = true;
    if (birthDate && birthDate.replace(/\D/g, '').length !== 8) newErrors.birthDate = true;
    
    if (formData.cep.replace(/\D/g, '').length !== 8) newErrors.cep = true;
    if (!formData.numero.trim()) newErrors.numero = true;
    if (!formData.cpf || formData.cpf.replace(/\D/g, '').length !== 11) newErrors.cpf = true;

    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      toast.error('Por favor, corrija os campos destacados em vermelho (e-mail, celular, etc).');
      return;
    }
    
    if (!agreed) {
      toast.error('Você precisa concordar com os termos de Política de Privacidade.');
      return;
    }
    
    setIsSubmitting(true);
    
    const formElement = e.target as HTMLFormElement;
    const tipo = ((formElement.elements.namedItem('tipo') as RadioNodeList)?.[0] as HTMLInputElement)?.checked ? 'Pessoa Física' : 'Pessoa Jurídica';
    const genderSelect = formElement.querySelector('select');
    const gender = genderSelect && genderSelect.value !== '- Selecione -' ? genderSelect.value : '';

    try {
      await onComplete({
        email: formData.email,
        type: tipo || 'Pessoa Física',
        name: formData.nome,
        cpf: formData.cpf,
        gender: gender,
        birthDate: birthDate,
        phone: formData.celular,
        cep: formData.cep,
        street: formData.rua,
        number: formData.numero,
        complement: formData.complemento,
        neighborhood: formData.bairro,
        city: formData.cidade,
        state: formData.estado,
        paymentMethod: paymentMethod,
        shippingOption: selectedShipping,
        shippingCost: selectedShipping?.price || 0,
        coupon: appliedCoupon ? appliedCoupon.code : undefined,
        couponId: appliedCoupon ? appliedCoupon.id : undefined,
        couponDiscount: cartTotal - cartTotalWithDiscount
      });
    } catch (error) {
      console.error('Erro ao finalizar pedido:', error);
      toast.error('Ocorreu um erro ao processar o seu pedido. Tente novamente.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="max-w-[1000px] mx-auto px-4 py-8">
      <button onClick={onBack} className="text-gray-500 hover:text-gray-900 font-medium mb-6 flex items-center gap-2">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>
        Continuar comprando
      </button>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-[1fr_350px] gap-6 items-start">
        <div className="flex flex-col gap-6">
          <ResumoCarrinho 
            cart={cart} 
            fileInputRefs={fileInputRefs} 
            updateItemFile={updateItemFile} 
            updateQuantity={updateQuantity}
            removeFromCart={removeFromCart}
            onClearCart={clearCart}
          />

          <DadosCliente 
            formData={formData} 
            setFormData={setFormData}
            errors={errors} 
            setErrors={setErrors}
            birthDate={birthDate} 
            setBirthDate={setBirthDate}
            handleCepChange={handleCepChange}
            cepLoading={cepLoading}
            selectedShipping={selectedShipping}
            setSelectedShipping={setSelectedShipping}
            shippingOptions={shippingOptions}
            calculatingShipping={calculatingShipping}
          />
        </div>

        <div className="flex flex-col gap-6">
          <div className="bg-white border border-gray-200 rounded shadow-sm p-5 h-fit flex flex-col">
            <h2 className="font-bold text-gray-800 text-base mb-4 flex items-center gap-2 border-b border-gray-100 pb-2">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"></path><line x1="7" y1="7" x2="7.01" y2="7"></line></svg>
              Cupom de Desconto
            </h2>
            {!appliedCoupon ? (
              <div className="flex gap-2">
                <input 
                  type="text" 
                  placeholder="Código do cupom" 
                  value={couponCode}
                  onChange={e => setCouponCode(e.target.value.toUpperCase())}
                  className="w-full bg-gray-50 border border-gray-200 rounded p-3 text-sm focus:border-[#5ba324] outline-none uppercase"
                />
                <button 
                  type="button" 
                  onClick={handleApplyCoupon}
                  className="bg-gray-800 text-white px-4 rounded font-bold text-sm hover:bg-gray-700"
                >
                  Aplicar
                </button>
              </div>
            ) : (
              <div className="bg-green-50 border border-green-200 rounded p-3 flex justify-between items-center">
                <div>
                  <span className="text-green-800 font-bold text-sm">{appliedCoupon.code}</span>
                  <div className="text-green-600 text-xs mt-0.5">
                    {appliedCoupon.type === 'percentage' ? `${appliedCoupon.value}% de desconto` : `R$ ${appliedCoupon.value.toFixed(2).replace('.', ',')} de desconto`}
                  </div>
                </div>
                <button type="button" onClick={removeCoupon} className="text-red-500 text-xs hover:underline">Remover</button>
              </div>
            )}
            
            <div className="mt-4 pt-4 border-t border-gray-100">
              <div className="flex justify-between text-sm text-gray-600 mb-1">
                <span>Subtotal</span>
                <span>R$ {cartTotal.toFixed(2).replace('.', ',')}</span>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between text-sm text-green-600 font-medium mb-1">
                  <span>Desconto ({appliedCoupon.code})</span>
                  <span>- R$ {(cartTotal - cartTotalWithDiscount).toFixed(2).replace('.', ',')}</span>
                </div>
              )}
              {pixDiscount > 0 && (
                <div className="flex justify-between text-sm text-green-600 font-medium mb-1">
                  <span>Desconto PIX (10%)</span>
                  <span>- R$ {pixDiscount.toFixed(2).replace('.', ',')}</span>
                </div>
              )}
              {selectedShipping ? (
                <div className="flex justify-between text-sm text-gray-600 mb-1">
                  <span>Frete ({selectedShipping.name})</span>
                  <span>{selectedShipping.price === 0 ? 'Grátis' : `R$ ${selectedShipping.price.toFixed(2).replace('.', ',')}`}</span>
                </div>
              ) : (
                <div className="flex justify-between text-sm text-gray-400 mb-1">
                  <span>Frete</span>
                  <span>Informe o CEP</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-gray-800 text-lg mt-2">
                <span>Total</span>
                <span>R$ {finalTotal.toFixed(2).replace('.', ',')}</span>
              </div>
            </div>
          </div>

          <OpcoesPagamento 
            paymentMethod={paymentMethod}
            setPaymentMethod={setPaymentMethod}
            agreed={agreed}
            setAgreed={setAgreed}
            isSubmitting={isSubmitting}
          />
        </div>
      </form>
    </div>
  );
}
