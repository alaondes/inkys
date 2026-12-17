/**
 * Nomes do menu do painel em um só lugar.
 * O menu (AdminApp) e a tela "Personalizar Menus" (Settings) leem daqui, então os dois sempre combinam.
 * `hint` é a explicação curta que aparece em letra pequena embaixo do nome.
 */
export interface MenuEntry { path: string; label: string; hint?: string }
export interface MenuGroup { id: string; title: string; items: MenuEntry[] }

export const MENU_CATALOG: MenuGroup[] = [
  {
    id: 'vendas', title: 'Vendas & Balcão',
    items: [
      { path: '/admin/pos', label: 'Novo Pedido', hint: 'vender no balcão ou por WhatsApp' },
      { path: '/admin/quotes', label: 'Orçamentos', hint: 'enviar preço e virar pedido' },
      { path: '/admin/orders', label: 'Pedidos & Produção', hint: 'lista e quadro de produção' },
      { path: '/admin/customers', label: 'Clientes', hint: 'quem compra de você' },
      { path: '/admin/agenda', label: 'Agenda', hint: 'entregas, contas e tarefas' },
      { path: '/admin/coupons', label: 'Cupons de Desconto' },
    ],
  },
  {
    id: 'producao', title: 'Catálogo & Estoque',
    items: [
      { path: '/admin/production', label: 'Fila de Produção', hint: 'só para quem não vê Pedidos' },
      { path: '/admin/products', label: 'Produtos', hint: 'catálogo, kits e itens do PDV' },
      { path: '/admin/custom-products', label: 'Personalizados', hint: 'pedidos sob medida da loja' },
      { path: '/admin/mockups', label: 'Mídias', hint: 'mockups e posts do Instagram' },
      { path: '/admin/materials', label: 'Estoque', hint: 'materiais e fornecedores' },
    ],
  },
  {
    id: 'gestao', title: 'Gestão & Pessoal',
    items: [
      { path: '/admin/my-area', label: 'Minha Área', hint: 'suas vendas e comissão' },
      { path: '/admin/hr', label: 'Equipe', hint: 'RH, comissões e vendedores' },
    ],
  },
  {
    id: 'financeiro', title: 'Financeiro',
    items: [
      { path: '/admin/calculators', label: 'Calculadoras', hint: 'valor da hora, tinta e impressos' },
      { path: '/admin/reports', label: 'Relatórios', hint: 'visão geral e vendas com lucro' },
      { path: '/admin/cash', label: 'Caixa & Contabilidade', hint: 'caixa, DRE e notas fiscais' },
    ],
  },
  {
    id: 'ajuda', title: 'Ajuda',
    items: [{ path: '/admin/help', label: 'Ajuda & Sugestões' }],
  },
  {
    id: 'configuracoes', title: 'Configurações',
    items: [
      { path: '/admin/settings?tab=loja', label: 'Loja & Site', hint: 'marca, aparência e banners' },
      { path: '/admin/settings?tab=empresa', label: 'Empresa & Orçamento' },
      { path: '/admin/financial', label: 'Preços, Pagamentos e Frete', hint: 'margem, PIX, cartão e frete' },
      { path: '/admin/settings?tab=seguranca', label: 'Segurança & Menus', hint: 'acessos e nomes do menu' },
      { path: '/admin/audit', label: 'Histórico e Backup', hint: 'quem mexeu em quê e cópia de segurança' },
    ],
  },
];

/** Nomes das abas que ficam dentro das telas (antes eram itens do menu). Também dá para renomear. */
export const TAB_NAMES: MenuEntry[] = [
  { path: '/admin/sales', label: 'Vendas e lucro' },
  { path: '/admin/kits', label: 'Kits e Combos' },
  { path: '/admin/accounting', label: 'Contabilidade & DRE' },
  { path: '/admin/documents', label: 'Notas & Documentos (NFe)' },
  { path: '/admin/users', label: 'Vendedores & Usuários' },
  { path: '/admin/calculator-items', label: 'Calcular Impressos' },
  { path: '/admin/suppliers', label: 'Fornecedores' },
  { path: '/admin/instagram', label: 'Posts do Instagram' },
];

const TODOS = [...MENU_CATALOG.flatMap(g => g.items), ...TAB_NAMES];

/** Nome padrão (sem personalização) de um item ou aba. */
export const defaultName = (path: string): string => TODOS.find(i => i.path === path)?.label || path;

/** Explicação curta de um item do menu. */
export const hintOf = (path: string): string | undefined => TODOS.find(i => i.path === path)?.hint;
