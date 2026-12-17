/** Textos de ajuda do painel: explicação de cada tela e dicionário dos termos técnicos. */

export interface TelaAjuda {
  /** Começo do endereço da tela (ex.: '/admin/orders'). */
  path: string;
  titulo: string;
  oQueE: string;
  passos: string[];
}

export const AJUDA_TELAS: TelaAjuda[] = [
  { path: '/admin/pos', titulo: 'Novo Pedido', oQueE: 'Onde você lança uma venda (balcão, WhatsApp, Instagram) ou monta um orçamento.',
    passos: ['Procure o produto e toque nele para pôr no carrinho.', 'Escolha o cliente, a forma de pagamento e o frete.', 'Salve como pedido (venda) ou como orçamento (ainda sem pagamento).'] },
  { path: '/admin/quotes', titulo: 'Orçamentos', oQueE: 'Preços que você enviou ao cliente e ele ainda não aprovou.',
    passos: ['Crie o orçamento no Novo Pedido e salve como orçamento.', 'Envie ao cliente.', 'Quando ele aprovar, transforme em pedido.'] },
  { path: '/admin/orders', titulo: 'Pedidos & Produção', oQueE: 'Todos os pedidos. Use a Lista para ver pagamentos e o Quadro de produção para acompanhar cada etapa.',
    passos: ['Na Lista: veja quem pagou, quem falta pagar e gere o PIX.', 'No Quadro: arraste o pedido de "Aguardando arte" até "Entregue".', 'Ao marcar Enviado, o cliente pode ser avisado.'] },
  { path: '/admin/production', titulo: 'Fila de Produção', oQueE: 'O quadro com as etapas de cada pedido, da arte até a entrega.',
    passos: ['Cada coluna é uma etapa.', 'Arraste o pedido para a próxima etapa quando terminar.'] },
  { path: '/admin/agenda', titulo: 'Agenda', oQueE: 'Entregas, contas a pagar e receber, aniversários e tarefas num só calendário.',
    passos: ['Toque em um dia para ver o que acontece nele.', 'Use Tarefas para anotar lembretes.'] },
  { path: '/admin/coupons', titulo: 'Cupons de Desconto', oQueE: 'Códigos que o cliente digita na loja para ganhar desconto.',
    passos: ['Crie o código, o valor do desconto e a validade.', 'Divulgue o código para os clientes.'] },
  { path: '/admin/products', titulo: 'Produtos', oQueE: 'Tudo o que você vende. Tem abas para Kits e para os itens só do PDV.',
    passos: ['Novo Produto: nome, foto, categoria e preço.', 'Aba Precificação: informe o custo e veja o lucro.', 'O olho esconde o produto da loja; o carrinho preto vende direto no PDV.'] },
  { path: '/admin/custom-products', titulo: 'Personalizados', oQueE: 'A página da loja onde o cliente pede algo sob medida e envia a arte.',
    passos: ['Edite o título e a descrição que o cliente vê.', 'Defina os tipos de arquivo aceitos.'] },
  { path: '/admin/mockups', titulo: 'Mídias', oQueE: 'Mockups (imagens de como o produto fica) e os posts do Instagram.',
    passos: ['Mockups: gere a imagem do produto com a arte.', 'Posts do Instagram: veja e agende as publicações.'] },
  { path: '/admin/materials', titulo: 'Estoque', oQueE: 'Seus materiais (insumos) com o preço de compra e os fornecedores.',
    passos: ['Cadastre cada material com o custo.', 'Use os materiais no cálculo do custo dos produtos.', 'A aba Fornecedores guarda de quem você compra.'] },
  { path: '/admin/customers', titulo: 'Clientes', oQueE: 'Quem já comprou na sua loja e quanto gastou.',
    passos: ['Cadastre o cliente para repetir dados nos pedidos.', 'Veja o histórico de compras de cada um.'] },
  { path: '/admin/hr', titulo: 'Equipe', oQueE: 'RH, comissões e quem tem acesso ao painel (vendedores e usuários).',
    passos: ['RH: cadastre pessoas e calcule pagamentos e comissões.', 'Vendedores & Usuários: crie o acesso e escolha o que cada um pode ver.'] },
  { path: '/admin/my-area', titulo: 'Minha Área', oQueE: 'Suas vendas, sua comissão e seus pagamentos.', passos: ['Veja quanto você vendeu no mês e quanto tem a receber.'] },
  { path: '/admin/audit', titulo: 'Histórico e Backup', oQueE: 'Quem mexeu em quê no painel e a cópia de segurança dos dados.',
    passos: ['Use o histórico para descobrir uma alteração.', 'Baixe um backup antes de mudanças grandes.'] },
  { path: '/admin/cash', titulo: 'Caixa & Contabilidade', oQueE: 'O dinheiro da loja: entradas, saídas, contas a pagar e receber, DRE e notas fiscais.',
    passos: ['Caixa: lance despesas e acompanhe o que vence.', 'Contabilidade & DRE: veja o resultado do período.', 'Notas & Documentos: emita notas e recibos.'] },
  { path: '/admin/reports', titulo: 'Relatórios', oQueE: 'Números e gráficos do negócio, e cada venda com seu lucro.',
    passos: ['Visão geral: faturamento, ticket médio e pedidos.', 'Vendas e lucro: custos e taxas de cada venda.'] },
  { path: '/admin/calculators', titulo: 'Calculadoras', oQueE: 'Contas rápidas para saber quanto cobrar.',
    passos: ['Custos e preço: valor da sua hora, tinta e mão de obra.', 'Calcular Impressos: materiais e acabamentos do botão de orçamento.'] },
  { path: '/admin/financial', titulo: 'Preços, Pagamentos e Frete', oQueE: 'As regras que o sistema usa para sugerir preço, cobrar e calcular frete.',
    passos: ['Precificação: margem e custos fixos.', 'Pagamentos: PIX, cartão e parcelas.', 'Frete: CEP de origem, tabela e frete grátis.'] },
  { path: '/admin/settings', titulo: 'Configurações', oQueE: 'Marca, aparência da loja, dados da empresa, segurança e nomes do menu.',
    passos: ['Loja & Site: logo, cores, banners e rodapé.', 'Empresa & Orçamento: dados que saem nos documentos.', 'Segurança & Menus: senha e nomes do menu.'] },
  { path: '/admin/help', titulo: 'Ajuda', oQueE: 'Esta página: primeiros passos, explicação de cada tela e o dicionário de termos.', passos: [] },
];

/** Acha a ajuda da tela pelo endereço atual. */
export const ajudaDaTela = (pathname: string): TelaAjuda | undefined => {
  const limpo = pathname.replace(/\/$/, '');
  return AJUDA_TELAS.find(t => limpo === t.path || limpo.startsWith(t.path + '/'));
};

export interface Termo { termo: string; significado: string; exemplo?: string }

export const GLOSSARIO: Termo[] = [
  { termo: 'SKU (código do produto)', significado: 'Um código curto que identifica cada produto, para achar rápido e não confundir.', exemplo: 'CAN-001 é a primeira caneca.' },
  { termo: 'DRE', significado: 'Demonstração do Resultado: uma conta que mostra o que entrou, o que saiu e quanto sobrou de lucro no período.', exemplo: 'Vendeu R$ 1.000, gastou R$ 600: sobraram R$ 400.' },
  { termo: 'Quadro de produção (Kanban)', significado: 'Um quadro com colunas, uma para cada etapa. Você arrasta o pedido de uma coluna para outra conforme ele avança.' },
  { termo: 'Ticket médio', significado: 'Quanto, em média, cada cliente gasta por pedido.', exemplo: '10 pedidos somando R$ 500 dão ticket médio de R$ 50.' },
  { termo: 'Margem (ou margem líquida)', significado: 'A parte do preço que vira lucro, em porcentagem.', exemplo: 'Vende por R$ 100 e sobram R$ 40: margem de 40%.' },
  { termo: 'Faturamento bruto', significado: 'Tudo o que você vendeu, antes de tirar custos e taxas.' },
  { termo: 'Receita líquida', significado: 'O que sobra do faturamento depois de tirar taxas e descontos.' },
  { termo: 'CMV / CPV', significado: 'Custo do que foi vendido: material, embalagem e produção dos itens que saíram.' },
  { termo: 'Livro caixa', significado: 'A lista de tudo que entrou e saiu do dinheiro da loja, dia a dia.' },
  { termo: 'Plano de contas', significado: 'A organização dos tipos de entrada e de gasto (vendas, aluguel, material...) para a contabilidade.' },
  { termo: 'Mockup', significado: 'Uma imagem que mostra como o produto fica com a arte aplicada, antes de produzir.' },
  { termo: 'Orçamento x Pedido', significado: 'Orçamento é o preço combinado que o cliente ainda vai aprovar. Pedido é a venda confirmada.' },
  { termo: 'Kit / Combo', significado: 'Dois ou mais produtos vendidos juntos por um preço só.' },
  { termo: 'Itens do PDV (personalizáveis)', significado: 'Serviços e produtos que aparecem só na hora de vender no painel, não na loja.' },
  { termo: 'PDV', significado: 'Ponto de venda: a tela "Novo Pedido", onde você lança a venda.' },
];

/** Busca um termo pelo começo do nome (para as dicas "?" nas telas). */
export const termo = (nome: string): Termo => GLOSSARIO.find(t => t.termo.toLowerCase().startsWith(nome.toLowerCase())) || { termo: nome, significado: '' };
