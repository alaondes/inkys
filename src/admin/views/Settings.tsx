import { useSearchParams } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import toast from 'react-hot-toast';
import { CreditCard, Smartphone, Banknote, Save, MessageCircle, Plus, Trash2, Upload, Layout, Palette, Store, Truck, Shield, ShoppingCart, Image, Settings as SettingsIcon, Link, Sparkles, Type, Calculator, Percent, DollarSign, HelpCircle, CheckCircle2, TrendingUp, Package, Receipt, Building2, Zap, Home, Users, PieChart, Megaphone, Laptop , ArrowUp, ArrowDown } from 'lucide-react';
import { convertGoogleDriveUrl } from '../../lib/urlUtils';
import { useSettings } from '../../context/SettingsContext';
import { useProducts } from '../../context/ProductContext';
import { BannersTab } from '../components/BannersTab';
import { CompanyTab } from '../components/CompanyTab';
import { BackupPanel } from '../components/BackupPanel';
import { auth } from '../../lib/banco';
import { EmailAuthProvider, reauthenticateWithCredential, updatePassword } from '../../lib/auth';
import { calculateSuggestedPrice, defaultPricingRules, PricingRulesConfig } from '../../lib/pricingUtils';



export function AdminSettings() {
  const { settings, updateSettings } = useSettings();
  const { products, setProducts } = useProducts();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'loja';
  const setActiveTab = (tab: string) => setSearchParams({ tab });
  
  const [primaryColor, setPrimaryColor] = useState(settings.primaryColor);
  const [newPassword, setNewPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [pricingRules, setPricingRules] = useState<PricingRulesConfig>({
    taxRatePct: settings.pricingRules?.taxRatePct ?? 6,
    gatewayFeePct: settings.pricingRules?.gatewayFeePct ?? 4,
    fixedCostPct: settings.pricingRules?.fixedCostPct ?? 10,
    desiredProfitPct: settings.pricingRules?.desiredProfitPct ?? 20,
    commissionPct: settings.pricingRules?.commissionPct ?? 0,
    pixFeeRatePct: settings.pricingRules?.pixFeeRatePct ?? 0.99,
    defaultPackagingCost: settings.pricingRules?.defaultPackagingCost ?? 2.00,
    defaultShippingInCost: settings.pricingRules?.defaultShippingInCost ?? 0.00,
    useCalculatedFixedCost: settings.pricingRules?.useCalculatedFixedCost ?? false,
    rentCostMonthly: settings.pricingRules?.rentCostMonthly ?? 1200,
    utilitiesCostMonthly: settings.pricingRules?.utilitiesCostMonthly ?? 400,
    salariesCostMonthly: settings.pricingRules?.salariesCostMonthly ?? 3000,
    marketingCostMonthly: settings.pricingRules?.marketingCostMonthly ?? 500,
    softwareAccountingCostMonthly: settings.pricingRules?.softwareAccountingCostMonthly ?? 300,
    otherFixedCostsMonthly: settings.pricingRules?.otherFixedCostsMonthly ?? 100,
    estimatedMonthlyRevenue: settings.pricingRules?.estimatedMonthlyRevenue ?? 50000,
  });
  const [simCost, setSimCost] = useState<number>(20);
  
  const [logoUrl, setLogoUrl] = useState(settings.logoUrl);
  const [faviconUrl, setFaviconUrl] = useState(settings.faviconUrl || '');
  const [whatsappNumber, setWhatsappNumber] = useState(settings.whatsappNumber);
  const [adminEmail, setAdminEmail] = useState(settings.adminEmail || '');
  const [paymentMethods, setPaymentMethods] = useState(settings.paymentMethods);
  
  const [footerSettings, setFooterSettings] = useState({
    footerBgColor: settings.footerBgColor || '#111827',
    footerTextColor: settings.footerTextColor || '#9ca3af',
    footerHeadingColor: settings.footerHeadingColor || '#ffffff',
    footerLogoUrl: settings.footerLogoUrl || '',
    footerDescription: settings.footerDescription || 'Especializados em produtos criativos e personalizados. Transforme suas ideias em presentes inesquecíveis.',
  });
  
  const [storefrontSettings, setStorefrontSettings] = useState({
    topBarColor: settings.topBarColor || '#d64c71',
    headerColor: settings.headerColor || '#8b3887',
    headerTextColor: settings.headerTextColor || '#ffffff',
    headerHoverTextColor: settings.headerHoverTextColor || '#ffffff',
    adminButtonBgColor: settings.adminButtonBgColor || 'rgba(255, 255, 255, 0.15)',
    adminButtonTextColor: settings.adminButtonTextColor || '#ffffff',
    adminButtonBgColorHover: settings.adminButtonBgColorHover || 'rgba(255, 255, 255, 0.25)',
    navBarColor: settings.navBarColor || 'transparent',
    navBarTextColor: settings.navBarTextColor || '#000000',
    siteBackgroundColor: settings.siteBackgroundColor || '#f9fafb',
    customButtonBgColor: settings.customButtonBgColor || '#facc15',
    customButtonTextColor: settings.customButtonTextColor || '#713f12',
    buyButtonColor: settings.buyButtonColor || '#5ba324',
    showClearCartButton: settings.showClearCartButton ?? true,
    
    productBanners: settings.productBanners || [],
    heroBanners: settings.heroBanners || [],
    
    promoBanner1TitleHtml: settings.promoBanner1TitleHtml ?? '',
    promoBanner1SubtitleHtml: settings.promoBanner1SubtitleHtml ?? '',
    promoBanner1ButtonText: settings.promoBanner1ButtonText ?? 'COMPRAR',
    promoBanner1ColorStart: settings.promoBanner1ColorStart ?? '#4a8bf5',
    promoBanner1ColorEnd: settings.promoBanner1ColorEnd ?? '#68abfa',
    promoBanner1Link: settings.promoBanner1Link ?? '?category=Música',
    
    promoBanner2TitleHtml: settings.promoBanner2TitleHtml ?? '',
    promoBanner2SubtitleHtml: settings.promoBanner2SubtitleHtml ?? '',
    promoBanner2ButtonText: settings.promoBanner2ButtonText ?? 'COMPRAR',
    promoBanner2ColorStart: settings.promoBanner2ColorStart ?? '#b861ff',
    promoBanner2ColorEnd: settings.promoBanner2ColorEnd ?? '#c37aff',
    promoBanner2Link: settings.promoBanner2Link ?? '?category=Canecas',
    
    storeName: settings.storeName || 'inkys',
    productRating: settings.productRating || 5,
    productReviews: settings.productReviews || 5,
    pixDiscount: settings.pixDiscount !== undefined ? settings.pixDiscount : 0.10,
    installments: settings.installments || 2,
    
    customPageTitle: settings.customPageTitle,
    customPageDescription: settings.customPageDescription,
    customPageGuideText: settings.customPageGuideText,
    customPageGuideImage: settings.customPageGuideImage,
    customProducts: settings.customProducts,
  });

  const [shippingSettings, setShippingSettings] = useState({
    freeShippingThreshold: settings.freeShippingThreshold,
    fixedShippingRates: settings.fixedShippingRates || { 'SP': 15.90, 'RJ': 20.00 }
  });

  const [storeFeatures, setStoreFeatures] = useState(settings.storeFeatures || []);
  const [customMenuLabels, setCustomMenuLabels] = useState<Record<string, string>>(settings.customMenuLabels || {});
  const [menuOrder, setMenuOrder] = useState<Record<string, string[]>>(settings.menuOrder || {});
  const [posCustomItemLabel, setPosCustomItemLabel] = useState(settings.posCustomItemLabel || "Personalizáveis");
  const [toastMessage, setToastMessage] = useState<{message: string, type: 'success' | 'error'} | null>(null);

  useEffect(() => {
    setPrimaryColor(settings.primaryColor);
    setLogoUrl(settings.logoUrl);
    setFaviconUrl(settings.faviconUrl || '');
    setWhatsappNumber(settings.whatsappNumber);
    setPaymentMethods(settings.paymentMethods);
    setStoreFeatures(settings.storeFeatures || []);
    setCustomMenuLabels(settings.customMenuLabels || {});
    setMenuOrder(settings.menuOrder || {});
    setPosCustomItemLabel(settings.posCustomItemLabel || "Personalizáveis");
    setStorefrontSettings(prev => ({
      ...prev,
      topBarColor: settings.topBarColor || prev.topBarColor,
      headerColor: settings.headerColor || prev.headerColor,
      headerTextColor: settings.headerTextColor || prev.headerTextColor,
      headerHoverTextColor: settings.headerHoverTextColor || prev.headerHoverTextColor,
      adminButtonBgColor: settings.adminButtonBgColor || prev.adminButtonBgColor,
      adminButtonTextColor: settings.adminButtonTextColor || prev.adminButtonTextColor,
      adminButtonBgColorHover: settings.adminButtonBgColorHover || prev.adminButtonBgColorHover,
      navBarColor: settings.navBarColor || prev.navBarColor,
      navBarTextColor: settings.navBarTextColor || prev.navBarTextColor,
      siteBackgroundColor: settings.siteBackgroundColor || prev.siteBackgroundColor,
      customButtonBgColor: settings.customButtonBgColor || prev.customButtonBgColor,
      customButtonTextColor: settings.customButtonTextColor || prev.customButtonTextColor,
      buyButtonColor: settings.buyButtonColor || prev.buyButtonColor,
      showClearCartButton: settings.showClearCartButton ?? prev.showClearCartButton,
      productBanners: settings.productBanners || prev.productBanners,
      heroBanners: settings.heroBanners || prev.heroBanners,
      promoBanner1TitleHtml: settings.promoBanner1TitleHtml ?? prev.promoBanner1TitleHtml,
      promoBanner1SubtitleHtml: settings.promoBanner1SubtitleHtml ?? prev.promoBanner1SubtitleHtml,
      promoBanner1ButtonText: settings.promoBanner1ButtonText ?? prev.promoBanner1ButtonText,
      promoBanner1ColorStart: settings.promoBanner1ColorStart ?? prev.promoBanner1ColorStart,
      promoBanner1ColorEnd: settings.promoBanner1ColorEnd ?? prev.promoBanner1ColorEnd,
      promoBanner1Link: settings.promoBanner1Link ?? prev.promoBanner1Link,
      promoBanner2TitleHtml: settings.promoBanner2TitleHtml ?? prev.promoBanner2TitleHtml,
      promoBanner2SubtitleHtml: settings.promoBanner2SubtitleHtml ?? prev.promoBanner2SubtitleHtml,
      promoBanner2ButtonText: settings.promoBanner2ButtonText ?? prev.promoBanner2ButtonText,
      promoBanner2ColorStart: settings.promoBanner2ColorStart ?? prev.promoBanner2ColorStart,
      promoBanner2ColorEnd: settings.promoBanner2ColorEnd ?? prev.promoBanner2ColorEnd,
      promoBanner2Link: settings.promoBanner2Link ?? prev.promoBanner2Link,
      storeName: settings.storeName || prev.storeName,
      productRating: settings.productRating || prev.productRating,
      productReviews: settings.productReviews || prev.productReviews,
      pixDiscount: settings.pixDiscount !== undefined ? settings.pixDiscount : prev.pixDiscount,
      installments: settings.installments || prev.installments,
      customPageTitle: settings.customPageTitle ?? prev.customPageTitle,
      customPageDescription: settings.customPageDescription ?? prev.customPageDescription,
      customPageGuideText: settings.customPageGuideText ?? prev.customPageGuideText,
      customPageGuideImage: settings.customPageGuideImage ?? prev.customPageGuideImage,
      customProducts: settings.customProducts ?? prev.customProducts,
    }));
    if (settings.pricingRules) {
      setPricingRules({
        taxRatePct: settings.pricingRules.taxRatePct ?? 6,
        gatewayFeePct: settings.pricingRules.gatewayFeePct ?? 4,
        fixedCostPct: settings.pricingRules.fixedCostPct ?? 10,
        desiredProfitPct: settings.pricingRules.desiredProfitPct ?? 20,
        commissionPct: settings.pricingRules.commissionPct ?? 0,
        pixFeeRatePct: settings.pricingRules.pixFeeRatePct ?? 0.99,
        defaultPackagingCost: settings.pricingRules.defaultPackagingCost ?? 2.00,
        defaultShippingInCost: settings.pricingRules.defaultShippingInCost ?? 0.00,
        useCalculatedFixedCost: true,
        rentCostMonthly: settings.pricingRules.rentCostMonthly ?? 1200,
        utilitiesCostMonthly: settings.pricingRules.utilitiesCostMonthly ?? 400,
        salariesCostMonthly: settings.pricingRules.salariesCostMonthly ?? 3000,
        marketingCostMonthly: settings.pricingRules.marketingCostMonthly ?? 500,
        softwareAccountingCostMonthly: settings.pricingRules.softwareAccountingCostMonthly ?? 300,
        otherFixedCostsMonthly: settings.pricingRules.otherFixedCostsMonthly ?? 100,
        estimatedMonthlyRevenue: settings.pricingRules.estimatedMonthlyRevenue ?? 50000,
      });
    }
  }, [settings]);

  const showToast = (message: string, type: 'success' | 'error' = 'success') => {
    setToastMessage({ message, type });
    setTimeout(() => setToastMessage(null), 3000);
  };

  const resizeImage = (file: File, maxWidth: number, maxHeight: number): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = (event) => {
        const img = new window.Image();
        img.onload = () => {
          const canvas = document.createElement('canvas');
          let width = img.width;
          let height = img.height;
          if (width > height) {
            if (width > maxWidth) {
              height *= maxWidth / width;
              width = maxWidth;
            }
          } else {
            if (height > maxHeight) {
              width *= maxHeight / height;
              height = maxHeight;
            }
          }
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext('2d');
          ctx?.drawImage(img, 0, 0, width, height);
          let outputType = file.type;
          if (!['image/jpeg', 'image/png', 'image/webp'].includes(outputType)) {
            outputType = 'image/png';
          }
          resolve(canvas.toDataURL('image/webp', 0.7));
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = event.target?.result as string;
      };
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  };

  const handleSaveStoreDetails = (e: React.FormEvent) => {
    e.preventDefault();
    const sanitizedWhatsapp = whatsappNumber?.replace(/\D/g, '') || '';
    updateSettings({ 
       logoUrl, 
       faviconUrl,
       storeName: storefrontSettings.storeName,
       whatsappNumber: sanitizedWhatsapp,
       adminEmail
    });
    showToast('Dados da loja salvos com sucesso!');
  };

  const handleSaveStorefront = () => {
    updateSettings({
      ...storefrontSettings,
      storeFeatures: storeFeatures
    });
    showToast('Aparência atualizada com sucesso!');
  };

  const handleSaveFooter = () => {
    updateSettings(footerSettings);
    showToast('Rodapé atualizado com sucesso!');
  };

  const handleSavePaymentMethods = () => {
    updateSettings({ paymentMethods, pixDiscount: storefrontSettings.pixDiscount, installments: storefrontSettings.installments });
    showToast('Métodos de pagamento atualizados com sucesso!');
  };

  const handleSaveShipping = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings({
      freeShippingThreshold: shippingSettings.freeShippingThreshold,
      fixedShippingRates: shippingSettings.fixedShippingRates
    });
    showToast('Configurações de frete salvas!');
  };

  const handleMenuLabelChange = (key: string, value: string) => {
    setCustomMenuLabels(prev => ({
      ...prev,
      [key]: value
    }));
  };

  const handleSaveMenuLabels = () => {
    updateSettings({ customMenuLabels, posCustomItemLabel, menuOrder });
    showToast('Nomes dos menus atualizados com sucesso!');
  };

  
  const handleMoveMenu = (groupId: string, itemPath: string, direction: 'up' | 'down') => {
    setMenuOrder(prev => {
      const order = prev[groupId] || (
        [
          { id: 'vendas', items: ['/admin/pos', '/admin/quotes', '/admin/orders', '/admin/coupons'] },
          { id: 'producao', items: ['/admin/production', '/admin/products', '/admin/avulsos', '/admin/custom-products'] },
          { id: 'gestao', items: ['/admin/customers', '/admin/hr', '/admin/users'] },
          { id: 'financeiro', items: ['/admin', '/admin/financial', '/admin/accounting', '/admin/documents', '/admin/settings'] }
        ].find(g => g.id === groupId)?.items || []
      );
      
      const newOrder = [...order];
      const index = newOrder.indexOf(itemPath);
      if (index === -1) return prev;
      
      if (direction === 'up' && index > 0) {
        newOrder[index] = newOrder[index - 1];
        newOrder[index - 1] = itemPath;
      } else if (direction === 'down' && index < newOrder.length - 1) {
        newOrder[index] = newOrder[index + 1];
        newOrder[index + 1] = itemPath;
      }
      
      return { ...prev, [groupId]: newOrder };
    });
  };

  const handleResetMenuLabels = () => {
    setCustomMenuLabels({});
    updateSettings({ customMenuLabels: {}, posCustomItemLabel: "Personalizáveis", menuOrder: {} });
    setMenuOrder({});
    setPosCustomItemLabel("Personalizáveis");
    showToast('Nomes dos menus restaurados para o padrão!');
  };

  const handleSavePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    const user = auth.currentUser;
    if (!user || !user.email) { showToast('Entre novamente para trocar a senha.', 'error'); return; }
    if (newPassword.length < 8) { showToast('A nova senha deve ter pelo menos 8 caracteres.', 'error'); return; }
    if (newPassword !== confirmPassword) { showToast('A confirmação não confere com a nova senha.', 'error'); return; }
    try {
      await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, currentPassword));
      await updatePassword(user, newPassword);
      setCurrentPassword(''); setNewPassword(''); setConfirmPassword('');
      showToast('Senha atualizada com sucesso!');
    } catch (err: any) {
      showToast(err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password' ? 'A senha atual está incorreta.' : 'Não foi possível trocar a senha: ' + (err?.message || 'erro'), 'error');
    }
  };

  const handleSaveTheme = () => {
    document.documentElement.style.setProperty('--admin-primary-color', primaryColor);
    updateSettings({ primaryColor });
    showToast('Tema atualizado com sucesso!');
  };

  const applyPricingRulesToAllProductsAutomatically = async (rules: PricingRulesConfig) => {
    if (!products || products.length === 0) return 0;
    let updatedCount = 0;
    const updatedProducts = products.map(p => {
      if (p.costPrice !== undefined && p.costPrice > 0) {
        const calc = calculateSuggestedPrice(p.costPrice, rules, p.packagingCost);
        if (calc.suggestedPrice > 0) {
          const newPrice = Math.round(calc.suggestedPrice * 100) / 100;
          if (newPrice !== p.price) {
            updatedCount++;
            return {
              ...p,
              price: newPrice
            };
          }
        }
      }
      return p;
    });

    if (updatedCount > 0) {
      await setProducts(updatedProducts);
    }
    return updatedCount;
  };

  const handlePricingRuleChange = async (field: keyof PricingRulesConfig, value: number) => {
    const updated = {
      ...pricingRules,
      [field]: value,
      useCalculatedFixedCost: true
    };
    setPricingRules(updated);
    updateSettings({ pricingRules: updated });
    applyPricingRulesToAllProductsAutomatically(updated).catch(console.error);
  };

  const handleSavePricingRules = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const updated = { ...pricingRules, useCalculatedFixedCost: true };
    const loadToast = toast.loading('Salvando regras e recalculando preços de todos os produtos...');
    try {
      await updateSettings({ pricingRules: updated });
      const count = await applyPricingRulesToAllProductsAutomatically(updated);
      toast.success(
        count > 0 
          ? `Regras salvas e preços de ${count} produtos atualizados automaticamente!` 
          : 'Regras de precificação salvas com sucesso!', 
        { id: loadToast }
      );
      showToast('Despesas fixas e regras salvas com sucesso!');
    } catch (err) {
      console.error(err);
      toast.error('Erro ao salvar no banco.', { id: loadToast });
    }
  };

  return (
    <div className="flex flex-col lg:flex-row gap-8 max-w-6xl w-full mx-auto animate-in fade-in duration-500">
      
      {/* Sidebar Navigation */}
      <div className="hidden">
        <h2 className="text-2xl font-bold uppercase tracking-widest mb-6 px-2 text-gray-800">Configurações</h2>
        
        <button 
          onClick={() => setActiveTab('loja')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'loja' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Store size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Loja & Marca</span>
        </button>

        <button 
          onClick={() => setActiveTab('vitrine')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'vitrine' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Layout size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Aparência</span>
        </button>

        <button 
          onClick={() => setActiveTab('banners')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'banners' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Image size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Banners (Carrossel)</span>
        </button>

        <button 
          onClick={() => setActiveTab('menu')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'menu' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Type size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Personalizar Menus</span>
        </button>

        <button 
          onClick={() => setActiveTab('seguranca')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'seguranca' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Shield size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Segurança</span>
        </button>

        <button 
          onClick={() => setActiveTab('footer')}
          className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all ${activeTab === 'footer' ? 'bg-blue-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-100'}`}
        >
          <Layout size={20} />
          <span className="font-bold text-sm uppercase tracking-wider">Rodapé</span>
        </button>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 space-y-8 bg-white border border-gray-100 p-6 md:p-8 rounded-3xl shadow-sm min-h-[600px]">

        {/* Abas do grupo: o menu lateral tem só 3 entradas de Configurações; o resto fica aqui em cima. */}
        {(() => {
          const grupo = ['loja', 'vitrine', 'banners', 'footer'].includes(activeTab)
            ? [['loja', 'Loja & Marca'], ['vitrine', 'Aparência'], ['banners', 'Banners (Carrossel)'], ['footer', 'Rodapé']]
            : ['seguranca', 'menu'].includes(activeTab)
              ? [['seguranca', 'Segurança'], ['menu', 'Personalizar Menus']]
              : [];
          if (grupo.length === 0) return null;
          return (
            <div className="flex flex-wrap gap-2 -mt-2" role="tablist">
              {grupo.map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={activeTab === id}
                  onClick={() => setActiveTab(id)}
                  className={`px-4 py-2 rounded-full text-sm font-bold border transition-colors ${activeTab === id ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'}`}
                >
                  {label}
                </button>
              ))}
            </div>
          );
        })()}

        {activeTab === 'loja' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Loja & Marca</h3>
              <p className="text-gray-500 text-sm">Informações gerais, logotipo e contatos da sua loja.</p>
            </div>
            
            <form onSubmit={handleSaveStoreDetails} className="space-y-6">
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Nome da Loja</label>
                  <input 
                    type="text" 
                    value={storefrontSettings.storeName} 
                    onChange={e => setStorefrontSettings({...storefrontSettings, storeName: e.target.value})}
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none"
                  />
                </div>
                <div className="space-y-2">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Logotipo</label>
                  <div className="flex items-center gap-4">
                    {logoUrl ? (
                      <div className="w-24 h-24 rounded-xl border border-gray-200 overflow-hidden bg-white flex items-center justify-center p-2">
                        <img src={convertGoogleDriveUrl(logoUrl || undefined)} alt="Logo" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      </div>
                    ) : (
                      <div className="w-24 h-24 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400">
                        <Image size={24} />
                      </div>
                    )}
                    <div className="flex-1 space-y-3">
                      <label className="flex items-center justify-center gap-2 w-full bg-gray-100 px-4 py-2 rounded-lg font-medium text-sm cursor-pointer hover:bg-gray-200 transition-colors">
                        <Upload size={16} />
                        Escolher Imagem
                        <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              const res = await resizeImage(file, 800, 800);
                              setLogoUrl(res);
                            } catch (error) { console.error("Upload error:", error); toast.error("Erro ao fazer upload da imagem"); }
                          }
                        }} />
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <Link size={14} className="text-gray-400" />
                        </div>
                        <input
                          type="text"
                          placeholder="Ou cole a URL..."
                          value={logoUrl?.startsWith('data:') ? '' : logoUrl}
                          onChange={(e) => setLogoUrl(e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:border-[var(--color-primary)] outline-none"
                        />
                      </div>
                      <p className="text-xs text-gray-500 text-center">Recomendado: PNG transparente, 800x800px</p>
                    </div>
                  </div>
                </div>
                <div className="space-y-2 pt-4 border-t border-gray-100">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Favicon (Ícone da Aba)</label>
                  <div className="flex items-center gap-4">
                    {faviconUrl ? (
                      <div className="w-12 h-12 rounded-xl border border-gray-200 overflow-hidden bg-white flex items-center justify-center p-2">
                        <img src={convertGoogleDriveUrl(faviconUrl || undefined)} alt="Favicon" className="w-full h-full object-contain" referrerPolicy="no-referrer" />
                      </div>
                    ) : (
                      <div className="w-12 h-12 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400">
                        <Image size={16} />
                      </div>
                    )}
                    <div className="flex-1 space-y-3">
                      <label className="flex items-center justify-center gap-2 w-full bg-gray-100 px-4 py-2 rounded-lg font-medium text-sm cursor-pointer hover:bg-gray-200 transition-colors">
                        <Upload size={16} />
                        Escolher Favicon
                        <input type="file" className="hidden" accept="image/*" onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            try {
                              const res = await resizeImage(file, 128, 128);
                              setFaviconUrl(res);
                            } catch (error) { console.error("Upload error:", error); toast.error("Erro ao fazer upload da imagem"); }
                          }
                        }} />
                      </label>
                      <div className="relative">
                        <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                          <Link size={14} className="text-gray-400" />
                        </div>
                        <input
                          type="text"
                          placeholder="Ou cole a URL..."
                          value={faviconUrl?.startsWith('data:') ? '' : faviconUrl}
                          onChange={(e) => setFaviconUrl(e.target.value)}
                          className="w-full bg-white border border-gray-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:border-[var(--color-primary)] outline-none"
                        />
                      </div>
                      <p className="text-xs text-gray-500 text-center">Recomendado: Ícone quadrado pequeno (PNG/ICO)</p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2 pt-4 border-t border-gray-100">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">E-mail para Receber Pedidos</label>
                  <input 
                    type="email" 
                    value={adminEmail} 
                    onChange={e => setAdminEmail(e.target.value)}
                    placeholder="Ex: seuemail@gmail.com"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none"
                  />
                  <p className="text-xs text-gray-400 ml-1">E-mail que receberá a cópia dos pedidos efetuados.</p>
                </div>

                <div className="space-y-2 pt-4 border-t border-gray-100">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Número do WhatsApp</label>
                  <input 
                    type="text" 
                    value={whatsappNumber} 
                    onChange={e => setWhatsappNumber(e.target.value)}
                    placeholder="Ex: 11999999999"
                    className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none"
                  />
                </div>
              </div>
              <button type="submit" className="flex items-center justify-center gap-2 w-full sm:w-auto bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all">
                <Save size={18} /> Salvar Dados da Loja
              </button>
            </form>

            <hr className="border-gray-100" />
            
            <div className="space-y-4">
              <div className="space-y-1">
                <h4 className="text-sm font-bold uppercase tracking-widest text-gray-900">Cor Principal do Admin</h4>
                <p className="text-xs text-gray-500">Altere a cor principal utilizada neste painel administrativo.</p>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="color"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0"
                />
                <input
                  type="text"
                  value={primaryColor}
                  onChange={(e) => setPrimaryColor(e.target.value)}
                  className="w-32 bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono"
                />
                <button onClick={handleSaveTheme} className="flex items-center gap-2 bg-gray-900 text-white px-4 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:bg-black transition-colors">
                  Atualizar
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'empresa' && <CompanyTab />}

        {activeTab === 'banners' && (
          <BannersTab
            storefrontSettings={storefrontSettings}
            setStorefrontSettings={setStorefrontSettings}
            handleSaveStorefront={handleSaveStorefront}
            resizeImage={resizeImage}
            showToast={showToast}
          />
        )}

        {activeTab === 'vitrine' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Aparência da Vitrine</h3>
              <p className="text-gray-500 text-sm">Configure as cores e estilos visuais do seu site.</p>
            </div>
            

            <div className="grid sm:grid-cols-2 gap-6 p-6 border border-gray-100 rounded-xl bg-gray-50/50">
              <h4 className="col-span-full text-sm font-bold uppercase tracking-widest text-gray-700">Cores Globais do Site</h4>
              
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor da Barra de Topo</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.topBarColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, topBarColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.topBarColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, topBarColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>
              
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Cabeçalho</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.headerColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.headerColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Texto do Cabeçalho</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.headerTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerTextColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.headerTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerTextColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Texto ao Passar o Mouse (Hover) no Cabeçalho</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.headerHoverTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerHoverTextColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.headerHoverTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, headerHoverTextColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor de Fundo do Botão do Admin</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.adminButtonBgColor?.startsWith('rgba') ? '#ffffff' : storefrontSettings.adminButtonBgColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonBgColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.adminButtonBgColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonBgColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Texto do Botão do Admin</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.adminButtonTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonTextColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.adminButtonTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonTextColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor de Fundo do Botão do Admin (Hover)</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.adminButtonBgColorHover?.startsWith('rgba') ? '#ffffff' : storefrontSettings.adminButtonBgColorHover} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonBgColorHover: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.adminButtonBgColorHover} onChange={(e) => setStorefrontSettings({...storefrontSettings, adminButtonBgColorHover: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor de Fundo do Site</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.siteBackgroundColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, siteBackgroundColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.siteBackgroundColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, siteBackgroundColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Fundo do Menu (Categorias)</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.navBarColor !== 'transparent' ? storefrontSettings.navBarColor : '#ffffff'} onChange={(e) => setStorefrontSettings({...storefrontSettings, navBarColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.navBarColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, navBarColor: e.target.value})} placeholder="Ex: #facc15 ou transparent" className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Texto do Menu (Categorias)</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.navBarTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, navBarTextColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.navBarTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, navBarTextColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>
              
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Botão Comprar</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.buyButtonColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, buyButtonColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.buyButtonColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, buyButtonColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1 col-span-full">
                <label className="flex items-center gap-3 p-4 bg-white border border-gray-200 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors">
                  <input 
                    type="checkbox" 
                    checked={storefrontSettings.showClearCartButton} 
                    onChange={(e) => setStorefrontSettings({...storefrontSettings, showClearCartButton: e.target.checked})}
                    className="w-5 h-5 text-[var(--color-primary)] border-gray-300 rounded focus:ring-[var(--color-primary)]"
                  />
                  <div className="flex flex-col">
                    <span className="text-sm font-bold text-gray-900">Exibir botão "Limpar Carrinho"</span>
                    <span className="text-xs text-gray-500">Permite que o cliente esvazie o carrinho de uma só vez.</span>
                  </div>
                </label>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor de Fundo do Botão Personalizados</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.customButtonBgColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, customButtonBgColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.customButtonBgColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, customButtonBgColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor do Texto do Botão Personalizados</label>
                <div className="flex items-center gap-3">
                  <input type="color" value={storefrontSettings.customButtonTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, customButtonTextColor: e.target.value})} className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0" />
                  <input type="text" value={storefrontSettings.customButtonTextColor} onChange={(e) => setStorefrontSettings({...storefrontSettings, customButtonTextColor: e.target.value})} className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono" />
                </div>
              </div>
            </div>

            <div className="p-6 border border-gray-100 rounded-xl bg-gray-50/50 space-y-6">
              <div>
                <h4 className="text-sm font-bold uppercase tracking-widest text-gray-700 mb-1">Banners Promocionais</h4>
                <p className="text-xs text-gray-500">Configure as duas caixas de promoção na página inicial. Para ocultar um banner promocional, deixe o título correspondente em branco.</p>
              </div>

              {/* Promo Banner 1 */}
              <div className="space-y-4 p-4 border border-gray-200 bg-white rounded-lg">
                <h5 className="text-xs font-bold uppercase text-gray-600">Banner Promocional 1</h5>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Título (Aceita HTML, ex: CANECAS COM SUA&lt;br/&gt;MÚSICA FAVORITA!)</label>
                    <input type="text" value={storefrontSettings.promoBanner1TitleHtml} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1TitleHtml: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" placeholder="Deixe em branco para ocultar este banner" />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Subtítulo (Aceita HTML)</label>
                    <input type="text" value={storefrontSettings.promoBanner1SubtitleHtml} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1SubtitleHtml: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Texto do Botão</label>
                    <input type="text" value={storefrontSettings.promoBanner1ButtonText} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1ButtonText: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Link do Botão/Banner</label>
                    <input type="text" value={storefrontSettings.promoBanner1Link} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1Link: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" placeholder="Ex: ?category=Música" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor Inicial</label>
                      <div className="flex gap-1.5">
                        <input type="color" value={storefrontSettings.promoBanner1ColorStart} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1ColorStart: e.target.value})} className="w-8 h-8 rounded cursor-pointer border-0 p-0 shrink-0" />
                        <input type="text" value={storefrontSettings.promoBanner1ColorStart} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1ColorStart: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-1.5 text-xs outline-none font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor Final</label>
                      <div className="flex gap-1.5">
                        <input type="color" value={storefrontSettings.promoBanner1ColorEnd} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1ColorEnd: e.target.value})} className="w-8 h-8 rounded cursor-pointer border-0 p-0 shrink-0" />
                        <input type="text" value={storefrontSettings.promoBanner1ColorEnd} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner1ColorEnd: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-1.5 text-xs outline-none font-mono" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Promo Banner 2 */}
              <div className="space-y-4 p-4 border border-gray-200 bg-white rounded-lg">
                <h5 className="text-xs font-bold uppercase text-gray-600">Banner Promocional 2</h5>
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Título (Aceita HTML, ex: CANECAS COM SUA&lt;br/&gt;FOTO PREFERIDA!)</label>
                    <input type="text" value={storefrontSettings.promoBanner2TitleHtml} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2TitleHtml: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" placeholder="Deixe em branco para ocultar este banner" />
                  </div>
                  <div className="space-y-1 sm:col-span-2">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Subtítulo (Aceita HTML)</label>
                    <input type="text" value={storefrontSettings.promoBanner2SubtitleHtml} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2SubtitleHtml: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Texto do Botão</label>
                    <input type="text" value={storefrontSettings.promoBanner2ButtonText} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2ButtonText: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Link do Botão/Banner</label>
                    <input type="text" value={storefrontSettings.promoBanner2Link} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2Link: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-2.5 text-sm focus:border-[var(--color-primary)] outline-none" placeholder="Ex: ?category=Canecas" />
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:col-span-2">
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor Inicial</label>
                      <div className="flex gap-1.5">
                        <input type="color" value={storefrontSettings.promoBanner2ColorStart} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2ColorStart: e.target.value})} className="w-8 h-8 rounded cursor-pointer border-0 p-0 shrink-0" />
                        <input type="text" value={storefrontSettings.promoBanner2ColorStart} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2ColorStart: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-1.5 text-xs outline-none font-mono" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor Final</label>
                      <div className="flex gap-1.5">
                        <input type="color" value={storefrontSettings.promoBanner2ColorEnd} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2ColorEnd: e.target.value})} className="w-8 h-8 rounded cursor-pointer border-0 p-0 shrink-0" />
                        <input type="text" value={storefrontSettings.promoBanner2ColorEnd} onChange={(e) => setStorefrontSettings({...storefrontSettings, promoBanner2ColorEnd: e.target.value})} className="w-full bg-gray-50 border border-gray-200 rounded-lg p-1.5 text-xs outline-none font-mono" />
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <div className="p-6 border border-gray-100 rounded-xl bg-gray-50/50 space-y-6">
              <div>
                <h4 className="text-sm font-bold uppercase tracking-widest text-gray-700 mb-1">Destaques / Diferenciais da Loja</h4>
                <p className="text-xs text-gray-500">Configure as faixas informativas (até 4) que aparecem abaixo do carrossel principal. Desmarque uma faixa para ocultá-la do site.</p>
              </div>

              <div className="grid sm:grid-cols-2 gap-4">
                {storeFeatures.map((feature: any, idx: number) => (
                  <div key={feature.id || idx} className="p-4 bg-white border border-gray-200 rounded-lg space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-gray-500 uppercase">Faixa #{idx + 1}</span>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={feature.enabled}
                          onChange={(e) => {
                            const newFeatures = [...storeFeatures];
                            newFeatures[idx] = { ...newFeatures[idx], enabled: e.target.checked };
                            setStoreFeatures(newFeatures);
                          }}
                          className="w-4 h-4 text-[var(--color-primary)] border-gray-300 rounded focus:ring-[var(--color-primary)]"
                        />
                        <span className="text-xs font-semibold text-gray-700">Ativo</span>
                      </label>
                    </div>

                    <div className="space-y-2">
                      <div className="space-y-0.5">
                        <label className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Título</label>
                        <input
                          type="text"
                          value={feature.title}
                          onChange={(e) => {
                            const newFeatures = [...storeFeatures];
                            newFeatures[idx] = { ...newFeatures[idx], title: e.target.value };
                            setStoreFeatures(newFeatures);
                          }}
                          className="w-full bg-gray-50 border border-gray-200 rounded p-2 text-xs focus:border-[var(--color-primary)] outline-none"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Subtítulo</label>
                        <input
                          type="text"
                          value={feature.subtitle}
                          onChange={(e) => {
                            const newFeatures = [...storeFeatures];
                            newFeatures[idx] = { ...newFeatures[idx], subtitle: e.target.value };
                            setStoreFeatures(newFeatures);
                          }}
                          className="w-full bg-gray-50 border border-gray-200 rounded p-2 text-xs focus:border-[var(--color-primary)] outline-none"
                        />
                      </div>

                      <div className="space-y-0.5">
                        <label className="text-[9px] uppercase tracking-wider text-gray-400 font-bold">Ícone</label>
                        <select
                          value={feature.icon}
                          onChange={(e) => {
                            const newFeatures = [...storeFeatures];
                            newFeatures[idx] = { ...newFeatures[idx], icon: e.target.value };
                            setStoreFeatures(newFeatures);
                          }}
                          className="w-full bg-gray-50 border border-gray-200 rounded p-2 text-xs focus:border-[var(--color-primary)] outline-none"
                        >
                          <option value="Truck">Caminhão (Entrega)</option>
                          <option value="CreditCard">Cartão de Crédito</option>
                          <option value="Zap">Raio (PIX/Rápido)</option>
                          <option value="ShieldCheck">Escudo (Segurança)</option>
                          <option value="User">Usuário</option>
                          <option value="MessageCircle">Mensagem (Suporte)</option>
                          <option value="ShoppingCart">Carrinho</option>
                        </select>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-6 border border-gray-100 rounded-xl bg-gray-50/50 space-y-4">
              <h4 className="text-sm font-bold uppercase tracking-widest text-gray-700">Avaliações Simuladas (Mock)</h4>
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Estrelas (1 a 5)</label>
                  <input type="number" step="0.1" min="1" max="5" value={storefrontSettings.productRating} onChange={(e) => setStorefrontSettings({...storefrontSettings, productRating: parseFloat(e.target.value) || 5})} className="w-full bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Quantidade de Avaliações</label>
                  <input type="number" step="1" min="0" value={storefrontSettings.productReviews} onChange={(e) => setStorefrontSettings({...storefrontSettings, productReviews: parseInt(e.target.value) || 0})} className="w-full bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                </div>
              </div>
            </div>

            <button onClick={handleSaveStorefront} className="flex items-center justify-center gap-2 w-full sm:w-auto bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all">
              <Save size={18} /> Salvar Aparência
            </button>
          </div>
        )}



        {activeTab === 'seguranca' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Segurança</h3>
              <p className="text-gray-500 text-sm">Altere a senha de acesso ao painel de administração.</p>
            </div>
            
            <form onSubmit={handleSavePassword} className="space-y-4 max-w-sm">
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Sua senha de hoje</label>
                <input type="password" required value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} placeholder="A senha que você usa agora" className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
                <p className="text-xs text-gray-400 ml-1">Esqueceu? Saia e use "Esqueci minha senha" na tela de login.</p>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Nova Senha</label>
                <input 
                  type="password" 
                  required
                  value={newPassword} 
                  onChange={e => setNewPassword(e.target.value)}
                  placeholder="Pelo menos 8 caracteres"
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Confirmar Nova Senha</label>
                <input type="password" required value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} placeholder="Digite a nova senha novamente" className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none" />
              </div>
              <button type="submit" className="flex items-center justify-center gap-2 w-full bg-blue-600 text-white px-4 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all">
                <Shield size={18} /> Atualizar Senha
              </button>
            </form>

            <BackupPanel />
          </div>
        )}

        {activeTab === 'footer' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div>
              <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Aparência do Rodapé</h3>
              <p className="text-gray-500 text-sm">Configure o logotipo, textos e cores exibidos no rodapé do site.</p>
            </div>
            
            <div className="space-y-6 max-w-xl">
              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Logotipo do Rodapé</label>
                <p className="text-xs text-gray-400 mb-2">Se vazio, usará o logotipo principal da loja.</p>
                <div className="flex items-center gap-4">
                  {footerSettings.footerLogoUrl ? (
                    <div className="w-24 h-24 rounded-xl border border-gray-200 overflow-hidden bg-white flex items-center justify-center p-2 relative group">
                      <img src={convertGoogleDriveUrl(footerSettings.footerLogoUrl)} alt="Logo Rodapé" className="max-w-full max-h-full object-contain" referrerPolicy="no-referrer" />
                      <button 
                        onClick={() => setFooterSettings({ ...footerSettings, footerLogoUrl: '' })}
                        className="absolute inset-0 bg-black/50 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                      >
                        <Trash2 size={24} />
                      </button>
                    </div>
                  ) : (
                    <div className="w-24 h-24 rounded-xl border border-dashed border-gray-300 bg-gray-50 flex items-center justify-center text-gray-400">
                      <Image size={32} />
                    </div>
                  )}
                  <div className="flex-1 space-y-3">
                    <label className="flex items-center justify-center gap-2 w-full bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-3 rounded-lg font-bold text-sm uppercase tracking-wider cursor-pointer transition-colors">
                      <Upload size={18} /> {footerSettings.footerLogoUrl ? 'Trocar Logo' : 'Enviar Logo'}
                      <input 
                        type="file" 
                        accept="image/*" 
                        className="hidden" 
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          
                          if (file.size > 200 * 1024) {
                            toast.error('A imagem deve ter no máximo 200KB.');
                            return;
                          }
                          
                          const resized = await resizeImage(file, 200, 200);
setFooterSettings({ ...footerSettings, footerLogoUrl: resized });
                        }}
                      />
                    </label>
                    <div className="relative">
                      <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                        <Link size={14} className="text-gray-400" />
                      </div>
                      <input
                        type="text"
                        placeholder="Ou cole a URL da imagem..."
                        value={footerSettings.footerLogoUrl.startsWith('data:') ? '' : footerSettings.footerLogoUrl}
                        onChange={(e) => setFooterSettings({ ...footerSettings, footerLogoUrl: convertGoogleDriveUrl(e.target.value) })}
                        className="w-full bg-white border border-gray-200 rounded-lg py-2 pl-9 pr-3 text-sm focus:border-[var(--color-primary)] outline-none"
                      />
                    </div>
                    <p className="text-xs text-gray-400 mt-2 text-center">Tamanho recomendado: 200x200px (Máx: 200KB para upload)</p>
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Descrição</label>
                <textarea 
                  value={footerSettings.footerDescription} 
                  onChange={e => setFooterSettings({...footerSettings, footerDescription: e.target.value})}
                  rows={3}
                  className="w-full bg-gray-50 border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none resize-none"
                  placeholder="Especializados em produtos criativos..."
                />
              </div>

              <div className="grid sm:grid-cols-2 gap-6 p-6 border border-gray-100 rounded-xl bg-gray-50/50">
                <h4 className="col-span-full text-sm font-bold uppercase tracking-widest text-gray-700">Cores do Rodapé</h4>
                
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor de Fundo</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="color" 
                      value={footerSettings.footerBgColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerBgColor: e.target.value})}
                      className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={footerSettings.footerBgColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerBgColor: e.target.value})}
                      className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono uppercase"
                    />
                  </div>
                </div>
                
                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor dos Textos Gerais</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="color" 
                      value={footerSettings.footerTextColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerTextColor: e.target.value})}
                      className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={footerSettings.footerTextColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerTextColor: e.target.value})}
                      className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono uppercase"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase tracking-wider text-gray-500 font-bold ml-1">Cor dos Títulos (H3)</label>
                  <div className="flex items-center gap-3">
                    <input 
                      type="color" 
                      value={footerSettings.footerHeadingColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerHeadingColor: e.target.value})}
                      className="w-12 h-12 rounded-lg cursor-pointer border-0 p-0"
                    />
                    <input 
                      type="text" 
                      value={footerSettings.footerHeadingColor} 
                      onChange={e => setFooterSettings({...footerSettings, footerHeadingColor: e.target.value})}
                      className="flex-1 bg-white border border-gray-200 rounded-lg p-3 text-sm focus:border-[var(--color-primary)] outline-none font-mono uppercase"
                    />
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-gray-100">
                <button onClick={handleSaveFooter} className="flex items-center justify-center gap-2 w-full sm:w-auto bg-blue-600 text-white px-6 py-3 rounded-lg font-bold text-sm uppercase tracking-wider hover:brightness-110 transition-all">
                  <Save size={18} /> Salvar Rodapé
                </button>
              </div>
            </div>
          </div>
        )}

        {activeTab === 'menu' && (
          <div className="space-y-8 animate-in fade-in slide-in-from-right-4 duration-500">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 pb-4 border-b border-gray-100">
              <div>
                <h3 className="text-lg font-bold text-gray-900 uppercase tracking-wider mb-1">Personalizar Nomes dos Menus</h3>
                <p className="text-gray-500 text-sm">Altere o nome de exibição de qualquer pilar ou menu do sistema sem afetar as rotas ou permissões.</p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetMenuLabels}
                  className="px-4 py-2 border border-gray-200 text-gray-600 rounded-xl font-bold text-xs uppercase tracking-wider hover:bg-gray-50 transition-all cursor-pointer"
                >
                  Restaurar Padrão
                </button>
                <button
                  type="button"
                  onClick={handleSaveMenuLabels}
                  className="flex items-center gap-2 bg-blue-600 text-white px-5 py-2.5 rounded-xl font-bold text-xs uppercase tracking-wider hover:brightness-110 shadow-sm transition-all cursor-pointer"
                >
                  <Save size={16} /> Salvar Nomes
                </button>
              </div>
            </div>

            <div className="p-4 border border-purple-200 rounded-xl bg-purple-50/50 hover:bg-purple-50 transition-all space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-bold text-purple-700">
                <span>Nome dos Itens "Avulsos" no PDV: <strong className="text-purple-900">Personalizáveis</strong></span>
                <span className="text-[10px] text-purple-500 font-mono">Usado no PDV e Checkbox</span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={posCustomItemLabel}
                  onChange={(e) => setPosCustomItemLabel(e.target.value)}
                  placeholder="Personalizáveis"
                  className="flex-1 bg-white border border-purple-200 rounded-lg px-3 py-2 text-xs font-semibold text-purple-900 focus:border-purple-500 outline-none shadow-2xs"
                />
              </div>
            </div>
            <div className="space-y-6">
              {[
                {
                  id: 'vendas',
                  defaultTitle: 'Vendas & Balcão',
                  badge: 'Pilar 1 - Vendas',
                  accentBg: 'bg-blue-50/60 border-blue-200 text-blue-900',
                  badgeColor: 'bg-blue-600 text-white',
                  items: [
                    { key: '/admin/pos', defaultLabel: 'Novo Pedido / PDV', path: '/admin/pos' },
                    { key: '/admin/quotes', defaultLabel: 'Orçamentos & Cotações', path: '/admin/quotes' },
                    { key: '/admin/orders', defaultLabel: 'Pedidos Ativos', path: '/admin/orders' },
                    { key: '/admin/coupons', defaultLabel: 'Cupons de Desconto', path: '/admin/coupons' },
                  ]
                },
                {
                  id: 'producao',
                  defaultTitle: 'Produção & Mídias',
                  badge: 'Pilar 2 - Produção',
                  accentBg: 'bg-amber-50/60 border-amber-200 text-amber-900',
                  badgeColor: 'bg-amber-600 text-white',
                  items: [
                    { key: '/admin/production', defaultLabel: 'Fila de Produção', path: '/admin/production' },
                    { key: '/admin/products', defaultLabel: 'Produtos & Catálogo', path: '/admin/products' },
                                        { key: '/admin/avulsos', defaultLabel: `Atendimento & ${settings?.posCustomItemLabel || 'Personalizáveis'}`, path: '/admin/avulsos' },
                    { key: '/admin/custom-products', defaultLabel: 'Personalizados & Brindes', path: '/admin/custom-products' },
                  ]
                },
                {
                  id: 'gestao',
                  defaultTitle: 'Gestão & Pessoal',
                  badge: 'Pilar 3 - Gestão',
                  accentBg: 'bg-purple-50/60 border-purple-200 text-purple-900',
                  badgeColor: 'bg-purple-600 text-white',
                  items: [
                    { key: '/admin/customers', defaultLabel: 'Cadastro de Clientes', path: '/admin/customers' },
                    { key: '/admin/hr', defaultLabel: 'RH, Equipe & Comissões', path: '/admin/hr' },
                    { key: '/admin/users', defaultLabel: 'Vendedores & Usuários', path: '/admin/users' },
                  ]
                },
                {
                  id: 'financeiro',
                  defaultTitle: 'Cérebro Financeiro',
                  badge: 'Pilar 4 - Financeiro',
                  accentBg: 'bg-emerald-50/60 border-emerald-200 text-emerald-900',
                  badgeColor: 'bg-emerald-600 text-white',
                  items: [
                    { key: '/admin', defaultLabel: 'Painel & Resumo', path: '/admin' },
                    { key: '/admin/financial', defaultLabel: 'Precificação, Pagamentos e Frete', path: '/admin/financial' },
                    { key: '/admin/accounting', defaultLabel: 'Contabilidade & DRE', path: '/admin/accounting' },
                    { key: '/admin/documents', defaultLabel: 'Notas & Documentos (NFe)', path: '/admin/documents' },
                    { key: '/admin/settings', defaultLabel: 'Configurações', path: '/admin/settings' },
                  ]
                }
              ].map((group) => (
                <div key={group.id} className="border border-slate-200 rounded-2xl overflow-hidden shadow-sm bg-white">
                  {/* Group Header */}
                  <div className={`p-4 border-b flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${group.accentBg}`}>
                    <div className="flex items-center gap-2.5">
                      <span className={`text-[10px] font-black tracking-wider uppercase px-2.5 py-1 rounded-full ${group.badgeColor}`}>
                        {group.badge}
                      </span>
                      <span className="text-xs text-slate-500 font-bold uppercase">Título do Grupo</span>
                    </div>
                    <div className="flex-1 max-w-sm">
                      <input
                        type="text"
                        value={customMenuLabels[group.id] ?? ''}
                        onChange={(e) => handleMenuLabelChange(group.id, e.target.value)}
                        placeholder={`Padrão: ${group.defaultTitle}`}
                        className="w-full bg-white border border-slate-300 rounded-xl px-3 py-2 text-sm font-black text-slate-900 focus:border-[var(--color-primary)] outline-none shadow-sm"
                      />
                    </div>
                  </div>

                  
                  {/* Items Grid */}
                  <div className="p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
                    {(() => {
                      let orderedItems = [...group.items];
                      if (menuOrder[group.id]) {
                        const order = menuOrder[group.id];
                        orderedItems.sort((a, b) => {
                          const indexA = order.indexOf(a.path);
                          const indexB = order.indexOf(b.path);
                          if (indexA === -1 && indexB === -1) return 0;
                          if (indexA === -1) return 1;
                          if (indexB === -1) return -1;
                          return indexA - indexB;
                        });
                      }
                      return orderedItems.map((item, index) => (
                        <div key={item.key} className="p-3 border border-slate-100 rounded-xl bg-slate-50/50 hover:bg-slate-50 transition-all space-y-1.5 flex flex-col">
                          <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                            <span>Nome Original: <strong className="text-slate-700">{item.defaultLabel}</strong></span>
                            <span className="text-[10px] text-slate-400 font-mono">{item.path}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={customMenuLabels[item.key] ?? ''}
                              onChange={(e) => handleMenuLabelChange(item.key, e.target.value)}
                              placeholder={item.defaultLabel}
                              className="flex-1 bg-white border border-slate-200 rounded-lg px-3 py-2 text-xs font-semibold text-slate-800 focus:border-[var(--color-primary)] outline-none shadow-2xs"
                            />
                            {customMenuLabels[item.key] && (
                              <button
                                type="button"
                                onClick={() => handleMenuLabelChange(item.key, '')}
                                className="text-[10px] text-rose-600 hover:text-rose-800 font-bold uppercase px-2 py-1 rounded hover:bg-rose-50 cursor-pointer"
                                title="Restaurar nome padrão deste item"
                              >
                                Limpar
                              </button>
                            )}
                            <div className="flex flex-col gap-1 ml-1">
                              <button type="button" onClick={() => handleMoveMenu(group.id, item.path, 'up')} disabled={index === 0} className="p-1 text-slate-400 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed bg-white border border-slate-200 rounded hover:bg-slate-100">
                                <ArrowUp size={12} />
                              </button>
                              <button type="button" onClick={() => handleMoveMenu(group.id, item.path, 'down')} disabled={index === orderedItems.length - 1} className="p-1 text-slate-400 hover:text-slate-900 disabled:opacity-30 disabled:cursor-not-allowed bg-white border border-slate-200 rounded hover:bg-slate-100">
                                <ArrowDown size={12} />
                              </button>
                            </div>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>
                </div>
              ))}
            </div>

            <div className="pt-4 border-t border-gray-100 flex justify-end">
              <button
                type="button"
                onClick={handleSaveMenuLabels}
                className="flex items-center gap-2 bg-blue-600 text-white px-6 py-3 rounded-xl font-bold text-sm uppercase tracking-wider hover:brightness-110 shadow-md transition-all cursor-pointer"
              >
                <Save size={18} /> Salvar Nomes dos Menus
              </button>
            </div>
          </div>
        )}



      </div>

      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-50 animate-in slide-in-from-bottom-5 fade-in duration-300">
          <div className={`flex items-center gap-3 px-6 py-4 rounded-xl shadow-lg border ${
            toastMessage.type === 'success' 
              ? 'bg-white border-green-100 text-green-800' 
              : 'bg-white border-red-100 text-red-800'
          }`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
              toastMessage.type === 'success' ? 'bg-green-100' : 'bg-red-100'
            }`}>
              {toastMessage.type === 'success' ? (
                <Save size={16} className="text-green-600" />
              ) : (
                <div className="text-red-600 font-bold">!</div>
              )}
            </div>
            <span className="font-medium">{toastMessage.message}</span>
          </div>
        </div>
      )}
    </div>
  );
}

function PaymentToggle({ icon: Icon, title, active, onToggle }: { icon: any, title: string, active: boolean, onToggle: () => void }) {
  return (
    <div className={`p-4 rounded-xl border flex items-center justify-between transition-all cursor-pointer ${
      active ? 'bg-gray-50 border-[var(--color-primary)]' : 'bg-transparent border-gray-200 hover:border-gray-300'
    }`} onClick={onToggle}>
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${active ? 'bg-[var(--color-primary)]/20 text-[var(--color-primary)]' : 'bg-gray-50 text-gray-400'}`}>
          <Icon size={20} />
        </div>
        <span className={`font-medium ${active ? 'text-gray-900' : 'text-gray-500'}`}>{title}</span>
      </div>
      
      {/* Custom Switch */}
      <div className={`w-10 h-5 rounded-full relative transition-colors ${active ? 'bg-[var(--color-primary)]' : 'bg-gray-200'}`}>
        <div className={`absolute top-0.5 w-4 h-4 rounded-full bg-white transition-all shadow-sm ${active ? 'left-[22px]' : 'left-[2px]'}`} />
      </div>
    </div>
  );
}
