import { convertGoogleDriveUrl } from '../lib/urlUtils';
import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Routes, Route, Navigate, Link, useLocation, useNavigate } from 'react-router-dom';
import { 
  LayoutDashboard, Package, ShoppingBag, Settings, LogOut, Menu, ExternalLink, 
  Users, History, Ticket, FileText, X, Sparkles, Calculator, Layers, Shield, DollarSign, 
  UserCheck, BookOpen, Search, Command, Plus, ChevronDown, ChevronRight, TrendingUp,
  Store, Truck, ArrowUpRight, CalendarDays, Building2, Boxes, HelpCircle, Lightbulb
, LayoutTemplate, Image as ImageIcon, Type, LayoutPanelTop, Home, Printer, LayoutGrid, ChevronsLeft, ChevronsRight, Receipt, Camera, ShoppingCart, ClipboardList, Coffee, UsersRound, UserCircle, Wallet, BadgeDollarSign } from 'lucide-react';
import { collection, onSnapshot, query, where, doc, setDoc } from '../lib/db';
import { db } from '../lib/banco';

const Overview = lazy(() => import('./views/Overview').then(m => ({ default: m.Overview })));
import { Home as HomeView } from './views/Home';
import { Products } from './views/Products';
import { CustomProductsAdmin } from './views/CustomProducts';
import { Orders } from './views/Orders';
import { AdminSettings } from './views/Settings';
const Documents = lazy(() => import('./views/Documents').then(m => ({ default: m.Documents })));
import { Customers } from './views/Customers';
import { Coupons } from './views/Coupons';
import { Pos } from './views/Pos';
import { Quotes } from './views/Quotes';
import { Avulsos } from './views/Avulsos';
import { UsersView } from './views/Users';
import { Audit } from './views/Audit';
const Financial = lazy(() => import('./views/Financial').then(m => ({ default: m.Financial })));
import { Cash } from './views/Cash';
import { Suppliers } from './views/Suppliers';
import { Materials } from './views/Materials';
import { Agenda } from './views/Agenda';
import { Sales } from './views/Sales';
import { MyArea } from './views/MyArea';
import { CalculatorItems } from './views/CalculatorItems';
import { Kits } from './views/Kits';
import { Calculators } from './views/Calculators';
import { Help as HelpView } from './views/Help';
import { Feedback } from './views/Feedback';
const HRView = lazy(() => import('./views/HR').then(m => ({ default: m.HRView })));
const AccountingView = lazy(() => import('./views/Accounting').then(m => ({ default: m.AccountingView })));
const Mockups = lazy(() => import('./views/Mockups').then(m => ({ default: m.Mockups })));
const InstagramPosts = lazy(() => import('./views/InstagramPosts').then(m => ({ default: m.InstagramPosts })));
import { Login } from './components/Login';
import { TabbedPage } from './components/TabbedPage';
import { ScreenHelp } from './components/ScreenHelp';
import { MENU_CATALOG, defaultName, hintOf } from './menuCatalog';
import { useSettings } from '../context/SettingsContext';
import { useProducts } from '../context/ProductContext';
import { auth } from '../lib/banco';
import { onAuthStateChanged, signOut } from '../lib/auth';

import { CommandPalette } from './components/CommandPalette';
import { CalculationWizardModal } from './components/CalculationWizardModal';
import { QuickExpenseModal } from './components/QuickExpenseModal';
import { FloatingActionButton } from './components/FloatingActionButton';
import { AlertsBell } from './components/AlertsBell';
import { PushSetup } from './components/PushSetup';
import { unlockAlertSound, playNewOrderSound, showUnseenBadge } from './utils/newOrderAlert';
import toast from 'react-hot-toast';

// Abas que ficam dentro de uma tela do menu: entram na busca para achar direto.
const TELAS_EXTRAS: { label: string; hint: string; path: string; permission?: string }[] = [
  { label: 'Kits e Combos', hint: 'aba de Produtos', path: '/admin/products?aba=kits', permission: 'products' },
  { label: 'Fornecedores', hint: 'aba de Estoque', path: '/admin/materials?aba=fornecedores', permission: 'products' },
  { label: 'Contabilidade, DRE e Plano de Contas', hint: 'aba de Caixa', path: '/admin/cash?aba=contabilidade', permission: 'accounting' },
  { label: 'Notas e Documentos (NFe)', hint: 'aba de Caixa', path: '/admin/cash?aba=notas', permission: 'documents' },
  { label: 'Vendas e lucro', hint: 'aba de Relatórios', path: '/admin/reports?aba=vendas', permission: 'orders' },
  { label: 'Vendedores e Usuários', hint: 'aba de Equipe', path: '/admin/hr?aba=acessos', permission: 'users' },
  { label: 'Calcular Impressos', hint: 'aba de Calculadoras', path: '/admin/calculators?aba=impressos', permission: 'users' },
  { label: 'Posts do Instagram', hint: 'aba de Mídias', path: '/admin/mockups?aba=instagram', permission: 'products' },
  { label: 'Sugestões e Feedback', hint: 'aba de Ajuda', path: '/admin/help?aba=sugestoes' },
];

export function AdminApp() {
  const [isAuthenticated, setIsAuthenticated] = useState<boolean | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [userRole, setUserRole] = useState<'admin' | 'vendedor' | null>(null);
  const [unseenOrders, setUnseenOrders] = useState(0);
  const [userPermissions, setUserPermissions] = useState<Record<string, boolean> | null>(null);
  const [loadingPermissions, setLoadingPermissions] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);
  const [accessError, setAccessError] = useState(false);

  // Modals state
  const [isCommandPaletteOpen, setIsCommandPaletteOpen] = useState(false);
  const [isCalculatorOpen, setIsCalculatorOpen] = useState(false);
  const [isExpenseModalOpen, setIsExpenseModalOpen] = useState(false);

  // Barra lateral do computador: compacta (só ícones, com menu flutuante) ou expandida. Lembra a escolha.
  const [railExpanded, setRailExpanded] = useState<boolean>(() => { try { return localStorage.getItem('inkys-sidebar-expanded') === '1'; } catch { return false; } });
  const [flyout, setFlyout] = useState<string | null>(null);
  const toggleRail = () => setRailExpanded(v => { const n = !v; try { localStorage.setItem('inkys-sidebar-expanded', n ? '1' : '0'); } catch {} return n; });

  // Accordion active state for desktop sidebar
  const [activePillar, setActivePillar] = useState<string>('vendas');

  const { settings } = useSettings();
  const logoUrl = settings.logoUrl;

  // The store uses a cached catalog; inside the panel products must update live.
  const { enableLiveProducts } = useProducts();
  useEffect(() => { enableLiveProducts(); }, [enableLiveProducts]);
  const { enableLiveSettings } = useSettings();
  useEffect(() => { enableLiveSettings(); }, [enableLiveSettings]);
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => { setFlyout(null); }, [location.pathname, location.search]);

  // Listen to custom command palette shortcut event
  useEffect(() => {
    const handleOpenPalette = () => setIsCommandPaletteOpen(true);
    window.addEventListener('open-command-palette', handleOpenPalette);
    return () => window.removeEventListener('open-command-palette', handleOpenPalette);
  }, []);

  useEffect(() => {
    // Escuta do cadastro do usuário atual. Precisa ser desligada ao trocar de usuário,
    // senão a conta anterior continua reaplicando as próprias permissões por cima.
    let stopDocListener: (() => void) | null = null;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (stopDocListener) { stopDocListener(); stopDocListener = null; }
      setIsAuthenticated(!!user);
      setAccessDenied(false);
      setAccessError(false);
      if (user && user.email) {
        const lowerEmail = user.email.toLowerCase().trim();
        const docRef = doc(db, 'admin_users', lowerEmail);
        
        const unsubscribeDoc = onSnapshot(docRef, async (docSnap) => {
          if (docSnap.exists()) {
            const data = docSnap.data();
            const role = data.role || 'vendedor';
            setUserRole(role);

            const allAdminPermissions = {
              overview: true,
              products: true,
              customProducts: true,
              orders: true,
              agenda: true,
              quotes: true,
              production: true,
              pos: true,
              avulsos: true,
              customers: true,
              coupons: true,
              financial: true,
              hr: true,
              accounting: true,
              documents: true,
              settings: true,
              users: true,
              general: true
            };

            if (role === 'admin') {
              setUserPermissions(allAdminPermissions);
            } else {
              setUserPermissions({
                overview: false,
                products: false,
                customProducts: false,
                orders: true,
                agenda: false,
                quotes: false,
                production: false,
                pos: true,
                avulsos: false,
                customers: false,
                coupons: false,
                financial: false,
                documents: false,
                settings: false,
                users: false,
                ...(data.permissions || {}),
                general: true
              });
            }
            setLoadingPermissions(false);
          } else {
            // Not registered in Usuários: no access. (Previously anyone who logged in was turned into an admin.)
            setUserRole(null);
            setUserPermissions(null);
            setAccessDenied(true);
            setLoadingPermissions(false);
          }
        }, (err) => {
          console.warn("Could not read the panel user record:", err);
          setAccessError(true);
          setUserRole(null);
          setUserPermissions(null);
          setAccessDenied(true);
          setLoadingPermissions(false);
        });

        stopDocListener = unsubscribeDoc;
      } else {
        setUserRole(null);
        setUserPermissions(null);
        setLoadingPermissions(false);
      }
    });
    return () => { unsubscribe(); if (stopDocListener) stopDocListener(); };
  }, []);

  useEffect(() => {
    if (!isAuthenticated || !userPermissions?.orders) return;
    const q = query(collection(db, 'orders'), where('status', 'in', ['Pendente', 'Pago']));
    let known: Set<string> | null = null;
    const unsubscribe = onSnapshot(q, (snapshot) => {
      setPendingCount(snapshot.docs.length);
      // Compra nova: depois da primeira leitura, qualquer pedido que ainda não existia na lista.
      if (known === null) {
        known = new Set(snapshot.docs.map(d => d.id));
        return;
      }
      const fresh = snapshot.docChanges().filter(c => c.type === 'added' && !known!.has(c.doc.id) && !c.doc.metadata.hasPendingWrites);
      snapshot.docs.forEach(d => known!.add(d.id));
      if (fresh.length > 0) {
        playNewOrderSound();
        fresh.forEach(c => {
          const o: any = c.doc.data();
          const total = Number(o.total) || 0;
          toast(`🛒 Nova compra! ${o.customer || 'Cliente'} · R$ ${total.toFixed(2).replace('.', ',')}`, { duration: 10000, position: 'top-center' });
        });
        setUnseenOrders(n => n + fresh.length);
      }
    }, (e) => { console.warn("Aviso do tempo real:", e.message); });
    return () => unsubscribe();
  }, [isAuthenticated, userPermissions]);

  // Libera o som no primeiro toque; zera o contador quando a pessoa volta ao painel ou abre Pedidos.
  useEffect(() => {
    const unlock = () => unlockAlertSound();
    window.addEventListener('pointerdown', unlock, { once: true });
    const seen = () => { if (document.visibilityState === 'visible') setUnseenOrders(0); };
    document.addEventListener('visibilitychange', seen);
    return () => { window.removeEventListener('pointerdown', unlock); document.removeEventListener('visibilitychange', seen); };
  }, []);
  useEffect(() => { if (location.pathname.startsWith('/admin/orders')) setUnseenOrders(0); }, [location.pathname]);
  useEffect(() => { showUnseenBadge(unseenOrders); }, [unseenOrders]);

  const handleLogout = async () => {
    await signOut(auth);
  };

  if (isAuthenticated === null || (isAuthenticated && loadingPermissions)) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50 font-sans">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent mb-4" />
        <span className="text-xs font-black uppercase tracking-widest text-slate-500">Carregando Sistema...</span>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  if (accessDenied) {
    return (
      <div className="h-screen w-full flex flex-col items-center justify-center bg-slate-50 font-sans p-6 text-center">
        <Shield size={40} className="text-slate-400 mb-4" />
        <h1 className="text-lg font-black text-slate-800 mb-2">{accessError ? 'Não foi possível verificar o acesso' : 'Acesso não liberado'}</h1>
        <p className="text-sm text-slate-500 max-w-sm mb-6">
          {accessError ? 'O banco de dados não respondeu. Seu cadastro pode estar correto. Confira a conexão e tente de novo em instantes.' : auth.currentUser?.email ? <>O e-mail <b className="text-slate-700">{auth.currentUser.email}</b> não está cadastrado como usuário do painel. Entre com outra conta (Sair) ou peça ao administrador da loja para liberar este e-mail em Usuários.</> : "Este e-mail não está cadastrado como usuário do painel. Peça ao administrador da loja para liberar o seu acesso em Usuários."}
        </p>
        <div className="flex gap-3">
          <Link to="/" className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-600 border border-slate-200 rounded-xl hover:bg-white">Voltar à loja</Link>
          <button onClick={handleLogout} className="px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-slate-800 rounded-xl hover:bg-slate-700">Sair</button>
        </div>
      </div>
    );
  }

  const getLabel = (key: string, defaultName: string) => {
    return settings?.customMenuLabels?.[key] || defaultName;
  };
  const nm = (path: string) => getLabel(path, defaultName(path));
  const defaultTitle = (id: string) => MENU_CATALOG.find(g => g.id === id)?.title || id;

  // Define the 4 Main Pillars Structure
  const PILLARS = [
    {
      id: 'vendas',
      title: getLabel('vendas', defaultTitle('vendas')),
      icon: ShoppingBag,
      color: 'text-blue-600 bg-blue-50 border-blue-200',
      activeBorder: 'border-blue-600',
      items: [
        { path: '/admin/pos', icon: ShoppingCart, label: nm('/admin/pos'), hint: hintOf('/admin/pos'), permission: 'pos', badge: 'Rápido' },
        { path: '/admin/quotes', icon: FileText, label: nm('/admin/quotes'), hint: hintOf('/admin/quotes'), permission: 'quotes' },
        { path: '/admin/orders', icon: ClipboardList, label: nm('/admin/orders'), hint: hintOf('/admin/orders'), permission: 'orders', badgeCount: pendingCount },
        { path: '/admin/customers', icon: Users, label: nm('/admin/customers'), hint: hintOf('/admin/customers'), permission: 'customers' },
        { path: '/admin/production', icon: Layers, label: nm('/admin/production'), hint: hintOf('/admin/production'), permission: 'production', hideIfHas: 'orders' },
        { path: '/admin/agenda', icon: CalendarDays, label: nm('/admin/agenda'), hint: hintOf('/admin/agenda'), permission: 'agenda' },
        { path: '/admin/coupons', icon: Ticket, label: nm('/admin/coupons'), hint: hintOf('/admin/coupons'), permission: 'coupons' },
      ]
    },
    {
      id: 'producao',
      title: getLabel('producao', defaultTitle('producao')),
      icon: Package,
      color: 'text-amber-600 bg-amber-50 border-amber-200',
      activeBorder: 'border-amber-600',
      items: [
        { path: '/admin/products', icon: Coffee, label: nm('/admin/products'), hint: hintOf('/admin/products'), permission: 'products', orPermission: 'avulsos' },
        { path: '/admin/custom-products', icon: Sparkles, label: nm('/admin/custom-products'), hint: hintOf('/admin/custom-products'), permission: 'customProducts' },
        { path: '/admin/mockups', icon: ImageIcon, label: nm('/admin/mockups'), hint: hintOf('/admin/mockups'), permission: 'products' },
        { path: '/admin/materials', icon: Boxes, label: nm('/admin/materials'), hint: hintOf('/admin/materials'), permission: 'products' },
      ]
    },
    {
      id: 'gestao',
      title: getLabel('gestao', defaultTitle('gestao')),
      icon: Users,
      color: 'text-purple-600 bg-purple-50 border-purple-200',
      activeBorder: 'border-purple-600',
      items: [
        { path: '/admin/hr', icon: UsersRound, label: nm('/admin/hr'), hint: hintOf('/admin/hr'), permission: 'hr', orPermission: ['users'] },
        { path: '/admin/my-area', icon: UserCircle, label: nm('/admin/my-area'), hint: hintOf('/admin/my-area'), permission: 'general' },
      ]
    },
    {
      id: 'financeiro',
      title: getLabel('financeiro', defaultTitle('financeiro')),
      icon: TrendingUp,
      color: 'text-emerald-600 bg-emerald-50 border-emerald-200',
      activeBorder: 'border-emerald-600',
      items: [
        { path: '/admin/cash', icon: Wallet, label: nm('/admin/cash'), hint: hintOf('/admin/cash'), permission: 'financial', orPermission: ['accounting', 'documents'] },
        { path: '/admin/reports', icon: LayoutDashboard, label: nm('/admin/reports'), hint: hintOf('/admin/reports'), permission: 'overview', orPermission: ['orders'] },
        { path: '/admin/calculators', icon: Calculator, label: nm('/admin/calculators'), hint: hintOf('/admin/calculators'), permission: 'products', orPermission: 'users' },
      ]
    },
    {
      id: 'ajuda',
      title: getLabel('ajuda', defaultTitle('ajuda')),
      icon: HelpCircle,
      color: 'text-slate-600 bg-slate-50 border-slate-200',
      activeBorder: 'border-slate-600',
      items: [
        { path: '/admin/help', icon: HelpCircle, label: nm('/admin/help'), hint: hintOf('/admin/help'), permission: 'general' },
      ]
    },
    {
      id: 'configuracoes',
      title: getLabel('configuracoes', defaultTitle('configuracoes')),
      icon: Settings,
      color: 'text-slate-600 bg-slate-50 border-slate-200',
      activeBorder: 'border-slate-600',
      items: [
        { path: '/admin/settings?tab=loja', icon: Store, label: nm('/admin/settings?tab=loja'), hint: hintOf('/admin/settings?tab=loja'), permission: 'settings' },
        { path: '/admin/settings?tab=empresa', icon: Building2, label: nm('/admin/settings?tab=empresa'), hint: hintOf('/admin/settings?tab=empresa'), permission: 'settings' },
        { path: '/admin/financial', icon: BadgeDollarSign, label: nm('/admin/financial'), hint: hintOf('/admin/financial'), permission: 'financial' },
        { path: '/admin/settings?tab=seguranca', icon: Shield, label: nm('/admin/settings?tab=seguranca'), hint: hintOf('/admin/settings?tab=seguranca'), permission: 'settings' },
        { path: '/admin/audit', icon: History, label: nm('/admin/audit'), hint: hintOf('/admin/audit'), permission: 'users' },
      ]
    }
  ];

  // Helper to determine the fallback route
  const getFirstAvailablePath = () => {
    if (!userPermissions) return '/admin';
    if (userPermissions.pos) return '/admin/pos';
    if (userPermissions.orders) return '/admin/orders';
    if (userPermissions.overview) return '/admin';
    return '/admin/pos';
  };

  function AccessDenied() {
    return (
      <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center shadow-sm max-w-lg mx-auto mt-12 animate-in fade-in duration-300">
        <X className="mx-auto text-rose-500 mb-4 bg-rose-50 p-3 rounded-full" size={56} />
        <h3 className="text-lg font-black text-slate-900 uppercase tracking-wider">Acesso Restrito</h3>
        <p className="text-slate-500 text-xs mt-2 font-medium">Você não possui autorização para esta área do sistema.</p>
        <Link to={getFirstAvailablePath()} className="inline-block mt-6 px-6 py-3 bg-blue-600 text-white font-black text-xs uppercase tracking-wider rounded-xl hover:bg-blue-500 transition-all shadow-md">
          Ir para minha tela principal
        </Link>
      </div>
    );
  }

  // ---------- App-style shell: bottom tabs on the phone, flat side menu on the computer ----------
  const brandBg = (settings as any)?.adminMenuColor || settings?.headerColor || '#FACC15';
  const brandText = (settings as any)?.adminMenuTextColor || settings?.headerTextColor || '#111827';
  const buttonColor = (settings as any)?.adminButtonColor || '';

  const visiblePillars = PILLARS.map(pillar => {
    const items = (pillar.items as any[]).filter((item: any) => (userPermissions?.[item.permission] || ([] as string[]).concat(item.orPermission || []).some(k => userPermissions?.[k])) && !(item.hideIfHas && userPermissions?.[item.hideIfHas]));
    if (settings?.menuOrder && settings.menuOrder[pillar.id]) {
      const order = settings.menuOrder[pillar.id];
      items.sort((a, b) => {
        const indexA = order.indexOf(a.path);
        const indexB = order.indexOf(b.path);
        if (indexA === -1 && indexB === -1) return 0;
        if (indexA === -1) return 1;
        if (indexB === -1) return -1;
        return indexA - indexB;
      });
    }
    return { ...pillar, items };
  }).filter(p => p.items.length > 0);

  // Abas de Configurações que ficam agrupadas sob um mesmo item do menu.
  const SETTINGS_GROUP: Record<string, string> = { loja: 'loja', vitrine: 'loja', banners: 'loja', footer: 'loja', empresa: 'empresa', seguranca: 'seguranca', menu: 'seguranca' };
  const isItemActive = (path: string) => {
    const [base, qs] = path.split('?');
    if (base === '/admin/orders' && location.pathname.startsWith('/admin/production') && userPermissions?.orders) return true;
    if (base === '/admin/settings' && location.pathname.replace(/\/$/, '') === '/admin/settings' && qs) {
      const atual = new URLSearchParams(location.search).get('tab') || 'loja';
      const dele = new URLSearchParams(qs).get('tab') || 'loja';
      return (SETTINGS_GROUP[atual] || atual) === (SETTINGS_GROUP[dele] || dele);
    }
    if (location.pathname.replace(/\/$/, '') !== base.replace(/\/$/, '')) return false;
    if (!qs) return true;
    return location.search === '?' + qs || (location.search === '' && qs === 'tab=loja');
  };

  // Bottom tabs: the 4 most used screens this user can open, plus "Mais".
  const TAB_CANDIDATES = [
    { path: '/admin', label: 'Início', icon: Home, permission: 'overview' },
    { path: '/admin/orders', label: 'Pedidos', icon: ShoppingBag, permission: 'orders', badge: pendingCount },
    { path: '/admin/production', label: 'Produção', icon: Printer, permission: 'production' },
    { path: '/admin/pos', label: 'Vender', icon: Calculator, permission: 'pos' },
    { path: '/admin/products', label: 'Produtos', icon: Package, permission: 'products' },
  ];
  let bottomTabs = TAB_CANDIDATES.filter(t => userPermissions?.[t.permission]);
  // Com o botão "+" no meio, ficam 3 abas + "Mais" (2 de cada lado do "+").
  if (bottomTabs.length > 3) bottomTabs = bottomTabs.filter(t => t.path !== '/admin/pos').slice(0, 3);
  const isTabActive = (path: string) => path === '/admin'
    ? location.pathname === '/admin' || location.pathname === '/admin/'
    : location.pathname.startsWith(path);
  const moreActive = !bottomTabs.some(t => isTabActive(t.path));

  // Title shown in the phone header.
  const currentTitle = (() => {
    if (location.pathname === '/admin' || location.pathname === '/admin/') return 'Início';
    for (const p of PILLARS) {
      const found = p.items.find(i => isItemActive(i.path));
      if (found) return found.label;
    }
    return settings?.storeName || 'Painel';
  })();

  const userInitial = (auth.currentUser?.email || '?').charAt(0).toUpperCase();

  // Grupos da barra compacta: um ícone por área; Ajuda e Configurações ficam juntas em "Mais".
  const SHORT_LABEL: Record<string, string> = { vendas: 'Vendas', producao: 'Catálogo', gestao: 'Gestão', financeiro: 'Finanças' };
  const railGroups: { id: string; label: string; icon: any; sections: { title: string; items: any[] }[] }[] = [
    ...visiblePillars.filter(p => !['ajuda', 'configuracoes'].includes(p.id)).map(p => ({ id: p.id, label: SHORT_LABEL[p.id] || p.title, icon: p.icon, sections: [{ title: p.title, items: p.items as any[] }] })),
    ...(visiblePillars.some(p => ['ajuda', 'configuracoes'].includes(p.id))
      ? [{ id: 'mais', label: 'Mais', icon: Settings, sections: visiblePillars.filter(p => ['ajuda', 'configuracoes'].includes(p.id)).map(p => ({ title: p.title, items: p.items as any[] })) }]
      : [])
  ];

  return (
    <div className="admin-theme flex flex-col h-[100dvh] bg-[#F4F5F9] text-slate-900 overflow-hidden" style={buttonColor ? ({ ['--color-primary' as any]: buttonColor } as React.CSSProperties) : undefined}>

      {/* Top bar in the store color */}
      <header className="h-14 lg:h-16 flex items-center justify-between px-4 lg:px-6 shrink-0 z-40" style={{ backgroundColor: brandBg, color: brandText }}>
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/admin" className={`flex items-center gap-2 shrink-0 ${railExpanded ? 'lg:w-[232px]' : 'lg:w-auto lg:pr-3'}`}>
            {logoUrl ? (
              <img src={convertGoogleDriveUrl(logoUrl)} alt={settings?.storeName || 'Logo'} className="h-8 w-auto max-w-[110px] object-contain" referrerPolicy="no-referrer" />
            ) : (
              <span className="w-8 h-8 rounded-xl bg-black/10 flex items-center justify-center font-black text-sm">
                {(settings?.storeName || 'I').charAt(0)}
              </span>
            )}
          </Link>
          <h1 className="text-base lg:text-lg font-black truncate">{currentTitle}</h1>
        </div>

        <div className="flex items-center gap-1.5">
          {userPermissions?.pos && (
            <Link to="/admin/pos" className="hidden lg:inline-flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white rounded-full px-4 py-2 text-sm font-bold transition-colors mr-1">
              <Plus size={16} /> Novo pedido
            </Link>
          )}
          <button
            onClick={() => setIsCommandPaletteOpen(true)}
            className="hidden lg:flex items-center gap-2 bg-black/10 hover:bg-black/15 rounded-xl px-3 py-2 text-sm font-semibold w-72 transition-colors"
          >
            <Search size={16} className="opacity-70" />
            <span className="opacity-70">Buscar pedido, cliente ou produto</span>
          </button>
          <button onClick={() => setIsCommandPaletteOpen(true)} className="lg:hidden p-2 rounded-xl hover:bg-black/10" aria-label="Buscar">
            <Search size={20} />
          </button>
          <button onClick={() => window.dispatchEvent(new CustomEvent('open-screen-help'))} className="lg:hidden p-2 rounded-xl hover:bg-black/10" aria-label="Ajuda desta tela">
            <HelpCircle size={20} />
          </button>
          <PushSetup />
          <AlertsBell />
          <Link to="/" target="_blank" className="p-2 rounded-xl hover:bg-black/10" aria-label="Ver a loja" title="Ver a loja">
            <Store size={20} />
          </Link>
          <span className="hidden lg:flex w-9 h-9 rounded-full bg-black/10 items-center justify-center text-sm font-black ml-1" title={auth.currentUser?.email || ''}>
            {userInitial}
          </span>
        </div>
      </header>

      <div className="flex flex-1 overflow-hidden relative">

        {/* Barra lateral compacta (computador): ícones e menu flutuante, como um aplicativo */}
        {!railExpanded && (
        <aside className="hidden lg:flex w-[76px] border-r border-slate-200 bg-white flex-col items-center shrink-0 relative z-30" onMouseLeave={() => setFlyout(null)}>
          <nav className="flex-1 w-full flex flex-col items-center gap-1 py-3 overflow-y-auto custom-scrollbar" aria-label="Menu principal">
            {userPermissions?.overview && (
              <Link to="/admin" onMouseEnter={() => setFlyout(null)} className={`w-[64px] flex flex-col items-center gap-0.5 py-2 rounded-2xl text-[10.5px] font-bold transition-colors ${isTabActive('/admin') ? '' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`} style={isTabActive('/admin') ? { backgroundColor: brandBg, color: brandText } : undefined}>
                <Home size={21} /> <span>Início</span>
              </Link>
            )}
            {railGroups.map(g => {
              const GIcon = g.icon;
              const active = g.sections.some(sec => sec.items.some(i => isItemActive(i.path)));
              const count = g.sections.reduce((n, sec) => n + sec.items.reduce((m, i) => m + (i.badgeCount || 0), 0), 0);
              return (
                <button key={g.id} onMouseEnter={() => setFlyout(g.id)} onClick={() => setFlyout(f => f === g.id ? null : g.id)} aria-haspopup="menu" aria-expanded={flyout === g.id}
                  className={`relative w-[64px] flex flex-col items-center gap-0.5 py-2 rounded-2xl text-[10.5px] font-bold transition-colors ${active ? '' : flyout === g.id ? 'bg-slate-100 text-slate-900' : 'text-slate-500 hover:bg-slate-50 hover:text-slate-900'}`}
                  style={active ? { backgroundColor: brandBg, color: brandText } : undefined}>
                  <GIcon size={21} /> <span>{g.label}</span>
                  {count > 0 && <span className="absolute top-1 right-1.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[9px] font-black flex items-center justify-center">{count}</span>}
                </button>
              );
            })}
          </nav>
          <div className="w-full flex flex-col items-center gap-1 py-3 border-t border-slate-200/80 shrink-0">
            <button onClick={toggleRail} title="Expandir o menu" aria-label="Expandir o menu" className="w-10 h-10 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-50 hover:text-slate-900"><ChevronsRight size={18} /></button>
            <button onClick={handleLogout} title="Sair" aria-label="Sair" className="w-10 h-10 rounded-xl flex items-center justify-center text-rose-600 hover:bg-rose-50"><LogOut size={18} /></button>
          </div>
          {flyout && railGroups.find(g => g.id === flyout) && (
            <div role="menu" className="absolute left-full top-2 ml-1 w-64 max-h-[calc(100vh-6rem)] overflow-y-auto bg-white border border-slate-200 rounded-2xl shadow-xl p-2 z-50">
              {railGroups.find(g => g.id === flyout)!.sections.map(sec => (
                <div key={sec.title} className="mb-1.5 last:mb-0">
                  <p className="px-3 pt-1.5 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{sec.title}</p>
                  {sec.items.map(item => {
                    const ItemIcon = item.icon;
                    const active = isItemActive(item.path);
                    return (
                      <Link key={item.path} to={item.path} role="menuitem" onClick={() => setFlyout(null)}
                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${active ? '' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'}`}
                        style={active ? { backgroundColor: brandBg, color: brandText } : undefined}>
                        <span className="flex items-center gap-3 min-w-0"><ItemIcon size={17} className="shrink-0" /><span className="min-w-0"><span className="block truncate">{item.label}</span>{item.hint && <span className="block truncate text-[10.5px] font-medium opacity-60 leading-tight">{item.hint}</span>}</span></span>
                        {item.badgeCount > 0 ? <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white">{item.badgeCount}</span> : null}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </aside>
        )}

        {/* Side menu (computador, expandido) */}
        {railExpanded && (
        <aside className="hidden lg:flex w-64 border-r border-slate-200 bg-white flex-col shrink-0">
          <nav className="flex-1 p-3 overflow-y-auto custom-scrollbar">
            {userPermissions?.overview && (
              <Link
                to="/admin"
                className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-bold mb-3 transition-colors ${
                  isTabActive('/admin') ? 'text-slate-900' : 'text-slate-600 hover:bg-slate-50'
                }`}
                style={isTabActive('/admin') ? { backgroundColor: brandBg, color: brandText } : undefined}
              >
                <Home size={18} /> Início
              </Link>
            )}
            {visiblePillars.map(pillar => (
              <div key={pillar.id} className="mb-4">
                <p className="px-3 mb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{pillar.title}</p>
                {pillar.items.map(item => {
                  const ItemIcon = item.icon;
                  const active = isItemActive(item.path);
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-sm font-semibold transition-colors ${
                        active ? '' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                      }`}
                      style={active ? { backgroundColor: brandBg, color: brandText } : undefined}
                    >
                      <span className="flex items-center gap-3 min-w-0">
                        <ItemIcon size={17} className="shrink-0" />
                        <span className="min-w-0"><span className="block truncate">{item.label}</span>{item.hint && <span className="block truncate text-[10.5px] font-medium opacity-60 leading-tight">{item.hint}</span>}</span>
                      </span>
                      {item.badgeCount && item.badgeCount > 0 ? (
                        <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-rose-500 text-white">{item.badgeCount}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            ))}
          </nav>
          <div className="p-3 border-t border-slate-200/80 shrink-0">
            <button onClick={toggleRail} className="flex items-center gap-3 px-3 py-2.5 w-full rounded-xl text-sm font-semibold text-slate-500 hover:bg-slate-50 transition-colors">
              <ChevronsLeft size={17} /> Recolher menu
            </button>
            <button onClick={handleLogout} className="flex items-center gap-3 px-3 py-2.5 w-full rounded-xl text-sm font-semibold text-rose-600 hover:bg-rose-50 transition-colors">
              <LogOut size={17} /> Sair
            </button>
          </div>
        </aside>
        )}

        {/* Screen content */}
        <main className="flex-1 flex flex-col h-full overflow-hidden bg-[#F4F5F9] relative">
          <div className="flex-1 overflow-y-auto px-4 pt-4 sm:px-8 sm:pt-8 pb-28 lg:pb-12 max-w-[1480px] w-full mx-auto">
            <Suspense fallback={<div className="p-10 text-center text-sm font-semibold text-slate-400">Carregando...</div>}>
            <Routes>
              <Route path="/" element={userPermissions?.overview ? <HomeView permissions={userPermissions} onOpenExpense={() => setIsExpenseModalOpen(true)} /> : <Navigate to={getFirstAvailablePath()} replace />} />
              <Route path="/reports" element={(userPermissions?.overview || userPermissions?.orders) ? <TabbedPage tabs={[{ id: 'geral', label: 'Visão geral', show: !!userPermissions?.overview, render: () => <Overview /> }, { id: 'vendas', label: nm('/admin/sales'), show: !!userPermissions?.orders, render: () => <Sales /> }]} /> : <AccessDenied />} />
              <Route path="/products" element={(userPermissions?.products || userPermissions?.avulsos) ? <TabbedPage tabs={[{ id: 'catalogo', label: 'Catálogo', show: !!userPermissions?.products, render: () => <Products /> }, { id: 'kits', label: nm('/admin/kits'), show: !!userPermissions?.products, render: () => <Kits /> }, { id: 'avulsos', label: `${settings?.posCustomItemLabel || 'Personalizáveis'} (PDV)`, show: !!userPermissions?.avulsos, render: () => <Avulsos /> }]} /> : <AccessDenied />} />
              <Route path="/custom-products" element={userPermissions?.customProducts ? <CustomProductsAdmin /> : <AccessDenied />} />
              <Route path="/my-area" element={<MyArea />} />
              <Route path="/calculator-items" element={<Navigate to="/admin/calculators?aba=impressos" replace />} />
              <Route path="/sales" element={<Navigate to="/admin/reports?aba=vendas" replace />} />
              <Route path="/orders" element={userPermissions?.orders ? <Orders initialMode="table" /> : <AccessDenied />} />
              <Route path="/production" element={userPermissions?.production ? <Orders initialMode="kanban" /> : <AccessDenied />} />
              <Route path="/quotes" element={userPermissions?.quotes ? <Quotes /> : <AccessDenied />} />
              <Route path="/pos" element={userPermissions?.pos ? <Pos /> : <AccessDenied />} />
              <Route path="/avulsos" element={<Navigate to="/admin/products?aba=avulsos" replace />} />
              <Route path="/customers" element={userPermissions?.customers ? <Customers /> : <AccessDenied />} />
              <Route path="/coupons" element={userPermissions?.coupons ? <Coupons /> : <AccessDenied />} />
              <Route path="/financial" element={userPermissions?.financial ? <Financial /> : <AccessDenied />} />
              <Route path="/agenda" element={userPermissions?.agenda ? <Agenda permissions={userPermissions} /> : <AccessDenied />} />
              <Route path="/mockups" element={userPermissions?.products ? <TabbedPage tabs={[{ id: 'mockups', label: 'Mockups', render: () => <Mockups /> }, { id: 'instagram', label: nm('/admin/instagram'), render: () => <InstagramPosts /> }]} /> : <AccessDenied />} />
              <Route path="/instagram" element={<Navigate to="/admin/mockups?aba=instagram" replace />} />
              <Route path="/kits" element={<Navigate to="/admin/products?aba=kits" replace />} />
              <Route path="/materials" element={userPermissions?.products ? <TabbedPage tabs={[{ id: 'materiais', label: 'Materiais & Estoque', render: () => <Materials /> }, { id: 'fornecedores', label: nm('/admin/suppliers'), render: () => <Suppliers /> }]} /> : <AccessDenied />} />
              <Route path="/stock" element={<Navigate to="/admin/materials" replace />} />
              <Route path="/suppliers" element={<Navigate to="/admin/materials?aba=fornecedores" replace />} />
              <Route path="/calculators" element={(userPermissions?.products || userPermissions?.users) ? <TabbedPage tabs={[{ id: 'custos', label: 'Custos e preço', show: !!userPermissions?.products, render: () => <Calculators /> }, { id: 'impressos', label: nm('/admin/calculator-items'), show: !!userPermissions?.users, render: () => <CalculatorItems /> }]} /> : <AccessDenied />} />
              <Route path="/help" element={<TabbedPage tabs={[{ id: 'ajuda', label: 'Ajuda', render: () => <HelpView /> }, { id: 'sugestoes', label: 'Sugestões e Feedback', render: () => <Feedback /> }]} />} />
              <Route path="/feedback" element={<Navigate to="/admin/help?aba=sugestoes" replace />} />
              <Route path="/cash" element={(userPermissions?.financial || userPermissions?.accounting || userPermissions?.documents) ? <TabbedPage tabs={[{ id: 'caixa', label: 'Caixa (Receber e Pagar)', show: !!userPermissions?.financial, render: () => <Cash /> }, { id: 'contabilidade', label: nm('/admin/accounting'), show: !!userPermissions?.accounting, render: () => <AccountingView /> }, { id: 'notas', label: nm('/admin/documents'), show: !!userPermissions?.documents, render: () => <Documents /> }]} /> : <AccessDenied />} />
              <Route path="/hr" element={(userPermissions?.hr || userPermissions?.users) ? <TabbedPage tabs={[{ id: 'rh', label: 'RH, Equipe & Comissões', show: !!userPermissions?.hr, render: () => <HRView /> }, { id: 'acessos', label: nm('/admin/users'), show: !!userPermissions?.users, render: () => <UsersView /> }]} /> : <AccessDenied />} />
              <Route path="/accounting" element={<Navigate to="/admin/cash?aba=contabilidade" replace />} />
              <Route path="/documents" element={<Navigate to="/admin/cash?aba=notas" replace />} />
              <Route path="/users" element={<Navigate to="/admin/hr?aba=acessos" replace />} />
              <Route path="/audit" element={userPermissions?.users ? <Audit /> : <AccessDenied />} />
              <Route path="/settings" element={userPermissions?.settings ? <AdminSettings /> : <AccessDenied />} />
              <Route path="*" element={<Navigate to="/admin" replace />} />
            </Routes>
            </Suspense>
          </div>

          <ScreenHelp />

          <FloatingActionButton
            onOpenCalculator={() => setIsCalculatorOpen(true)}
            onOpenExpense={() => setIsExpenseModalOpen(true)}
          />

          {/* Bottom tab bar (phone and tablet) */}
          <nav
            className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 z-40 flex items-stretch justify-around px-1"
            style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
          >
            {bottomTabs.map((tab, tabIndex) => {
              const TabIcon = tab.icon;
              const active = isTabActive(tab.path);
              return (
                <React.Fragment key={tab.path}>
                {tabIndex === Math.ceil((bottomTabs.length + 1) / 2) && <div className="w-16 shrink-0" aria-hidden />}
                <button
                  onClick={() => { setIsMobileMenuOpen(false); navigate(tab.path); }}
                  className={`relative flex-1 flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-bold ${active ? 'text-slate-900' : 'text-slate-400'}`}
                >
                  <span className="px-4 py-1 rounded-full transition-colors" style={active ? { backgroundColor: brandBg, color: brandText } : undefined}>
                    <TabIcon size={20} />
                  </span>
                  {tab.label}
                  {tab.badge && tab.badge > 0 ? (
                    <span className="absolute top-1 right-[calc(50%-22px)] min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                      {tab.badge}
                    </span>
                  ) : null}
                </button>
                </React.Fragment>
              );
            })}
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className={`flex-1 flex flex-col items-center gap-0.5 pt-2 pb-1.5 text-[11px] font-bold ${moreActive || isMobileMenuOpen ? 'text-slate-900' : 'text-slate-400'}`}
            >
              <span className="px-4 py-1 rounded-full transition-colors" style={moreActive || isMobileMenuOpen ? { backgroundColor: brandBg, color: brandText } : undefined}>
                <LayoutGrid size={20} />
              </span>
              Mais
            </button>
          </nav>

          {/* "Mais" sheet (phone and tablet): every other screen as big buttons */}
          {isMobileMenuOpen && (
            <>
              <div className="lg:hidden fixed inset-0 bg-slate-900/40 z-40" onClick={() => setIsMobileMenuOpen(false)} />
              <div
                className="lg:hidden fixed left-0 right-0 bottom-0 z-50 bg-[#F4F5F9] rounded-t-3xl max-h-[85dvh] overflow-y-auto animate-in slide-in-from-bottom-8 duration-200"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }}
              >
                <div className="sticky top-0 bg-[#F4F5F9] pt-3 pb-2 px-5 flex items-center justify-between">
                  <span className="text-base font-black">Todas as telas</span>
                  <button onClick={() => setIsMobileMenuOpen(false)} className="p-2 rounded-xl hover:bg-slate-200" aria-label="Fechar">
                    <X size={20} />
                  </button>
                </div>
                <div className="px-4 space-y-4">
                  {visiblePillars.map(pillar => (
                    <div key={pillar.id}>
                      <p className="px-1 mb-2 text-[11px] font-bold uppercase tracking-wider text-slate-500">{pillar.title}</p>
                      <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                        {pillar.items.map(item => {
                          const ItemIcon = item.icon;
                          const active = isItemActive(item.path);
                          return (
                            <Link
                              key={item.path}
                              to={item.path}
                              onClick={() => setIsMobileMenuOpen(false)}
                              className="relative flex flex-col items-center gap-1.5 bg-white rounded-2xl py-3 px-1 border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] active:scale-[0.97] transition-transform"
                            >
                              <span className="w-10 h-10 rounded-2xl flex items-center justify-center bg-slate-100 text-slate-700" style={active ? { backgroundColor: brandBg, color: brandText } : undefined}>
                                <ItemIcon size={19} />
                              </span>
                              <span className="text-[11px] font-bold text-slate-700 text-center leading-tight">{item.label}</span>
                              {item.badgeCount && item.badgeCount > 0 ? (
                                <span className="absolute top-1.5 right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">{item.badgeCount}</span>
                              ) : null}
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <Link to="/" onClick={() => setIsMobileMenuOpen(false)} className="flex items-center justify-center gap-2 bg-white rounded-2xl py-3 border border-amber-100 shadow-[0_1px_8px_rgba(15,23,42,0.04)] text-sm font-bold text-slate-700">
                      <ExternalLink size={16} /> Ver a loja
                    </Link>
                    <button onClick={handleLogout} className="flex items-center justify-center gap-2 bg-white rounded-2xl py-3 border border-rose-200 text-sm font-bold text-rose-600">
                      <LogOut size={16} /> Sair
                    </button>
                  </div>
                </div>
              </div>
            </>
          )}

          <CommandPalette
            isOpen={isCommandPaletteOpen}
            onClose={() => setIsCommandPaletteOpen(false)}
            onOpenCalculator={() => setIsCalculatorOpen(true)}
            onOpenExpense={() => setIsExpenseModalOpen(true)}
            permissions={userPermissions}
            screens={[
              ...visiblePillars.flatMap(p => (p.items as any[]).map((i: any) => ({ label: i.label, hint: i.hint, path: i.path }))),
              ...TELAS_EXTRAS.filter(t => !t.permission || userPermissions?.[t.permission]).map(t => ({ label: t.label, hint: t.hint, path: t.path })),
            ]}
          />

          <CalculationWizardModal
            isOpen={isCalculatorOpen}
            onClose={() => setIsCalculatorOpen(false)}
          />

          <QuickExpenseModal
            isOpen={isExpenseModalOpen}
            onClose={() => setIsExpenseModalOpen(false)}
          />
        </main>
      </div>
    </div>
  );
}
