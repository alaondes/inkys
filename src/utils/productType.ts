import type { Product } from '../data/products';

/** Tipos de produto reconhecidos pelo nome (singular → rótulo no plural usado nos filtros). */
const TYPES: [RegExp, string][] = [
  [/caneca|xícara|xicara/i, 'Canecas'],
  [/camiseta|camisa|baby ?look/i, 'Camisetas'],
  [/squeeze|garrafa|copo térmico|copo termico/i, 'Squeezes'],
  [/almofada/i, 'Almofadas'],
  [/mouse ?pad/i, 'Mousepads'],
  [/azulejo/i, 'Azulejos'],
  [/caderno|agenda/i, 'Cadernos'],
  [/quadro|poster|pôster/i, 'Quadros'],
  [/necessaire|bolsa|ecobag/i, 'Bolsas'],
  [/chaveiro/i, 'Chaveiros'],
];

/** Tipos que o lojista pode escolher no cadastro do produto. */
export const PRODUCT_TYPE_OPTIONS: string[] = TYPES.map(([, label]) => label);

/** Tipos de fábrica que a loja removeu (vem das configurações; ver SettingsContext). */
let TIPOS_REMOVIDOS: string[] = [];
export const definirTiposRemovidos = (lista?: string[]) => { TIPOS_REMOVIDOS = lista || []; };

/** Tipos de fábrica que ainda valem (não removidos). */
export const tiposDeFabrica = (removidos: string[] = TIPOS_REMOVIDOS): string[] => PRODUCT_TYPE_OPTIONS.filter(t => !removidos.includes(t));

/** Tipos de fábrica (não removidos) + os criados pela loja (sem repetir). */
export const productTypeOptions = (custom?: string[], removidos: string[] = TIPOS_REMOVIDOS): string[] =>
  [...tiposDeFabrica(removidos), ...(custom || []).filter(t => t && !PRODUCT_TYPE_OPTIONS.includes(t))];

/** Descobre o tipo do produto pelo nome (ou pela categoria, se o nome não disser). Tipos removidos não são mais sugeridos. */
export function getProductType(p: Pick<Product, 'name' | 'category'> & { productType?: string }): string {
  if (p.productType) return p.productType;
  for (const [re, label] of TYPES) if (!TIPOS_REMOVIDOS.includes(label) && re.test(p.name)) return label;
  for (const [re, label] of TYPES) if (!TIPOS_REMOVIDOS.includes(label) && re.test(p.category || '')) return label;
  return 'Outros';
}

/** Rótulo no singular, para a linha pequena do cartão. */
export function singularType(type: string): string {
  const map: Record<string, string> = {
    Canecas: 'Caneca', Camisetas: 'Camiseta', Squeezes: 'Squeeze', Almofadas: 'Almofada', Mousepads: 'Mousepad',
    Azulejos: 'Azulejo', Cadernos: 'Caderno', Quadros: 'Quadro', Bolsas: 'Bolsa', Chaveiros: 'Chaveiro'
  };
  return map[type] || '';
}

/** Ícone (lucide) sugerido por tipo — nome usado em Storefront. */
export const TYPE_ICON_KEY: Record<string, string> = {
  Canecas: 'cup', Camisetas: 'shirt', Squeezes: 'bottle', Almofadas: 'pillow', Mousepads: 'mouse'
};

/**
 * O que o cliente pode enviar ao comprar este produto.
 * Se o lojista ainda não marcou nada no cadastro, usa a regra antiga (palavras no nome).
 */
export function getPersonalization(p: Pick<Product, 'name'> & Partial<Pick<Product, 'personalizable' | 'askPhoto' | 'askText' | 'askMusic' | 'personalizationNote'>>) {
  const n = (p.name || '').toLowerCase();
  if (p.personalizable === undefined) {
    return {
      enabled: n.includes('personalizad') || n.includes('foto') || n.includes('música'),
      photo: n.includes('foto') || n.includes('personalizad'),
      music: n.includes('música') || n.includes('spotify'),
      text: true,
      note: p.personalizationNote
    };
  }
  return { enabled: !!p.personalizable, photo: p.askPhoto !== false, text: p.askText !== false, music: !!p.askMusic, note: p.personalizationNote };
}
