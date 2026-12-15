// Endereço próprio de cada produto (para o Google achar) e a página/mapa que o servidor monta para ele.
// Sem importações: a loja (navegador) usa os mesmos nomes de endereço que o servidor.

export const SITE = 'https://www.inkys.com.br';

const esc = (v: any): string =>
  String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));

export const slug = (nome: string) =>
  String(nome || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80);

/** Ex.: https://www.inkys.com.br/produto/caneca-te-amo-1783367527589 */
export const urlDoProduto = (p: { id: any; name: string }) => `${SITE}/produto/${slug(p.name) || 'produto'}-${p.id}`;

/** O código do produto é a última parte do endereço (depois do último hífen). */
export const idDaUrl = (parte: string) => String(parte || '').split('-').pop() || '';

const resumo = (texto: string, max = 155) => {
  const t = String(texto || '').replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1).trimEnd() + '…';
};

/** Troca, na página da loja, os textos que o Google lê (título, descrição, imagem, preço) pelos do produto. */
export function paginaDoProduto(indexHtml: string, p: any): string {
  const url = urlDoProduto(p);
  const titulo = `${String(p.name || 'Produto').trim()} | Inkys`;
  const desc = resumo(p.description) || 'Presente personalizado Inkys. Entrega para todo o Brasil.';
  const imagens: string[] = [p.image, ...(Array.isArray(p.gallery) ? p.gallery : [])].filter((u: any) => /^https?:\/\//.test(String(u || ''))).slice(0, 5);
  const preco = Number(p.price) || 0;
  const esgotado = typeof p.stock === 'number' && p.stock <= 0;

  const ld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: String(p.name || ''),
    image: imagens,
    description: resumo(p.description, 300),
    sku: String(p.sku || p.id),
    brand: { '@type': 'Brand', name: 'Inkys' },
    offers: {
      '@type': 'Offer', url, priceCurrency: 'BRL', price: preco.toFixed(2),
      availability: esgotado ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock',
    },
  };
  const cabeca =
    (imagens[0] ? `<meta property="og:image" content="${esc(imagens[0])}" />\n` : '') +
    `<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>\n` +
    // quem abre a página vê a loja normal, com o produto aberto
    `<script>history.replaceState(null,'','/?view=product&id=${encodeURIComponent(String(p.id))}')</script>\n`;

  const corpo = `<div id="root"><main><h1>${esc(p.name)}</h1>${imagens[0] ? `<img src="${esc(imagens[0])}" alt="${esc(p.name)}" width="400" />` : ''}<p>${esc(resumo(p.description, 400))}</p><p>R$ ${preco.toFixed(2).replace('.', ',')}</p></main>`;

  return indexHtml
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(titulo)}</title>`)
    .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}" />`)
    .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${esc(url)}" />`)
    .replace(/<meta property="og:type"[^>]*>/, '<meta property="og:type" content="product" />')
    .replace(/<meta property="og:title"[^>]*>/, `<meta property="og:title" content="${esc(titulo)}" />`)
    .replace(/<meta property="og:description"[^>]*>/, `<meta property="og:description" content="${esc(desc)}" />`)
    .replace(/<meta property="og:url"[^>]*>/, `<meta property="og:url" content="${esc(url)}" />`)
    .replace('</head>', () => cabeca + '</head>')
    .replace('<div id="root">', () => corpo);
}

/** Lista de produtos no formato do Google Merchant Center (aparecer de graça no Google Shopping). */
export function feedDoGoogle(produtos: any[]): string {
  const itens: string[] = [];
  for (const p of produtos) {
    if (p?.hidden || !p?.name) continue;
    const preco = Number(p.price) || 0;
    const imagens: string[] = [p.image, ...(Array.isArray(p.gallery) ? p.gallery : [])].filter((u: any) => /^https?:\/\//.test(String(u || '')));
    if (!(preco > 0) || !imagens.length) continue; // o Google recusa produto sem preço ou sem foto
    const nome = String(p.name).replace(/\s+/g, ' ').trim().slice(0, 150);
    const descricao = String(p.description || '').replace(/\s+/g, ' ').trim().slice(0, 4900) || `${nome}. Presente personalizado Inkys. Entrega para todo o Brasil.`;
    const esgotado = typeof p.stock === 'number' && p.stock <= 0;
    const ehCaneca = /caneca|x[íi]cara/i.test(nome);
    itens.push([
      '    <item>',
      `      <g:id>${esc(p.sku || p.id)}</g:id>`,
      `      <g:title>${esc(nome)}</g:title>`,
      `      <g:description>${esc(descricao)}</g:description>`,
      `      <g:link>${esc(urlDoProduto(p))}</g:link>`,
      `      <g:image_link>${esc(imagens[0])}</g:image_link>`,
      ...imagens.slice(1, 6).map(u => `      <g:additional_image_link>${esc(u)}</g:additional_image_link>`),
      `      <g:availability>${esgotado ? 'out_of_stock' : 'in_stock'}</g:availability>`,
      `      <g:price>${preco.toFixed(2)} BRL</g:price>`,
      '      <g:condition>new</g:condition>',
      '      <g:brand>Inkys</g:brand>',
      '      <g:identifier_exists>no</g:identifier_exists>',
      ehCaneca ? '      <g:google_product_category>Home &amp; Garden &gt; Kitchen &amp; Dining &gt; Tableware &gt; Drinkware &gt; Mugs</g:google_product_category>' : '',
      p.category ? `      <g:product_type>${esc(p.category)}</g:product_type>` : '',
      '    </item>',
    ].filter(Boolean).join('\n'));
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">\n  <channel>\n    <title>Inkys</title>\n    <link>${SITE}/</link>\n    <description>Canecas e presentes personalizados</description>\n${itens.join('\n')}\n  </channel>\n</rss>\n`;
}

export function mapaDoSite(produtos: any[]): string {
  const linhas = [`  <url><loc>${SITE}/</loc><changefreq>daily</changefreq><priority>1.0</priority></url>`];
  for (const p of produtos) {
    if (p?.hidden || !p?.name) continue;
    linhas.push(`  <url><loc>${esc(urlDoProduto(p))}</loc><changefreq>weekly</changefreq><priority>0.8</priority></url>`);
  }
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${linhas.join('\n')}\n</urlset>\n`;
}
